using System.Net;
using System.Net.Http.Headers;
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

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task<Availability> GetDefaultAvailabilityAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        var schedules = await ListSchedulesAsync(clinician.CalendlyUserUri, cancellationToken);
        var schedule = CalendlyScheduleTranslator.ChooseDefault(schedules)
            ?? throw new NoDefaultScheduleException();
        return CalendlyScheduleTranslator.Translate(schedule);
    }

    private async Task<List<CalendlySchedule>> ListSchedulesAsync(string userUri, CancellationToken cancellationToken)
    {
        var schedules = new List<CalendlySchedule>();
        string? next = $"user_availability_schedules?user={Uri.EscapeDataString(userUri)}";
        for (var page = 0; next is not null && page < MaxPages; page++)
        {
            var body = await SendAsync(next, cancellationToken);
            schedules.AddRange((body.Collection ?? []).Select(ToSchedule));
            next = body.Pagination?.NextPage;
        }

        return schedules;
    }

    private async Task<ListResponse> SendAsync(string requestUri, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(options.Value.AccessToken))
        {
            throw new InvalidOperationException("Calendly:AccessToken is not configured.");
        }

        using var request = new HttpRequestMessage(HttpMethod.Get, requestUri);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", options.Value.AccessToken);
        try
        {
            using var response = await http.SendAsync(request, cancellationToken);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                var retryAfter = response.Headers.TryGetValues("Retry-After", out var values) ? values.FirstOrDefault() : null;
                throw new CalendlyRateLimitedException(retryAfter);
            }

            if (!response.IsSuccessStatusCode)
            {
                throw new CalendlyUnavailableException($"Calendly answered {(int)response.StatusCode}.");
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            var body = await JsonSerializer.DeserializeAsync<ListResponse>(stream, Json, cancellationToken);
            return body ?? throw new CalendlyUnavailableException("Calendly sent an empty response.");
        }
        catch (HttpRequestException ex)
        {
            throw new CalendlyUnavailableException("Calendly could not be reached.", ex);
        }
        catch (JsonException ex)
        {
            throw new CalendlyUnavailableException("Calendly sent a response that could not be read.", ex);
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            throw new CalendlyUnavailableException("Calendly did not answer in time.", ex);
        }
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

    private sealed record ListResponse(List<ScheduleDto>? Collection, PaginationDto? Pagination);

    private sealed record PaginationDto([property: JsonPropertyName("next_page")] string? NextPage);

    private sealed record ScheduleDto(string? Uri, string? Name, bool Default, string? Timezone, List<RuleDto>? Rules);

    private sealed record RuleDto(string? Type, string? Wday, string? Date, List<IntervalDto>? Intervals);

    private sealed record IntervalDto(string? From, string? To);
}
