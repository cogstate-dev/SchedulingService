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

        var weekly = new Dictionary<Weekday, List<HoursRange>>();
        var dates = new Dictionary<DateOnly, HoursRange>();

        foreach (var rule in schedule.Rules)
        {
            switch (rule.Type)
            {
                case "wday":
                    // A stray "date" on a wday rule is a documented Calendly doc error; ignore it.
                    var day = ParseWeekday(rule.Wday);
                    if (!weekly.TryAdd(day, Ranges(rule, $"{day}")))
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
            .Select(d => CreateDay(d, weekly.GetValueOrDefault(d) ?? []));
        var entries = dates.Select(kv => new DateSpecificHoursEntry(kv.Key, kv.Value));
        return new Availability(schedule.TimeZone, week, entries);
    }

    /// <summary>A weekday rule's intervals as time ranges; an unreadable interval is unsupported.</summary>
    private static List<HoursRange> Ranges(CalendlyRule rule, string where) =>
        rule.Intervals.Select(i => ParseInterval(i, where)).ToList();

    /// <summary>
    /// A weekday with several intervals is supported, but intervals that overlap are not (they could not be
    /// shown without changing what Calendly holds); intervals that only touch are fine.
    /// </summary>
    private static WeeklyHoursDay CreateDay(Weekday day, List<HoursRange> ranges)
    {
        if (WeeklyHoursDay.FindOverlaps(ranges).Count > 0)
        {
            throw new UnsupportedScheduleException($"{day} has overlapping intervals.");
        }

        return new WeeklyHoursDay(day, ranges);
    }

    /// <summary>A date rule's only interval, or null when it has none; more than one is unsupported.</summary>
    private static HoursRange? SingleRange(CalendlyRule rule, string where) => rule.Intervals.Count switch
    {
        0 => null,
        1 => ParseInterval(rule.Intervals[0], where),
        _ => throw new UnsupportedScheduleException($"{where} has more than one interval."),
    };

    private static HoursRange ParseInterval(CalendlyInterval interval, string where)
    {
        if (!TimeOnly.TryParseExact(interval.From, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from)
            || !TimeOnly.TryParseExact(interval.To, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to)
            || from >= to)
        {
            throw new UnsupportedScheduleException($"{where} has an interval ({interval.From}-{interval.To}) this screen cannot show.");
        }

        return new HoursRange(from, to);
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
