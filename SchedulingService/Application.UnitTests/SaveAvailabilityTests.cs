using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Application.Services;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using TestSupport;

namespace Application.UnitTests;

public class SaveAvailabilityTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);

    private static HoursRange Hours(int from, int to) => new(new TimeOnly(from, 0), new TimeOnly(to, 0));

    private static Availability Requested(string timeZone, params DateOnly[] dates) => new(
        timeZone,
        Enum.GetValues<Weekday>().Select(d => d <= Weekday.Friday ? WeeklyHoursDay.Single(d, Hours(9, 17)) : WeeklyHoursDay.Off(d)),
        dates.Select(d => new DateSpecificHoursEntry(d, Hours(10, 12))));

    private static (AvailabilityService Service, FakeCalendlyClient Calendly, FakeClock Clock) Create(string scheduleZone = "America/Chicago")
    {
        var calendly = new FakeCalendlyClient { Schedule = new ScheduleReference("https://api.calendly.com/user_availability_schedules/S1", scheduleZone) };
        var clock = new FakeClock(Now);
        return (new AvailabilityService(new FakeCurrentClinician("https://api.calendly.com/users/ME"), calendly, clock), calendly, clock);
    }

    [Fact]
    public async Task Writes_the_requested_hours_to_the_found_schedule_for_the_current_clinician()
    {
        var (service, calendly, _) = Create();

        await service.SaveAsync(Requested("America/Chicago", new DateOnly(2026, 12, 24)), CancellationToken.None);

        Assert.Equal("https://api.calendly.com/users/ME", Assert.Single(calendly.Requested).CalendlyUserUri);
        var (schedule, written) = Assert.Single(calendly.Written);
        Assert.Equal("https://api.calendly.com/user_availability_schedules/S1", schedule.Uri);
        Assert.Equal(5, written.WeeklyHours.Count(d => d.Enabled));
        Assert.Equal(new DateOnly(2026, 12, 24), Assert.Single(written.DateSpecificHours).Date);
    }

    [Fact]
    public async Task Keeps_the_schedules_time_zone_and_ignores_the_requested_one()
    {
        var (service, calendly, _) = Create("Europe/Paris");

        await service.SaveAsync(Requested("Asia/Tokyo"), CancellationToken.None);

        Assert.Equal("Europe/Paris", Assert.Single(calendly.Written).Availability.TimeZone);
    }

    [Fact]
    public async Task Drops_date_specific_hours_before_today_without_failing()
    {
        var (service, calendly, _) = Create("America/Chicago"); // 2026-12-20 06:00 there

        await service.SaveAsync(
            Requested("America/Chicago", new DateOnly(2026, 12, 19), new DateOnly(2026, 12, 20), new DateOnly(2026, 12, 21)),
            CancellationToken.None);

        Assert.Equal(
            [new DateOnly(2026, 12, 20), new DateOnly(2026, 12, 21)],
            Assert.Single(calendly.Written).Availability.DateSpecificHours.Select(e => e.Date));
    }

    [Fact]
    public async Task Writes_nothing_when_the_schedule_is_unsupported()
    {
        var (service, calendly, _) = Create();
        calendly.Failure = new UnsupportedScheduleException("Monday has more than one interval.");

        await Assert.ThrowsAsync<UnsupportedScheduleException>(() => service.SaveAsync(Requested("UTC"), CancellationToken.None));

        Assert.Empty(calendly.Written);
    }

    [Fact]
    public async Task An_unrecognised_schedule_time_zone_is_unsupported_and_writes_nothing()
    {
        var (service, calendly, _) = Create("Mars/Olympus");

        await Assert.ThrowsAsync<UnsupportedScheduleException>(() => service.SaveAsync(Requested("UTC"), CancellationToken.None));

        Assert.Empty(calendly.Written);
    }

    [Fact]
    public async Task Calendly_write_failures_reach_the_caller()
    {
        var (service, calendly, _) = Create();
        var failure = new CalendlyRejectedException("nope");
        calendly.WriteFailure = failure;

        var thrown = await Assert.ThrowsAsync<CalendlyRejectedException>(() => service.SaveAsync(Requested("UTC"), CancellationToken.None));

        Assert.Same(failure, thrown);
    }

    // "Today" is the date in the schedule's zone, not the server's: the same instant is a different date in each zone.
    [Theory]
    [InlineData("2026-12-20T20:00:00Z", "Pacific/Auckland", "2026-12-21")] // 09:00 on the 21st there
    [InlineData("2026-12-21T03:00:00Z", "America/Los_Angeles", "2026-12-20")] // 19:00 on the 20th there
    [InlineData("2026-12-20T23:59:59Z", "UTC", "2026-12-20")]
    [InlineData("2026-12-21T00:00:00Z", "UTC", "2026-12-21")]
    public void Today_is_the_current_date_in_the_schedules_time_zone(string instant, string zone, string expected)
    {
        var clock = new FakeClock(DateTimeOffset.Parse(instant));

        Assert.Equal(DateOnly.Parse(expected), PastDateFilter.TodayIn(zone, clock));
    }

    [Fact]
    public void At_the_day_boundary_a_date_is_past_in_one_zone_and_current_in_another()
    {
        // 2026-12-20 20:00 UTC: already the 21st in Auckland, still the 20th in UTC.
        var clock = new FakeClock(DateTimeOffset.Parse("2026-12-20T20:00:00Z"));
        var dates = new[] { new DateOnly(2026, 12, 20), new DateOnly(2026, 12, 21) };

        var auckland = PastDateFilter.DropPastDates(Requested("Pacific/Auckland", dates), PastDateFilter.TodayIn("Pacific/Auckland", clock));
        var utc = PastDateFilter.DropPastDates(Requested("UTC", dates), PastDateFilter.TodayIn("UTC", clock));

        Assert.Equal([new DateOnly(2026, 12, 21)], auckland.DateSpecificHours.Select(e => e.Date));
        Assert.Equal(dates, utc.DateSpecificHours.Select(e => e.Date));
    }
}
