using SchedulingService.Application.Services;
using SchedulingService.Domain.Entities;

namespace SchedulingService.Api.Endpoints;

public static class AvailabilityEndpoints
{
    /// <summary>Hours shown for an unavailable day, so switching the day on starts from a usual working day.</summary>
    private const string SuggestedStart = "09:00";
    private const string SuggestedEnd = "17:00";

    public static IEndpointRouteBuilder MapAvailabilityEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/api/availability", async (AvailabilityService service, CancellationToken ct) =>
            Results.Ok(ToResponse(await service.LoadAsync(ct))));

        routes.MapGet("/api/availability/meeting-times", async (AvailabilityService service, CancellationToken ct) =>
            Results.Ok((await service.GetMeetingTimesAsync(ct)).Select(t => new MeetingTimeResponse(
                t.Date.ToString("yyyy-MM-dd"),
                t.Start.ToString("HH:mm"),
                t.End.ToString("HH:mm"))).ToList()));

        routes.MapPut("/api/availability", async (SaveAvailabilityRequest? request, AvailabilityService service, CancellationToken ct) =>
        {
            var (availability, errors) = (request ?? new SaveAvailabilityRequest(null, null, null)).Validate();
            if (availability is null)
            {
                return Results.ValidationProblem(errors, statusCode: StatusCodes.Status422UnprocessableEntity);
            }

            await service.SaveAsync(availability, ct);
            return Results.NoContent();
        });
        return routes;
    }

    private static AvailabilityResponse ToResponse(Availability a) => new(
        a.TimeZone,
        a.WeeklyHours.Select(d => new WeeklyHoursDayResponse(
            d.Day.ToString().ToLowerInvariant(),
            d.Enabled,
            Format(d.Hours?.Start) ?? SuggestedStart,
            Format(d.Hours?.End) ?? SuggestedEnd)).ToList(),
        a.DateSpecificHours.Select(e => new DateSpecificHoursResponse(
            e.Date.ToString("yyyy-MM-dd"),
            Format(e.Hours.Start)!,
            Format(e.Hours.End)!)).ToList());

    private static string? Format(TimeOnly? time) => time?.ToString("HH:mm");
}

/// <summary>The <c>Availability</c> payload the CTOP Setup Application expects (camelCase JSON).</summary>
public sealed record AvailabilityResponse(
    string TimeZone,
    IReadOnlyList<WeeklyHoursDayResponse> WeeklyHours,
    IReadOnlyList<DateSpecificHoursResponse> DateSpecificHours);

public sealed record WeeklyHoursDayResponse(string Day, bool Enabled, string Start, string End);

public sealed record DateSpecificHoursResponse(string Date, string Start, string End);

/// <summary>The <c>MeetingTime</c> payload: a date and "HH:mm" start and end in the Calendly Schedule's time zone.</summary>
public sealed record MeetingTimeResponse(string Date, string Start, string End);
