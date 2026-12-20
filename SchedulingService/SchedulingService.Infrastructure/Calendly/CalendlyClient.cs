using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Domain.Entities;
using SchedulingService.Infrastructure.Configuration;

namespace SchedulingService.Infrastructure.Calendly;

/// <summary>Calendly API v2 client. Translates Calendly failures into Application exceptions.</summary>
public sealed class CalendlyClient(HttpClient http, IOptions<CalendlyOptions> options) : ICalendlyClient
{
    private const int MaxPages = 10;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        // A "wday" rule must not carry a date and a "date" rule must not carry a weekday.
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public async Task<Availability> GetDefaultAvailabilityAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        var schedule = await GetDefaultScheduleAsync(clinician, cancellationToken);
        return CalendlyScheduleTranslator.Translate(schedule);
    }

    public async Task<ScheduleReference> FindDefaultScheduleForWriteAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        var schedule = await GetDefaultScheduleAsync(clinician, cancellationToken);
        // The same check as for reading: a schedule that cannot be shown without loss is never overwritten.
        var availability = CalendlyScheduleTranslator.Translate(schedule);
        if (string.IsNullOrWhiteSpace(schedule.Uri))
        {
            throw new CalendlyUnavailableException("Calendly sent a schedule without a uri.");
        }

        return new ScheduleReference(schedule.Uri, availability.TimeZone);
    }

    public async Task ReplaceScheduleAsync(ScheduleReference schedule, Availability availability, CancellationToken cancellationToken)
    {
        var uuid = schedule.Uri.TrimEnd('/').Split('/')[^1];
        var body = new UpdateRequest(availability.TimeZone, ScheduleRuleBuilder.Build(availability));
        await SendAsync(HttpMethod.Patch, $"user_availability_schedules/{Uri.EscapeDataString(uuid)}", body, cancellationToken);
    }

    public async Task<CalendlyAvailableTimes> GetAvailableTimesAsync(
        Clinician clinician, string eventTypeUri, DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken)
    {
        // Only the zone is needed from the schedule, so a schedule the application cannot show still works.
        var schedule = await GetDefaultScheduleAsync(clinician, cancellationToken);
        if (string.IsNullOrWhiteSpace(schedule.TimeZone))
        {
            throw new CalendlyUnavailableException("Calendly sent a schedule without a time zone.");
        }

        var uuid = Uri.EscapeDataString(eventTypeUri.TrimEnd('/').Split('/')[^1]);
        var eventType = Read<EventTypeResponse>(await SendAsync(HttpMethod.Get, $"event_types/{uuid}", null, cancellationToken));
        if (eventType.Resource?.Duration is not { } duration || duration <= 0)
        {
            throw new CalendlyUnavailableException("Calendly sent an event type without a duration.");
        }

        var query = $"event_type_available_times?event_type={Uri.EscapeDataString(eventTypeUri)}"
            + $"&start_time={start.UtcDateTime:yyyy-MM-ddTHH:mm:ssZ}&end_time={end.UtcDateTime:yyyy-MM-ddTHH:mm:ssZ}";
        var times = Read<AvailableTimesResponse>(await SendAsync(HttpMethod.Get, query, null, cancellationToken));
        var starts = (times.Collection ?? [])
            .Where(t => (t.Status is null or "available") && t.StartTime is not null)
            .Select(t => t.StartTime!.Value)
            .ToList();
        return new CalendlyAvailableTimes(schedule.TimeZone, duration, starts);
    }

    private static T Read<T>(string text) where T : class
    {
        try
        {
            return JsonSerializer.Deserialize<T>(text, Json) ?? throw new CalendlyUnavailableException("Calendly sent an empty response.");
        }
        catch (JsonException ex)
        {
            throw new CalendlyUnavailableException("Calendly sent a response that could not be read.", ex);
        }
    }

    private async Task<CalendlySchedule> GetDefaultScheduleAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        var schedules = await ListSchedulesAsync(clinician.CalendlyUserUri, cancellationToken);
        return CalendlyScheduleTranslator.ChooseDefault(schedules) ?? throw new NoDefaultScheduleException();
    }

    private async Task<List<CalendlySchedule>> ListSchedulesAsync(string userUri, CancellationToken cancellationToken)
    {
        var schedules = new List<CalendlySchedule>();
        string? next = $"user_availability_schedules?user={Uri.EscapeDataString(userUri)}";
        for (var page = 0; next is not null && page < MaxPages; page++)
        {
            var text = await SendAsync(HttpMethod.Get, next, null, cancellationToken);
            ListResponse? body;
            try
            {
                body = JsonSerializer.Deserialize<ListResponse>(text, Json);
            }
            catch (JsonException ex)
            {
                throw new CalendlyUnavailableException("Calendly sent a response that could not be read.", ex);
            }

            if (body is null)
            {
                throw new CalendlyUnavailableException("Calendly sent an empty response.");
            }

            schedules.AddRange((body.Collection ?? []).Select(ToSchedule));
            next = body.Pagination?.NextPage;
        }

        return schedules;
    }

    /// <summary>Sends one authorised request and returns the response text, or throws the matching Application exception.</summary>
    private async Task<string> SendAsync(HttpMethod method, string requestUri, object? body, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(options.Value.AccessToken))
        {
            throw new InvalidOperationException("Calendly:AccessToken is not configured.");
        }

        using var request = new HttpRequestMessage(method, requestUri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.AccessToken);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body, options: Json);
        }

        try
        {
            using var response = await http.SendAsync(request, cancellationToken);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                var retryAfter = response.Headers.TryGetValues("Retry-After", out var values) ? values.FirstOrDefault() : null;
                throw new CalendlyRateLimitedException(retryAfter);
            }

            var text = await response.Content.ReadAsStringAsync(cancellationToken);
            if (response.StatusCode == HttpStatusCode.BadRequest && method == HttpMethod.Patch)
            {
                throw new CalendlyRejectedException(ExplanationIn(text));
            }

            if (!response.IsSuccessStatusCode)
            {
                throw new CalendlyUnavailableException($"Calendly answered {(int)response.StatusCode}.");
            }

            return text;
        }
        catch (HttpRequestException ex)
        {
            throw new CalendlyUnavailableException("Calendly could not be reached.", ex);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            throw new CalendlyUnavailableException("Calendly did not answer in time.", ex);
        }
    }

    /// <summary>Calendly's own explanation of a 400: its "message", else its "title".</summary>
    private static string ExplanationIn(string text)
    {
        try
        {
            using var doc = JsonDocument.Parse(text);
            foreach (var name in new[] { "message", "title" })
            {
                if (doc.RootElement.ValueKind == JsonValueKind.Object
                    && doc.RootElement.TryGetProperty(name, out var value)
                    && value.ValueKind == JsonValueKind.String
                    && !string.IsNullOrWhiteSpace(value.GetString()))
                {
                    return value.GetString()!;
                }
            }
        }
        catch (JsonException)
        {
            // Not JSON; fall through to the generic explanation.
        }

        return "Calendly rejected the hours.";
    }

    private static CalendlySchedule ToSchedule(ScheduleDto s) => new(
        s.Uri,
        s.Name,
        s.Default,
        s.Timezone,
        (s.Rules ?? []).Select(r => new CalendlyRule(
            r.Type,
            r.Wday,
            r.Date,
            (r.Intervals ?? []).Select(i => new CalendlyInterval(i.From, i.To)).ToList())).ToList());

    private sealed record UpdateRequest(string Timezone, IReadOnlyList<CalendlyRule> Rules);

    private sealed record EventTypeResponse(EventTypeDto? Resource);

    private sealed record EventTypeDto(int? Duration);

    private sealed record AvailableTimesResponse(List<AvailableTimeDto>? Collection);

    private sealed record AvailableTimeDto(string? Status, [property: JsonPropertyName("start_time")] DateTimeOffset? StartTime);

    private sealed record ListResponse(List<ScheduleDto>? Collection, PaginationDto? Pagination);

    private sealed record PaginationDto([property: JsonPropertyName("next_page")] string? NextPage);

    private sealed record ScheduleDto(string? Uri, string? Name, bool Default, string? Timezone, List<RuleDto>? Rules);

    private sealed record RuleDto(string? Type, string? Wday, string? Date, List<IntervalDto>? Intervals);

    private sealed record IntervalDto(string? From, string? To);
}
