using SchedulingService.Domain.Entities;

namespace SchedulingService.Application.Services;

/// <summary>
/// Calendly rejects Date-Specific Hours that are already past, so they are dropped before writing.
/// "Today" is the current date in the schedule's own time zone, which can differ from the server's date.
/// </summary>
public static class PastDateFilter
{
    public static DateOnly TodayIn(string timeZone, TimeProvider clock)
    {
        if (!TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out var zone))
        {
            throw new Exceptions.UnsupportedScheduleException($"the time zone '{timeZone}' is not recognised.");
        }

        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), zone).DateTime);
    }

    /// <summary>The availability without Date-Specific Hours dated before <paramref name="today"/>.</summary>
    public static Availability DropPastDates(Availability availability, DateOnly today) =>
        new(
            availability.TimeZone,
            availability.WeeklyHours,
            availability.DateSpecificHours.Where(e => e.Date >= today));
}
