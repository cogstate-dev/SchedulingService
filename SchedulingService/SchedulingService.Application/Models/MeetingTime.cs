namespace SchedulingService.Application.Models;

/// <summary>One Available Meeting Times slot in the Calendly Schedule's time zone. <see cref="End"/> may fall on the day after <see cref="Date"/>.</summary>
public sealed record MeetingTime(DateOnly Date, TimeOnly Start, TimeOnly End);

/// <summary>
/// What Calendly says about an event type's bookable slots: the time zone of the Clinician's default Calendly
/// Schedule, the event duration in minutes, and each slot's start as an instant.
/// </summary>
public sealed record CalendlyAvailableTimes(string TimeZone, int DurationMinutes, IReadOnlyList<DateTimeOffset> Starts);
