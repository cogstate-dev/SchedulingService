using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Application.Services;
using TestSupport;

namespace Application.UnitTests;

public class MeetingTimeConverterTests
{
    private static CalendlyAvailableTimes Times(string zone, int minutes, params string[] utcStarts) =>
        new(zone, minutes, utcStarts.Select(s => DateTimeOffset.Parse(s)).ToList());

    private static MeetingTime Slot(string date, string start, string end) =>
        new(DateOnly.Parse(date), TimeOnly.Parse(start), TimeOnly.Parse(end));

    [Fact]
    public void Converts_a_utc_start_to_the_schedules_clock_and_adds_the_event_duration()
    {
        var result = MeetingTimeConverter.Convert(Times("America/New_York", 45, "2026-12-21T14:00:00Z"));

        Assert.Equal([Slot("2026-12-21", "09:00", "09:45")], result);
    }

    [Fact]
    public void The_same_utc_time_is_a_different_local_time_either_side_of_a_daylight_saving_end()
    {
        // New York leaves daylight saving at 06:00 UTC on 2026-11-01.
        var result = MeetingTimeConverter.Convert(Times("America/New_York", 30, "2026-10-31T13:00:00Z", "2026-11-02T13:00:00Z"));

        Assert.Equal([Slot("2026-10-31", "09:00", "09:30"), Slot("2026-11-02", "08:00", "08:30")], result);
    }

    [Fact]
    public void The_repeated_hour_when_daylight_saving_ends_gives_two_slots_at_the_same_local_time()
    {
        // 01:30 EDT, then the clock falls back from 02:00 EDT to 01:00 EST, so 30 real minutes later reads 01:00.
        var result = MeetingTimeConverter.Convert(Times("America/New_York", 30, "2026-11-01T05:30:00Z", "2026-11-01T06:30:00Z"));

        Assert.Equal([Slot("2026-11-01", "01:30", "01:00"), Slot("2026-11-01", "01:30", "02:00")], result);
    }

    [Fact]
    public void A_slot_before_the_spring_forward_gap_ends_after_it_in_real_elapsed_time()
    {
        // 01:45 EST, then the clock jumps from 02:00 to 03:00; 30 real minutes after 01:45 is 03:15.
        var result = MeetingTimeConverter.Convert(Times("America/New_York", 30, "2026-03-08T06:45:00Z"));

        Assert.Equal([Slot("2026-03-08", "01:45", "03:15")], result);
    }

    [Theory]
    [InlineData("America/Los_Angeles", "2026-12-20", "18:30", "19:00")]
    [InlineData("Asia/Tokyo", "2026-12-21", "11:30", "12:00")]
    [InlineData("UTC", "2026-12-21", "02:30", "03:00")]
    public void A_slot_just_after_midnight_utc_lands_on_the_schedules_own_date(string zone, string date, string start, string end)
    {
        var result = MeetingTimeConverter.Convert(Times(zone, 30, "2026-12-21T02:30:00Z"));

        Assert.Equal([Slot(date, start, end)], result);
    }

    [Fact]
    public void A_slot_in_a_zone_ahead_of_utc_moves_to_the_next_date()
    {
        var result = MeetingTimeConverter.Convert(Times("Asia/Tokyo", 30, "2026-12-20T16:00:00Z"));

        Assert.Equal([Slot("2026-12-21", "01:00", "01:30")], result);
    }

    [Fact]
    public void A_slot_that_crosses_midnight_ends_on_the_next_day_with_a_small_end_time()
    {
        var result = MeetingTimeConverter.Convert(Times("UTC", 30, "2026-12-20T23:45:00Z"));

        Assert.Equal([Slot("2026-12-20", "23:45", "00:15")], result);
    }

    [Fact]
    public void Sorts_by_date_and_time_and_drops_repeated_starts()
    {
        var result = MeetingTimeConverter.Convert(
            Times("UTC", 30, "2026-12-22T09:00:00Z", "2026-12-21T15:00:00Z", "2026-12-21T09:00:00Z", "2026-12-21T09:00:00Z"));

        Assert.Equal(
            [Slot("2026-12-21", "09:00", "09:30"), Slot("2026-12-21", "15:00", "15:30"), Slot("2026-12-22", "09:00", "09:30")],
            result);
    }

    [Fact]
    public void No_slots_gives_an_empty_list()
    {
        Assert.Empty(MeetingTimeConverter.Convert(Times("UTC", 30)));
    }

    [Fact]
    public void An_unknown_time_zone_is_reported_as_a_calendly_problem()
    {
        Assert.Throws<CalendlyUnavailableException>(() => MeetingTimeConverter.Convert(Times("Mars/Olympus", 30, "2026-12-21T09:00:00Z")));
    }
}

public class MeetingTimesServiceTests
{
    private const string EventType = "https://api.calendly.com/event_types/EVT";
    private static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, 750, TimeSpan.Zero);

    private static (AvailabilityService Service, FakeCalendlyClient Calendly) Create(string? eventTypeUri = EventType)
    {
        var calendly = new FakeCalendlyClient();
        var clinician = new FakeCurrentClinician("https://api.calendly.com/users/ME", eventTypeUri);
        return (new AvailabilityService(clinician, calendly, new FakeClock(Now)), calendly);
    }

    [Fact]
    public async Task Asks_for_the_configured_event_type_from_now_for_31_days_in_one_request()
    {
        var (service, calendly) = Create();

        await service.GetMeetingTimesAsync(CancellationToken.None);

        var (eventType, start, end) = Assert.Single(calendly.AvailableTimesRequested);
        Assert.Equal(EventType, eventType);
        Assert.Equal(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero), start);
        Assert.True(start <= Now, "the start must not be in the future of now, nor after it by rounding");
        Assert.Equal(start.AddDays(31), end);
        Assert.Equal("https://api.calendly.com/users/ME", Assert.Single(calendly.Requested).CalendlyUserUri);
    }

    [Fact]
    public async Task Returns_the_slots_in_the_schedules_time_zone()
    {
        var (service, calendly) = Create();
        calendly.AvailableTimes = new CalendlyAvailableTimes("America/Chicago", 30, [DateTimeOffset.Parse("2026-12-21T15:00:00Z")]);

        var result = await service.GetMeetingTimesAsync(CancellationToken.None);

        Assert.Equal(new MeetingTime(new DateOnly(2026, 12, 21), new TimeOnly(9, 0), new TimeOnly(9, 30)), Assert.Single(result));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task A_missing_event_type_is_reported_without_calling_calendly(string? eventType)
    {
        var (service, calendly) = Create(eventType);

        await Assert.ThrowsAsync<EventTypeNotConfiguredException>(() => service.GetMeetingTimesAsync(CancellationToken.None));

        Assert.Empty(calendly.AvailableTimesRequested);
    }

    [Fact]
    public async Task Calendly_failures_reach_the_caller_unchanged()
    {
        var (service, calendly) = Create();
        var failure = new CalendlyRateLimitedException("9");
        calendly.Failure = failure;

        var thrown = await Assert.ThrowsAsync<CalendlyRateLimitedException>(() => service.GetMeetingTimesAsync(CancellationToken.None));

        Assert.Same(failure, thrown);
    }
}
