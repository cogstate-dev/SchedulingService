using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;

namespace SchedulingService.Application.Services;

/// <summary>Turns Calendly's UTC slot starts into dates and times on the clock of the Calendly Schedule's time zone.</summary>
public static class MeetingTimeConverter
{
    /// <summary>Slots sorted by date and time; each ends one event duration after it starts, measured in real elapsed time.</summary>
    public static IReadOnlyList<MeetingTime> Convert(CalendlyAvailableTimes times)
    {
        if (!TimeZoneInfo.TryFindSystemTimeZoneById(times.TimeZone, out var zone))
        {
            throw new CalendlyUnavailableException($"The time zone '{times.TimeZone}' is not recognised.");
        }

        var duration = TimeSpan.FromMinutes(times.DurationMinutes);
        return times.Starts
            .Distinct()
            .OrderBy(s => s)
            .Select(s =>
            {
                var start = TimeZoneInfo.ConvertTime(s, zone);
                var end = TimeZoneInfo.ConvertTime(s + duration, zone);
                return new MeetingTime(
                    DateOnly.FromDateTime(start.DateTime),
                    TimeOnly.FromDateTime(start.DateTime),
                    TimeOnly.FromDateTime(end.DateTime));
            })
            .ToList();
    }
}
