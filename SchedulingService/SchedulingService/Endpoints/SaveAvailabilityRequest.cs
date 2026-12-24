using System.Globalization;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;

namespace SchedulingService.Api.Endpoints;

/// <summary>
/// The <c>PUT /api/availability</c> body: the <c>Availability</c> payload of the CTOP Setup Application.
/// <see cref="TimeZone"/> is accepted but never used; the schedule keeps its own time zone.
/// </summary>
public sealed record SaveAvailabilityRequest(
    string? TimeZone,
    List<WeeklyHoursDayRequest?>? WeeklyHours,
    List<DateSpecificHoursRequest?>? DateSpecificHours)
{
    /// <summary>Checks the payload and builds the Domain availability, or reports every problem by field.</summary>
    public (Availability? Availability, Dictionary<string, string[]> Errors) Validate()
    {
        var errors = new Dictionary<string, List<string>>();
        void Add(string field, string message)
        {
            if (!errors.TryGetValue(field, out var list))
            {
                errors[field] = list = [];
            }

            list.Add(message);
        }

        var week = new List<WeeklyHoursDay>();
        if (WeeklyHours is null || WeeklyHours.Count != 7)
        {
            Add("weeklyHours", "Weekly Hours must have exactly seven days, Monday to Sunday.");
        }
        else
        {
            var seen = new HashSet<Weekday>();
            for (var i = 0; i < WeeklyHours.Count; i++)
            {
                var day = WeeklyHours[i];
                var field = $"weeklyHours[{i}]";
                if (day is null || !TryParseDay(day.Day, out var weekday))
                {
                    Add($"{field}.day", "Day must be one of monday to sunday.");
                    continue;
                }

                if (!seen.Add(weekday))
                {
                    Add($"{field}.day", $"{day.Day} appears more than once.");
                    continue;
                }

                if (!day.Enabled)
                {
                    week.Add(WeeklyHoursDay.Off(weekday));
                    continue;
                }

                var ranges = ParseRanges(day.Ranges, field, Add);
                if (ranges is not null)
                {
                    week.Add(new WeeklyHoursDay(weekday, ranges));
                }
            }
        }

        var dates = new List<DateSpecificHoursEntry>();
        var seenDates = new HashSet<DateOnly>();
        for (var i = 0; i < (DateSpecificHours?.Count ?? 0); i++)
        {
            var entry = DateSpecificHours![i];
            var field = $"dateSpecificHours[{i}]";
            if (entry is null
                || !DateOnly.TryParseExact(entry.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                Add($"{field}.date", "Date must be a real date as yyyy-MM-dd.");
                continue;
            }

            if (!seenDates.Add(date))
            {
                Add($"{field}.date", $"{entry.Date} already has hours. Use one entry per date.");
                continue;
            }

            var hours = ParseHours(entry.Start, entry.End, field, Add);
            if (hours is not null)
            {
                dates.Add(new DateSpecificHoursEntry(date, hours));
            }
        }

        if (errors.Count > 0)
        {
            return (null, errors.ToDictionary(kv => kv.Key, kv => kv.Value.ToArray()));
        }

        // The time zone only has to be present to build the Domain model; the service replaces it
        // with the schedule's own.
        return (new Availability(TimeZone is { Length: > 0 } ? TimeZone : "UTC", week, dates), []);
    }

    /// <summary>
    /// An available day's time ranges, or null after reporting each problem on its range: an unreadable time,
    /// an end not after its start, no ranges at all, or a range that overlaps another one (touching is fine).
    /// </summary>
    private static List<HoursRange>? ParseRanges(List<TimeRangeRequest?>? ranges, string dayField, Action<string, string> add)
    {
        if (ranges is null || ranges.Count == 0)
        {
            add($"{dayField}.ranges", "An available day needs at least one time range.");
            return null;
        }

        var parsed = new List<(int Index, HoursRange Range)>();
        var failed = false;
        for (var i = 0; i < ranges.Count; i++)
        {
            var field = $"{dayField}.ranges[{i}]";
            var range = ranges[i];
            var hours = range is null
                ? ReportMissing(field, add)
                : ParseHours(range.Start, range.End, field, add);
            if (hours is null)
            {
                failed = true;
            }
            else
            {
                parsed.Add((i, hours));
            }
        }

        // The Domain reports each overlap by position among the parsed ranges; the error goes on the later
        // range and names the earlier range it runs into.
        foreach (var conflict in WeeklyHoursDay.FindOverlaps(parsed.Select(p => p.Range).ToList()))
        {
            failed = true;
            var later = parsed[conflict.Later];
            var earlier = parsed[conflict.Earlier];
            add(
                $"{dayField}.ranges[{later.Index}].start",
                $"This range overlaps range {earlier.Index + 1} ({earlier.Range.Start:HH\\:mm}-{earlier.Range.End:HH\\:mm}) on the same day.");
        }

        return failed ? null : parsed.Select(p => p.Range).ToList();
    }

    private static HoursRange? ReportMissing(string field, Action<string, string> add)
    {
        add(field, "A time range with a start and an end is required.");
        return null;
    }

    private static HoursRange? ParseHours(string? start, string? end, string field, Action<string, string> add)
    {
        var startOk = TimeOnly.TryParseExact(start, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var from);
        var endOk = TimeOnly.TryParseExact(end, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var to);
        if (!startOk)
        {
            add($"{field}.start", "Start time must be a time as HH:mm.");
        }

        if (!endOk)
        {
            add($"{field}.end", "End time must be a time as HH:mm.");
        }

        if (!startOk || !endOk)
        {
            return null;
        }

        if (from >= to)
        {
            add($"{field}.end", "End time must be after start time.");
            return null;
        }

        return new HoursRange(from, to);
    }

    private static bool TryParseDay(string? name, out Weekday day)
    {
        day = default;
        return name is { Length: > 0 }
            && Enum.TryParse(name, ignoreCase: true, out day)
            && Enum.IsDefined(day)
            && !int.TryParse(name, out _);
    }
}

public sealed record WeeklyHoursDayRequest(string? Day, bool Enabled, List<TimeRangeRequest?>? Ranges);

public sealed record TimeRangeRequest(string? Start, string? End);

public sealed record DateSpecificHoursRequest(string? Date, string? Start, string? End);
