using SchedulingService.Domain.Enums;
using SchedulingService.Domain.Exceptions;

namespace SchedulingService.Domain.Entities;

/// <summary>
/// A Weekly Hours day: unavailable when it has no <see cref="Ranges"/>, otherwise available for each of
/// its time ranges. The ranges are kept in start-time order and never overlap; ranges that only touch
/// (one ends when the next starts) are allowed.
/// </summary>
public sealed record WeeklyHoursDay
{
    public WeeklyHoursDay(Weekday day, IEnumerable<HoursRange> ranges)
    {
        var sorted = InOrder(ranges.ToList()).Select(p => p.Range).ToList();
        var conflict = FindOverlaps(sorted).FirstOrDefault();
        if (conflict is not null)
        {
            throw new InvalidAvailabilityException(
                $"{day} has overlapping time ranges {Format(sorted[conflict.Earlier])} and {Format(sorted[conflict.Later])}.");
        }

        Day = day;
        Ranges = sorted;
    }

    public Weekday Day { get; }

    /// <summary>The day's time ranges in start-time order; empty when the day is unavailable.</summary>
    public IReadOnlyList<HoursRange> Ranges { get; }

    public bool Enabled => Ranges.Count > 0;

    /// <summary>An unavailable day.</summary>
    public static WeeklyHoursDay Off(Weekday day) => new(day, []);

    /// <summary>A day with a single time range.</summary>
    public static WeeklyHoursDay Single(Weekday day, HoursRange range) => new(day, [range]);

    /// <summary>
    /// Every overlap among <paramref name="ranges"/>, given in any order, as positions in that list. In
    /// start-then-end order, a range overlaps an earlier one exactly when it starts before the latest end
    /// seen so far, so each conflict names the later range and the range holding that latest end. Ranges
    /// that only touch do not overlap.
    /// </summary>
    public static IReadOnlyList<RangeConflict> FindOverlaps(IReadOnlyList<HoursRange> ranges)
    {
        var conflicts = new List<RangeConflict>();
        var ordered = InOrder(ranges);
        if (ordered.Count == 0)
        {
            return conflicts;
        }

        var reaching = ordered[0];
        for (var i = 1; i < ordered.Count; i++)
        {
            var current = ordered[i];
            if (Overlap(reaching.Range, current.Range))
            {
                conflicts.Add(new RangeConflict(current.Index, reaching.Index));
            }

            if (current.Range.End > reaching.Range.End)
            {
                reaching = current;
            }
        }

        return conflicts;
    }

    /// <summary>The ranges with their input positions, by start then end; equal ranges keep their input order.</summary>
    private static List<(int Index, HoursRange Range)> InOrder(IReadOnlyList<HoursRange> ranges) =>
        ranges
            .Select((range, index) => (Index: index, Range: range))
            .OrderBy(p => p.Range.Start)
            .ThenBy(p => p.Range.End)
            .ToList();

    /// <summary>True when two time ranges share some time; ranges that only touch do not overlap.</summary>
    private static bool Overlap(HoursRange a, HoursRange b) => a.Start < b.End && b.Start < a.End;

    public bool Equals(WeeklyHoursDay? other) =>
        other is not null && Day == other.Day && Ranges.SequenceEqual(other.Ranges);

    public override int GetHashCode() => HashCode.Combine(Day, Ranges.Count, Ranges.FirstOrDefault());

    private static string Format(HoursRange r) => $"{r.Start:HH\\:mm}-{r.End:HH\\:mm}";
}

/// <summary>
/// Two overlapping ranges of one day, as positions in the list given to <see cref="WeeklyHoursDay.FindOverlaps"/>:
/// the <see cref="Later"/> range runs into the <see cref="Earlier"/> one.
/// </summary>
public sealed record RangeConflict(int Later, int Earlier);
