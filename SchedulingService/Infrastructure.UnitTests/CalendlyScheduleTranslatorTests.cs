using SchedulingService.Application.Exceptions;
using SchedulingService.Domain.Enums;
using SchedulingService.Infrastructure.Calendly;

namespace Infrastructure.UnitTests;

public class CalendlyScheduleTranslatorTests
{
    private static CalendlyRule Wday(string day, params (string From, string To)[] intervals) =>
        new("wday", day, null, intervals.Select(i => new CalendlyInterval(i.From, i.To)).ToList());

    private static CalendlyRule Date(string date, params (string From, string To)[] intervals) =>
        new("date", null, date, intervals.Select(i => new CalendlyInterval(i.From, i.To)).ToList());

    private static CalendlySchedule Schedule(params CalendlyRule[] rules) =>
        new("uri", "Working hours", true, "America/Chicago", rules);

    private static CalendlyRule[] FullWeek(params CalendlyRule[] overrides)
    {
        var days = new[] { "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday" };
        return days.Select(d => overrides.FirstOrDefault(o => o.Wday == d) ?? Wday(d)).ToArray();
    }

    [Fact]
    public void Orders_the_week_monday_to_sunday_with_hours_on_enabled_days_only()
    {
        var rules = FullWeek(Wday("sunday", ("10:00", "12:00")), Wday("monday", ("09:00", "17:30")));

        var availability = CalendlyScheduleTranslator.Translate(Schedule(rules));

        Assert.Equal("America/Chicago", availability.TimeZone);
        Assert.Equal(Enum.GetValues<Weekday>(), availability.WeeklyHours.Select(d => d.Day));
        var monday = availability.WeeklyHours[0];
        Assert.True(monday.Enabled);
        var range = Assert.Single(monday.Ranges);
        Assert.Equal(new TimeOnly(9, 0), range.Start);
        Assert.Equal(new TimeOnly(17, 30), range.End);
        Assert.False(availability.WeeklyHours[1].Enabled);
        Assert.Equal(new TimeOnly(10, 0), Assert.Single(availability.WeeklyHours[6].Ranges).Start);
    }

    [Fact]
    public void Supports_several_intervals_on_a_weekday_in_start_order()
    {
        var rules = FullWeek(Wday("tuesday", ("13:00", "17:00"), ("09:00", "12:00")));

        var tuesday = CalendlyScheduleTranslator.Translate(Schedule(rules)).WeeklyHours[1];

        Assert.Equal(
            [(new TimeOnly(9, 0), new TimeOnly(12, 0)), (new TimeOnly(13, 0), new TimeOnly(17, 0))],
            tuesday.Ranges.Select(r => (r.Start, r.End)));
    }

    [Fact]
    public void Supports_weekday_intervals_that_only_touch()
    {
        var rules = FullWeek(Wday("tuesday", ("09:00", "12:00"), ("12:00", "13:00")));

        var tuesday = CalendlyScheduleTranslator.Translate(Schedule(rules)).WeeklyHours[1];

        Assert.Equal(2, tuesday.Ranges.Count);
    }

    [Fact]
    public void Translates_date_rules_into_date_specific_hours_in_date_order()
    {
        var rules = FullWeek().Append(Date("2026-12-24", ("10:00", "12:00"))).Append(Date("2026-12-22", ("09:00", "11:00"))).ToArray();

        var availability = CalendlyScheduleTranslator.Translate(Schedule(rules));

        Assert.Equal(
            [new DateOnly(2026, 12, 22), new DateOnly(2026, 12, 24)],
            availability.DateSpecificHours.Select(e => e.Date));
        Assert.Equal(new TimeOnly(10, 0), availability.DateSpecificHours[1].Hours.Start);
    }

    [Fact]
    public void Ignores_a_stray_date_on_a_weekday_rule()
    {
        var stray = new CalendlyRule("wday", "monday", "2022-12-31", [new CalendlyInterval("09:00", "17:00")]);

        var availability = CalendlyScheduleTranslator.Translate(Schedule(FullWeek(stray)));

        Assert.Empty(availability.DateSpecificHours);
        Assert.True(availability.WeeklyHours[0].Enabled);
    }

    [Fact]
    public void A_missing_weekday_rule_is_an_unavailable_day()
    {
        var availability = CalendlyScheduleTranslator.Translate(Schedule(Wday("monday", ("09:00", "17:00"))));

        Assert.Equal(1, availability.WeeklyHours.Count(d => d.Enabled));
    }

    public static TheoryData<string, CalendlyRule[]> UnsupportedSchedules() => new()
    {
        { "overlapping intervals on a weekday", FullWeek(Wday("tuesday", ("09:00", "13:00"), ("12:00", "17:00"))) },
        { "identical intervals on a weekday", FullWeek(Wday("tuesday", ("09:00", "12:00"), ("09:00", "12:00"))) },
        { "an interval inside another on a weekday", FullWeek(Wday("tuesday", ("09:00", "17:00"), ("10:00", "11:00"))) },
        { "a second weekday interval that cannot be read", FullWeek(Wday("tuesday", ("09:00", "12:00"), ("1pm", "17:00"))) },
        { "two intervals on a date", FullWeek().Append(Date("2026-12-22", ("09:00", "10:00"), ("11:00", "12:00"))).ToArray() },
        { "a date rule with no intervals", FullWeek().Append(Date("2026-12-22")).ToArray() },
        { "a repeated weekday rule", FullWeek().Append(Wday("monday", ("09:00", "17:00"))).Append(Wday("monday", ("10:00", "11:00"))).ToArray() },
        { "a repeated date rule", FullWeek().Append(Date("2026-12-22", ("09:00", "10:00"))).Append(Date("2026-12-22", ("11:00", "12:00"))).ToArray() },
        { "an interval that ends before it starts", FullWeek(Wday("monday", ("17:00", "09:00"))) },
        { "an unreadable time", FullWeek(Wday("monday", ("9am", "5pm"))) },
        { "an unknown rule type", FullWeek().Append(new CalendlyRule("holiday", null, null, [])).ToArray() },
        { "an unknown weekday", [new CalendlyRule("wday", "funday", null, [])] },
    };

    [Theory]
    [MemberData(nameof(UnsupportedSchedules))]
    public void Reports_schedules_it_cannot_represent_as_unsupported(string _, CalendlyRule[] rules)
    {
        Assert.Throws<UnsupportedScheduleException>(() => CalendlyScheduleTranslator.Translate(Schedule(rules)));
    }

    [Fact]
    public void A_schedule_without_a_time_zone_is_unsupported()
    {
        var schedule = new CalendlySchedule("uri", "n", true, null, FullWeek());

        Assert.Throws<UnsupportedScheduleException>(() => CalendlyScheduleTranslator.Translate(schedule));
    }

    [Fact]
    public void Chooses_the_default_schedule_and_none_when_there_is_no_default()
    {
        var other = new CalendlySchedule("a", "Other", false, "UTC", []);
        var main = new CalendlySchedule("b", "Main", true, "UTC", []);

        Assert.Same(main, CalendlyScheduleTranslator.ChooseDefault([other, main]));
        Assert.Null(CalendlyScheduleTranslator.ChooseDefault([other]));
    }
}
