using System.Globalization;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;

namespace SchedulingService.Infrastructure.Calendly;

/// <summary>
/// Builds the complete rule set Calendly's schedule update replaces a schedule's rules with: one "wday"
/// rule per weekday (a disabled day has no intervals) and one "date" rule per Date-Specific Hours entry.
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
            var hours = availability.WeeklyHours.Single(d => d.Day == day).Hours;
            rules.Add(new CalendlyRule("wday", name, null, Intervals(hours)));
        }

        foreach (var entry in availability.DateSpecificHours)
        {
            rules.Add(new CalendlyRule(
                "date",
                null,
                entry.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                Intervals(entry.Hours)));
        }

        return rules;
    }

    private static IReadOnlyList<CalendlyInterval> Intervals(HoursRange? hours) =>
        hours is null
            ? []
            : [new CalendlyInterval(
                hours.Start.ToString("HH:mm", CultureInfo.InvariantCulture),
                hours.End.ToString("HH:mm", CultureInfo.InvariantCulture))];
}
