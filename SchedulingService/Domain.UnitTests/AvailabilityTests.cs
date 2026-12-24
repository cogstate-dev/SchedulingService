using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using SchedulingService.Domain.Exceptions;

namespace Domain.UnitTests;

public class AvailabilityTests
{
    private static IEnumerable<WeeklyHoursDay> Week(params HoursRange[] ranges) =>
        Enum.GetValues<Weekday>().Select(d => new WeeklyHoursDay(d, ranges));

    private static HoursRange NineToFive => new(new TimeOnly(9, 0), new TimeOnly(17, 0));

    [Fact]
    public void Hours_must_start_before_they_end()
    {
        Assert.Throws<InvalidAvailabilityException>(() => new HoursRange(new TimeOnly(17, 0), new TimeOnly(9, 0)));
        Assert.Throws<InvalidAvailabilityException>(() => new HoursRange(new TimeOnly(9, 0), new TimeOnly(9, 0)));
    }

    [Fact]
    public void Weekly_hours_are_ordered_monday_to_sunday()
    {
        var reversed = Week().Reverse();

        var availability = new Availability("America/New_York", reversed, []);

        Assert.Equal(Enum.GetValues<Weekday>(), availability.WeeklyHours.Select(d => d.Day));
    }

    [Fact]
    public void A_day_is_enabled_only_when_it_has_hours()
    {
        Assert.True(WeeklyHoursDay.Single(Weekday.Monday, NineToFive).Enabled);
        Assert.False(WeeklyHoursDay.Off(Weekday.Monday).Enabled);
    }

    [Fact]
    public void Weekly_hours_need_every_day_exactly_once()
    {
        Assert.Throws<InvalidAvailabilityException>(() => new Availability("UTC", Week().Take(6), []));
        Assert.Throws<InvalidAvailabilityException>(() => new Availability("UTC", Week().Append(WeeklyHoursDay.Off(Weekday.Monday)), []));
    }

    [Fact]
    public void Date_specific_hours_are_sorted_and_one_per_date()
    {
        var later = new DateSpecificHoursEntry(new DateOnly(2026, 12, 24), NineToFive);
        var earlier = new DateSpecificHoursEntry(new DateOnly(2026, 12, 22), NineToFive);

        var availability = new Availability("UTC", Week(), [later, earlier]);

        Assert.Equal([earlier, later], availability.DateSpecificHours);
        Assert.Throws<InvalidAvailabilityException>(() => new Availability("UTC", Week(), [earlier, earlier]));
    }

    [Fact]
    public void A_time_zone_is_required()
    {
        Assert.Throws<InvalidAvailabilityException>(() => new Availability(" ", Week(), []));
    }

    private static HoursRange Range(string from, string to) => new(TimeOnly.Parse(from), TimeOnly.Parse(to));

    [Fact]
    public void A_day_keeps_its_ranges_in_start_order()
    {
        var afternoon = Range("13:00", "17:00");
        var morning = Range("09:00", "12:00");

        var day = new WeeklyHoursDay(Weekday.Monday, [afternoon, morning]);

        Assert.Equal([morning, afternoon], day.Ranges);
        Assert.True(day.Enabled);
    }

    [Fact]
    public void Ranges_that_only_touch_are_allowed()
    {
        var day = new WeeklyHoursDay(Weekday.Monday, [Range("12:00", "13:00"), Range("09:00", "12:00")]);

        Assert.Equal(2, day.Ranges.Count);
    }

    [Theory]
    [InlineData("09:00", "12:00", "11:00", "13:00")]
    [InlineData("09:00", "17:00", "10:00", "11:00")]
    [InlineData("09:00", "12:00", "09:00", "12:00")]
    public void Overlapping_ranges_on_one_day_are_rejected(string aFrom, string aTo, string bFrom, string bTo)
    {
        Assert.Throws<InvalidAvailabilityException>(
            () => new WeeklyHoursDay(Weekday.Monday, [Range(aFrom, aTo), Range(bFrom, bTo)]));
    }

    [Fact]
    public void A_day_with_no_ranges_is_unavailable()
    {
        Assert.False(WeeklyHoursDay.Off(Weekday.Sunday).Enabled);
        Assert.Empty(WeeklyHoursDay.Off(Weekday.Sunday).Ranges);
    }

    [Fact]
    public void Days_with_the_same_ranges_are_equal()
    {
        Assert.Equal(
            new WeeklyHoursDay(Weekday.Monday, [Range("09:00", "12:00"), Range("13:00", "17:00")]),
            new WeeklyHoursDay(Weekday.Monday, [Range("13:00", "17:00"), Range("09:00", "12:00")]));
    }

    [Fact]
    public void Touching_ranges_have_no_overlaps()
    {
        var overlaps = WeeklyHoursDay.FindOverlaps([Range("09:00", "12:00"), Range("12:00", "13:00"), Range("13:00", "17:00")]);

        Assert.Empty(overlaps);
    }

    [Fact]
    public void A_long_range_overlapping_two_later_ranges_reports_both_against_it()
    {
        var overlaps = WeeklyHoursDay.FindOverlaps([Range("09:00", "17:00"), Range("10:00", "11:00"), Range("12:00", "13:00")]);

        Assert.Equal([new RangeConflict(1, 0), new RangeConflict(2, 0)], overlaps);
    }

    [Fact]
    public void Unsorted_ranges_report_their_input_positions()
    {
        var overlaps = WeeklyHoursDay.FindOverlaps([Range("13:00", "17:00"), Range("09:00", "12:00"), Range("11:00", "14:00")]);

        Assert.Equal([new RangeConflict(2, 1), new RangeConflict(0, 2)], overlaps);
    }
}
