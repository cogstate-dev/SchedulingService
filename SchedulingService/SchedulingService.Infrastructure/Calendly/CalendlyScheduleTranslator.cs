using System.Globalization;
using SchedulingService.Application.Exceptions;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;

namespace SchedulingService.Infrastructure.Calendly;

/// <summary>
/// The single place that decides whether a Calendly Schedule can be represented as availability, and
/// translates it. Anything that cannot be represented without loss raises
/// <see cref="UnsupportedScheduleException"/>, so such a schedule is never shown or overwritten.
/// </summary>
public static class CalendlyScheduleTranslator
{
    /// <summary>The schedule Calendly marks as default, or null when there is none.</summary>
    public static CalendlySchedule? ChooseDefault(IEnumerable<CalendlySchedule> schedules) =>
        schedules.FirstOrDefault(s => s.Default);

    public static Availability Translate(CalendlySchedule schedule)
    {
        if (string.IsNullOrWhiteSpace(schedule.TimeZone))
        {
            throw new UnsupportedScheduleException("the schedule has no time zone.");
        }

        var weekly = new Dictionary<Weekday, HoursRange?>();
        var dates = new Dictionary<DateOnly, HoursRange>();

        foreach (var rule in schedule.Rules)
        {
            switch (rule.Type)
            {
                case "wday":
                    // A stray "date" on a wday rule is a documented Calendly doc error; ignore it.
                    var day = ParseWeekday(rule.Wday);
                    if (!weekly.TryAdd(day, SingleRange(rule, $"{day}")))
                    {
                        throw new UnsupportedScheduleException($"{day} has more than one rule.");
                    }

                    break;

                case "date":
                    if (!DateOnly.TryParseExact(rule.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
                    {
                        throw new UnsupportedScheduleException($"a date rule has an unreadable date '{rule.Date}'.");
                    }

                    var range = SingleRange(rule, rule.Date!)
                        ?? throw new UnsupportedScheduleException($"{rule.Date} is marked unavailable, which this screen cannot show.");
                    if (!dates.TryAdd(date, range))
                    {
                        throw new UnsupportedScheduleException($"{rule.Date} has more than one rule.");
                    }

                    break;

                default:
                    throw new UnsupportedScheduleException($"a rule has the unknown type '{rule.Type}'.");
            }
        }

        // A weekday with no rule (Calendly requires one per day) is shown as unavailable.
        var week = Enum.GetValues<Weekday>()
            .Select(d => new WeeklyHoursDay(d, weekly.GetValueOrDefault(d)));
        var entries = dates.Select(kv => new DateSpecificHoursEntry(kv.Key, kv.Value));
        return new Availability(schedule.TimeZone, week, entries);
    }

    /// <summary>The rule's only interval, or null when it has none; more than one is unsupported.</summary>
    private static HoursRange? SingleRange(CalendlyRule rule, string where)
    {
        switch (rule.Intervals.Count)
        {
            case 0:
                return null;
            case 1:
                var interval = rule.Intervals[0];
                if (!TimeOnly.TryParseExact(interval.From, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from)
                    || !TimeOnly.TryParseExact(interval.To, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to)
                    || from >= to)
                {
                    throw new UnsupportedScheduleException($"{where} has an interval ({interval.From}-{interval.To}) this screen cannot show.");
                }

                return new HoursRange(from, to);
            default:
                throw new UnsupportedScheduleException($"{where} has more than one interval.");
        }
    }

    private static Weekday ParseWeekday(string? wday) => wday switch
    {
        "monday" => Weekday.Monday,
        "tuesday" => Weekday.Tuesday,
        "wednesday" => Weekday.Wednesday,
        "thursday" => Weekday.Thursday,
        "friday" => Weekday.Friday,
        "saturday" => Weekday.Saturday,
        "sunday" => Weekday.Sunday,
        _ => throw new UnsupportedScheduleException($"a weekday rule has the unknown day '{wday}'."),
    };
}
