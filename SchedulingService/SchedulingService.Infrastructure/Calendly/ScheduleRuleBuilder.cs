using System.Globalization;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;

namespace SchedulingService.Infrastructure.Calendly;

/// <summary>
/// Builds the complete rule set Calendly's schedule update replaces a schedule's rules with: one "wday"
/// rule per weekday with one interval per time range, sorted by start (a disabled day has no intervals),
/// and one "date" rule per Date-Specific Hours entry.
/// A "wday" rule never carries a date, and a "date" rule never carries a weekday.
/// </summary>
public static class ScheduleRuleBuilder
{
    /// <summary>Calendly lists weekdays Sunday first.</summary>
    private static readonly (Weekday Day, string Name)[] CalendlyWeek =
    [
        (Weekday.Sunday, "sunday"),
        (Weekday.Monday, "monday"),
        (Weekday.Tuesday, "tuesday"),
        (Weekday.Wednesday, "wednesday"),
        (Weekday.Thursday, "thursday"),
        (Weekday.Friday, "friday"),
        (Weekday.Saturday, "saturday"),
    ];

    public static IReadOnlyList<CalendlyRule> Build(Availability availability)
    {
        var rules = new List<CalendlyRule>();
        foreach (var (day, name) in CalendlyWeek)
        {
            var ranges = availability.WeeklyHours.Single(d => d.Day == day).Ranges;
            rules.Add(new CalendlyRule("wday", name, null, Intervals(ranges)));
        }

        foreach (var entry in availability.DateSpecificHours)
        {
            rules.Add(new CalendlyRule(
                "date",
                null,
                entry.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                Intervals([entry.Hours])));
        }

        return rules;
    }

    private static IReadOnlyList<CalendlyInterval> Intervals(IEnumerable<HoursRange> ranges) =>
        ranges
            .Select(r => new CalendlyInterval(
                r.Start.ToString("HH:mm", CultureInfo.InvariantCulture),
                r.End.ToString("HH:mm", CultureInfo.InvariantCulture)))
            .ToList();
}
