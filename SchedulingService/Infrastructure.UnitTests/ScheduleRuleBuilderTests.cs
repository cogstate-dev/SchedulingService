using System.Text.Json;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using SchedulingService.Infrastructure.Calendly;

namespace Infrastructure.UnitTests;

public class ScheduleRuleBuilderTests
{
    private static HoursRange Range(string from, string to) => new(TimeOnly.Parse(from), TimeOnly.Parse(to));

    private static Availability Sample(params DateSpecificHoursEntry[] dates) => new(
        "America/Chicago",
        Enum.GetValues<Weekday>().Select(d => d switch
        {
            Weekday.Monday => WeeklyHoursDay.Single(d, Range("09:00", "17:30")),
            Weekday.Sunday => WeeklyHoursDay.Single(d, Range("10:00", "12:00")),
            Weekday.Wednesday => new WeeklyHoursDay(d, [Range("14:00", "17:00"), Range("08:00", "12:00"), Range("12:00", "13:00")]),
            _ => WeeklyHoursDay.Off(d),
        }),
        dates);

    [Fact]
    public void Builds_seven_weekday_rules_sunday_first_with_empty_intervals_for_disabled_days()
    {
        var rules = ScheduleRuleBuilder.Build(Sample());

        Assert.Equal(7, rules.Count);
        Assert.All(rules, r => Assert.Equal("wday", r.Type));
        Assert.Equal(
            ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"],
            rules.Select(r => r.Wday));
        var sunday = Assert.Single(rules[0].Intervals);
        Assert.Equal(("10:00", "12:00"), (sunday.From, sunday.To));
        var monday = Assert.Single(rules[1].Intervals);
        Assert.Equal(("09:00", "17:30"), (monday.From, monday.To));
        Assert.Empty(rules[2].Intervals);
        Assert.Empty(rules[6].Intervals);
    }

    [Fact]
    public void Sends_every_range_of_a_day_as_an_interval_sorted_by_start_and_touching_ranges_stay_separate()
    {
        var wednesday = ScheduleRuleBuilder.Build(Sample()).Single(r => r.Wday == "wednesday");

        Assert.Equal(
            [("08:00", "12:00"), ("12:00", "13:00"), ("14:00", "17:00")],
            wednesday.Intervals.Select(i => (i.From, i.To)));
    }

    [Fact]
    public void Adds_one_date_rule_per_entry_after_the_weekday_rules()
    {
        var rules = ScheduleRuleBuilder.Build(Sample(
            new DateSpecificHoursEntry(new DateOnly(2026, 12, 24), Range("10:00", "12:00")),
            new DateSpecificHoursEntry(new DateOnly(2026, 12, 31), Range("08:15", "09:45"))));

        Assert.Equal(9, rules.Count);
        var dates = rules.Skip(7).ToList();
        Assert.All(dates, r => Assert.Equal("date", r.Type));
        Assert.Equal(["2026-12-24", "2026-12-31"], dates.Select(r => r.Date));
        Assert.Equal("08:15", Assert.Single(dates[1].Intervals).From);
    }

    [Fact]
    public void A_weekday_rule_has_no_date_and_a_date_rule_has_no_weekday()
    {
        var rules = ScheduleRuleBuilder.Build(Sample(
            new DateSpecificHoursEntry(new DateOnly(2026, 12, 24), Range("10:00", "12:00"))));

        Assert.All(rules.Where(r => r.Type == "wday"), r => Assert.Null(r.Date));
        Assert.Null(rules[^1].Wday);
    }

    [Fact]
    public void Times_are_zero_padded_24_hour_regardless_of_culture()
    {
        var previous = Thread.CurrentThread.CurrentCulture;
        Thread.CurrentThread.CurrentCulture = new System.Globalization.CultureInfo("ar-SA");
        try
        {
            var rules = ScheduleRuleBuilder.Build(Sample(
                new DateSpecificHoursEntry(new DateOnly(2026, 1, 5), Range("07:05", "21:00"))));

            Assert.Equal("2026-01-05", rules[^1].Date);
            Assert.Equal(("07:05", "21:00"), (rules[^1].Intervals[0].From, rules[^1].Intervals[0].To));
        }
        finally
        {
            Thread.CurrentThread.CurrentCulture = previous;
        }
    }
}
