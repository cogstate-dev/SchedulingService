using SchedulingService.Domain.Enums;
using SchedulingService.Domain.Exceptions;

namespace SchedulingService.Domain.Entities;

/// <summary>
/// A Clinician's complete availability: Weekly Hours for Monday to Sunday and Date-Specific Hours,
/// in the time zone of their Calendly Schedule.
/// </summary>
public sealed class Availability
{
    public Availability(
        string timeZone,
        IEnumerable<WeeklyHoursDay> weeklyHours,
        IEnumerable<DateSpecificHoursEntry> dateSpecificHours)
    {
        if (string.IsNullOrWhiteSpace(timeZone))
        {
            throw new InvalidAvailabilityException("A time zone is required.");
        }

        var week = weeklyHours.OrderBy(d => d.Day).ToList();
        var expected = Enum.GetValues<Weekday>();
        if (!week.Select(d => d.Day).SequenceEqual(expected))
        {
            throw new InvalidAvailabilityException("Weekly Hours must have exactly one entry for each day, Monday to Sunday.");
        }

        var dates = dateSpecificHours.OrderBy(e => e.Date).ToList();
        if (dates.Select(e => e.Date).Distinct().Count() != dates.Count)
        {
            throw new InvalidAvailabilityException("Date-Specific Hours may have only one entry per date.");
        }

        TimeZone = timeZone;
        WeeklyHours = week;
        DateSpecificHours = dates;
    }

    /// <summary>IANA time zone of the schedule.</summary>
    public string TimeZone { get; }

    /// <summary>Seven days, Monday to Sunday.</summary>
    public IReadOnlyList<WeeklyHoursDay> WeeklyHours { get; }

    /// <summary>One entry per date, in date order.</summary>
    public IReadOnlyList<DateSpecificHoursEntry> DateSpecificHours { get; }
}
