using System.Web;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Infrastructure;
using TestSupport;
using static TestSupport.ScheduleJson;

namespace Infrastructure.IntegrationTests;

/// <summary>Reading an event type's available times with the real Calendly client against the stub Calendly server.</summary>
public sealed class MeetingTimesClientTests : IDisposable
{
    private const string UserUri = "https://api.calendly.com/users/AAAA";
    private const string EventTypeUri = "https://api.calendly.com/event_types/BBBB";
    private const string Token = "test-token-123";

    private static readonly DateTimeOffset Start = new(2026, 12, 20, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset End = Start.AddDays(31);

    private readonly CalendlyStub _stub = CalendlyStub.Start();
    private readonly ServiceProvider _provider;

    public MeetingTimesClientTests()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Calendly:BaseUrl"] = _stub.BaseUrl,
            ["Calendly:AccessToken"] = Token,
            ["ConfiguredClinician:CalendlyUserUri"] = UserUri,
        }).Build();
        _provider = new ServiceCollection().AddInfrastructure(configuration).BuildServiceProvider();
        _stub.ReturnSchedules(Schedule(true, "America/Chicago", OfficeWeek()));
        _stub.ReturnEventType(30);
        _stub.ReturnAvailableTimes();
    }

    private Task<CalendlyAvailableTimes> Load() =>
        _provider.GetRequiredService<ICalendlyClient>()
            .GetAvailableTimesAsync(new Clinician(UserUri, EventTypeUri), EventTypeUri, Start, End, CancellationToken.None);

    public void Dispose()
    {
        _provider.Dispose();
        _stub.Dispose();
    }

    [Fact]
    public async Task Reads_the_slot_starts_the_schedule_zone_and_the_event_duration()
    {
        _stub.ReturnEventType(45);
        _stub.ReturnAvailableTimes("2026-12-21T15:00:00.000000Z", "2026-12-21T15:45:00.000000Z");

        var times = await Load();

        Assert.Equal("America/Chicago", times.TimeZone);
        Assert.Equal(45, times.DurationMinutes);
        Assert.Equal(
            [DateTimeOffset.Parse("2026-12-21T15:00:00Z"), DateTimeOffset.Parse("2026-12-21T15:45:00Z")],
            times.Starts);
    }

    [Fact]
    public async Task Asks_once_for_the_event_type_between_start_and_end_with_the_bearer_token()
    {
        await Load();

        var request = Assert.Single(_stub.AvailableTimesRequests());
        Assert.Equal($"Bearer {Token}", request.Authorization);
        var query = HttpUtility.ParseQueryString(request.Query);
        Assert.Equal(EventTypeUri, query["event_type"]);
        Assert.Equal("2026-12-20T12:00:00Z", query["start_time"]);
        Assert.Equal("2027-01-20T12:00:00Z", query["end_time"]);
    }

    [Fact]
    public async Task Uses_the_default_schedules_zone_even_when_the_schedule_cannot_be_shown()
    {
        _stub.ReturnSchedules(Schedule(true, "Asia/Tokyo", Wday("monday", ("09:00", "12:00"), ("13:00", "17:00"))));

        var times = await Load();

        Assert.Equal("Asia/Tokyo", times.TimeZone);
    }

    [Fact]
    public async Task Slots_that_are_not_available_are_left_out()
    {
        _stub.RespondToAvailableTimes(200, """
            {"collection":[
              {"status":"available","start_time":"2026-12-21T15:00:00.000000Z"},
              {"status":"unavailable","start_time":"2026-12-21T16:00:00.000000Z"}]}
            """);

        var times = await Load();

        Assert.Equal([DateTimeOffset.Parse("2026-12-21T15:00:00Z")], times.Starts);
    }

    [Fact]
    public async Task No_default_schedule_is_reported()
    {
        _stub.ReturnSchedules(Schedule(false, "UTC", OfficeWeek()));

        await Assert.ThrowsAsync<NoDefaultScheduleException>(Load);
    }

    [Theory]
    [InlineData(401)]
    [InlineData(403)]
    [InlineData(404)]
    [InlineData(500)]
    public async Task Calendly_errors_on_available_times_are_reported_as_unavailable(int status)
    {
        _stub.RespondToAvailableTimes(status, """{"title":"nope"}""");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }

    [Fact]
    public async Task A_calendly_error_on_the_event_type_is_reported_as_unavailable()
    {
        _stub.RespondToEventType(404, """{"title":"Resource Not Found"}""");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }

    [Fact]
    public async Task An_event_type_without_a_duration_is_reported_as_unavailable()
    {
        _stub.RespondToEventType(200, """{"resource":{}}""");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }

    [Fact]
    public async Task A_garbled_available_times_response_is_reported_as_unavailable()
    {
        _stub.RespondToAvailableTimes(200, "not json");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }

    [Fact]
    public async Task A_rate_limit_carries_the_retry_after_value()
    {
        _stub.RespondToAvailableTimes(429, """{"title":"Too many"}""", new Dictionary<string, string> { ["Retry-After"] = "42" });

        var ex = await Assert.ThrowsAsync<CalendlyRateLimitedException>(Load);

        Assert.Equal("42", ex.RetryAfter);
    }

    [Fact]
    public async Task An_unreachable_calendly_is_reported_as_unavailable()
    {
        _stub.Dispose();

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }
}
