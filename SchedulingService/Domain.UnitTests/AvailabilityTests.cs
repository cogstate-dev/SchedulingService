using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using SchedulingService.Domain.Exceptions;

namespace Domain.UnitTests;

public class AvailabilityTests
{
    private static IEnumerable<WeeklyHoursDay> Week(HoursRange? hours = null) =>
        Enum.GetValues<Weekday>().Select(d => new WeeklyHoursDay(d, hours));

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
        Assert.True(new WeeklyHoursDay(Weekday.Monday, NineToFive).Enabled);
        Assert.False(new WeeklyHoursDay(Weekday.Monday, null).Enabled);
    }

    [Fact]
    public void Weekly_hours_need_every_day_exactly_once()
    {
        Assert.Throws<InvalidAvailabilityException>(() => new Availability("UTC", Week().Take(6), []));
        Assert.Throws<InvalidAvailabilityException>(() => new Availability("UTC", Week().Append(new WeeklyHoursDay(Weekday.Monday, null)), []));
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
}
