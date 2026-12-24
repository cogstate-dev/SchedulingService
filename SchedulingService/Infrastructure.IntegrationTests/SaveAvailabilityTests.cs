using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Application.Services;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using SchedulingService.Infrastructure;
using TestSupport;
using static TestSupport.ScheduleJson;

namespace Infrastructure.IntegrationTests;

/// <summary>Saving through the real Calendly client and the real use case, against the stub Calendly server.</summary>
public sealed class SaveAvailabilityTests : IDisposable
{
    private const string UserUri = "https://api.calendly.com/users/AAAA";
    private const string Token = "test-token-123";

    private readonly CalendlyStub _stub = CalendlyStub.Start();
    private readonly ServiceProvider _provider;

    public SaveAvailabilityTests()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Calendly:BaseUrl"] = _stub.BaseUrl,
            ["Calendly:AccessToken"] = Token,
            ["ConfiguredClinician:CalendlyUserUri"] = UserUri,
        }).Build();
        _provider = new ServiceCollection().AddInfrastructure(configuration).BuildServiceProvider();
    }

    public void Dispose()
    {
        _provider.Dispose();
        _stub.Dispose();
    }

    private static HoursRange Range(string from, string to) => new(TimeOnly.Parse(from), TimeOnly.Parse(to));

    private static Availability Requested(string timeZone, params DateSpecificHoursEntry[] dates) => new(
        timeZone,
        Enum.GetValues<Weekday>().Select(d => d switch
        {
            Weekday.Monday or Weekday.Tuesday => WeeklyHoursDay.Single(d, Range("09:00", "17:00")),
            Weekday.Sunday => WeeklyHoursDay.Single(d, Range("10:00", "12:30")),
            _ => WeeklyHoursDay.Off(d),
        }),
        dates);

    private static Availability RequestedWithTwoMondayRanges() => new(
        "UTC",
        Enum.GetValues<Weekday>().Select(d => d == Weekday.Monday
            ? new WeeklyHoursDay(d, [Range("13:00", "17:00"), Range("09:00", "12:00")])
            : WeeklyHoursDay.Off(d)),
        []);

    private AvailabilityService Service(DateTimeOffset now) =>
        new(new FakeCurrentClinician(UserUri), _provider.GetRequiredService<ICalendlyClient>(), new FakeClock(now));

    private static readonly DateTimeOffset Now = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);

    private Task Save(Availability requested) => Service(Now).SaveAsync(requested, CancellationToken.None);

    [Fact]
    public async Task Patches_the_default_schedule_with_exactly_the_weekday_and_date_rules_and_its_own_time_zone()
    {
        _stub.ReturnSchedules(
            Schedule(false, "UTC", Wday("monday", ("01:00", "02:00"))),
            Schedule(true, "America/Chicago", [.. OfficeWeek(), Date("2026-12-30", ("09:00", "10:00"))]));
        _stub.RespondToUpdate(200, "{}");

        await Save(Requested(
            "Asia/Tokyo",
            new DateSpecificHoursEntry(new DateOnly(2026, 12, 24), Range("10:00", "12:00")),
            new DateSpecificHoursEntry(new DateOnly(2026, 12, 19), Range("08:00", "09:00"))));

        var update = Assert.Single(_stub.ScheduleUpdates());
        Assert.Equal("/user_availability_schedules/SCHEDULE", update.Path);
        Assert.Equal($"Bearer {Token}", update.Authorization);
        const string expected = """
            {"timezone":"America/Chicago","rules":[
              {"type":"wday","wday":"sunday","intervals":[{"from":"10:00","to":"12:30"}]},
              {"type":"wday","wday":"monday","intervals":[{"from":"09:00","to":"17:00"}]},
              {"type":"wday","wday":"tuesday","intervals":[{"from":"09:00","to":"17:00"}]},
              {"type":"wday","wday":"wednesday","intervals":[]},
              {"type":"wday","wday":"thursday","intervals":[]},
              {"type":"wday","wday":"friday","intervals":[]},
              {"type":"wday","wday":"saturday","intervals":[]},
              {"type":"date","date":"2026-12-24","intervals":[{"from":"10:00","to":"12:00"}]}
            ]}
            """;
        Assert.Equal(Normalise(expected), Normalise(update.Body));
    }

    [Fact]
    public async Task Patches_every_range_of_a_weekday_as_a_sorted_interval_of_its_rule()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", [.. OfficeWeek(), Date("2026-12-30", ("09:00", "10:00"))]));
        _stub.RespondToUpdate(200, "{}");

        await Save(RequestedWithTwoMondayRanges());

        var update = Assert.Single(_stub.ScheduleUpdates());
        const string expected = """
            {"timezone":"UTC","rules":[
              {"type":"wday","wday":"sunday","intervals":[]},
              {"type":"wday","wday":"monday","intervals":[{"from":"09:00","to":"12:00"},{"from":"13:00","to":"17:00"}]},
              {"type":"wday","wday":"tuesday","intervals":[]},
              {"type":"wday","wday":"wednesday","intervals":[]},
              {"type":"wday","wday":"thursday","intervals":[]},
              {"type":"wday","wday":"friday","intervals":[]},
              {"type":"wday","wday":"saturday","intervals":[]}
            ]}
            """;
        Assert.Equal(Normalise(expected), Normalise(update.Body));
    }

    [Fact]
    public async Task Patches_a_schedule_that_already_has_two_intervals_on_a_weekday()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", Wday("monday", ("09:00", "12:00"), ("13:00", "17:00"))));
        _stub.RespondToUpdate(200, "{}");

        await Save(RequestedWithTwoMondayRanges());

        Assert.Single(_stub.ScheduleUpdates());
    }

    [Fact]
    public async Task Sends_no_patch_when_weekday_intervals_overlap()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", Wday("monday", ("09:00", "13:00"), ("12:00", "17:00"))));
        _stub.RespondToUpdate(200, "{}");

        await Assert.ThrowsAsync<UnsupportedScheduleException>(() => Save(Requested("UTC")));

        Assert.Empty(_stub.ScheduleUpdates());
    }

    [Fact]
    public async Task Sends_no_patch_when_a_date_rule_has_two_intervals()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", [.. OfficeWeek(), Date("2026-12-22", ("09:00", "10:00"), ("11:00", "12:00"))]));
        _stub.RespondToUpdate(200, "{}");

        await Assert.ThrowsAsync<UnsupportedScheduleException>(() => Save(Requested("UTC")));

        Assert.Empty(_stub.ScheduleUpdates());
    }

    [Fact]
    public async Task Sends_no_patch_when_the_schedule_is_unsupported()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", Wday("monday", ("09:00", "13:00"), ("12:00", "17:00"))));
        _stub.RespondToUpdate(200, "{}");

        await Assert.ThrowsAsync<UnsupportedScheduleException>(() => Save(Requested("UTC")));

        Assert.Empty(_stub.ScheduleUpdates());
    }

    [Fact]
    public async Task Sends_no_patch_when_a_date_rule_has_no_intervals()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", [.. OfficeWeek(), Date("2026-12-25")]));

        await Assert.ThrowsAsync<UnsupportedScheduleException>(() => Save(Requested("UTC")));

        Assert.Empty(_stub.ScheduleUpdates());
    }

    [Fact]
    public async Task Sends_no_patch_when_there_is_no_default_schedule()
    {
        _stub.ReturnSchedules(Schedule(false, "UTC", OfficeWeek()));

        await Assert.ThrowsAsync<NoDefaultScheduleException>(() => Save(Requested("UTC")));

        Assert.Empty(_stub.ScheduleUpdates());
    }

    [Fact]
    public async Task A_calendly_400_becomes_a_rejection_carrying_its_message()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", OfficeWeek()));
        _stub.RespondToUpdate(400, """{"title":"Invalid Argument","message":"The date rule 2026-12-24 is invalid."}""");

        var ex = await Assert.ThrowsAsync<CalendlyRejectedException>(() => Save(Requested("UTC")));

        Assert.Equal("The date rule 2026-12-24 is invalid.", ex.Message);
    }

    [Theory]
    [InlineData(401)]
    [InlineData(403)]
    [InlineData(404)]
    [InlineData(500)]
    [InlineData(503)]
    public async Task Other_calendly_failures_are_reported_as_unavailable(int status)
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", OfficeWeek()));
        _stub.RespondToUpdate(status, """{"title":"nope"}""");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(() => Save(Requested("UTC")));
    }

    [Fact]
    public async Task A_calendly_429_on_the_update_carries_the_retry_after_value()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", OfficeWeek()));
        _stub.RespondToUpdate(429, """{"title":"Too many"}""", new Dictionary<string, string> { ["Retry-After"] = "9" });

        var ex = await Assert.ThrowsAsync<CalendlyRateLimitedException>(() => Save(Requested("UTC")));

        Assert.Equal("9", ex.RetryAfter);
    }

    private static string Normalise(string json) => JsonSerializer.Serialize(JsonDocument.Parse(json).RootElement);
}
