using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Domain.Enums;
using SchedulingService.Infrastructure;
using TestSupport;
using static TestSupport.ScheduleJson;

namespace Infrastructure.IntegrationTests;

/// <summary>The real Calendly client over HTTP against the stub Calendly server.</summary>
public sealed class CalendlyClientTests : IDisposable
{
    private const string UserUri = "https://api.calendly.com/users/AAAA";
    private const string Token = "test-token-123";

    private readonly CalendlyStub _stub = CalendlyStub.Start();
    private readonly ServiceProvider _provider;

    public CalendlyClientTests()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Calendly:BaseUrl"] = _stub.BaseUrl,
            ["Calendly:AccessToken"] = Token,
            ["ConfiguredClinician:CalendlyUserUri"] = UserUri,
        }).Build();
        _provider = new ServiceCollection().AddInfrastructure(configuration).BuildServiceProvider();
    }

    private Task<SchedulingService.Domain.Entities.Availability> Load() =>
        _provider.GetRequiredService<ICalendlyClient>()
            .GetDefaultAvailabilityAsync(new Clinician(UserUri), CancellationToken.None);

    public void Dispose()
    {
        _provider.Dispose();
        _stub.Dispose();
    }

    [Fact]
    public async Task Loads_the_default_schedule_as_availability()
    {
        _stub.ReturnSchedules(
            Schedule(false, "UTC", Wday("monday", ("01:00", "02:00"))),
            Schedule(true, "America/New_York", [.. OfficeWeek(), Date("2026-12-24", ("10:00", "12:00"))]));

        var availability = await Load();

        Assert.Equal("America/New_York", availability.TimeZone);
        Assert.Equal(5, availability.WeeklyHours.Count(d => d.Enabled));
        Assert.Equal(Weekday.Monday, availability.WeeklyHours[0].Day);
        Assert.Equal(new DateOnly(2026, 12, 24), Assert.Single(availability.DateSpecificHours).Date);
    }

    [Fact]
    public async Task Asks_for_the_clinicians_schedules_with_the_bearer_token()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", OfficeWeek()));

        await Load();

        var request = Assert.Single(_stub.ScheduleRequests());
        Assert.Equal($"Bearer {Token}", request.Authorization);
        Assert.Contains("user=" + Uri.EscapeDataString(UserUri), request.Query);
    }

    [Fact]
    public async Task No_default_schedule_is_reported()
    {
        _stub.ReturnSchedules(Schedule(false, "UTC", OfficeWeek()));

        await Assert.ThrowsAsync<NoDefaultScheduleException>(Load);
    }

    [Fact]
    public async Task An_unrepresentable_schedule_is_reported_as_unsupported()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", Wday("monday", ("09:00", "13:00"), ("12:00", "17:00"))));

        await Assert.ThrowsAsync<UnsupportedScheduleException>(Load);
    }

    [Fact]
    public async Task A_weekday_with_several_intervals_is_loaded_as_several_ranges()
    {
        _stub.ReturnSchedules(Schedule(true, "UTC", Wday("monday", ("13:00", "17:00"), ("09:00", "12:00"))));

        var availability = await Load();

        Assert.Equal(
            [new TimeOnly(9, 0), new TimeOnly(13, 0)],
            availability.WeeklyHours[0].Ranges.Select(r => r.Start));
    }

    [Theory]
    [InlineData(401)]
    [InlineData(403)]
    [InlineData(404)]
    [InlineData(500)]
    [InlineData(503)]
    public async Task Calendly_errors_are_reported_as_unavailable(int status)
    {
        _stub.Respond(status, """{"title":"nope"}""");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }

    [Fact]
    public async Task A_garbled_response_is_reported_as_unavailable()
    {
        _stub.Respond(200, "not json");

        await Assert.ThrowsAsync<CalendlyUnavailableException>(Load);
    }

    [Fact]
    public async Task A_rate_limit_carries_the_retry_after_value()
    {
        _stub.Respond(429, """{"title":"Too many"}""", new Dictionary<string, string> { ["Retry-After"] = "42" });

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
