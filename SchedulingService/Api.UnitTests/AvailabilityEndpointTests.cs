using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Exceptions;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using TestSupport;

namespace Api.UnitTests;

public sealed class AvailabilityEndpointTests : IDisposable
{
    private readonly FakeCalendlyClient _calendly = new();
    private readonly WebApplicationFactory<Program> _factory;

    public AvailabilityEndpointTests()
    {
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(host => host.ConfigureServices(services =>
        {
            services.RemoveAll<ICalendlyClient>();
            services.AddSingleton<ICalendlyClient>(_calendly);
            services.RemoveAll<ICurrentClinician>();
            services.AddSingleton<ICurrentClinician>(new FakeCurrentClinician());
        }));
    }

    public void Dispose() => _factory.Dispose();

    private static Availability Sample() => new(
        "America/New_York",
        Enum.GetValues<Weekday>().Select(d => new WeeklyHoursDay(
            d,
            d <= Weekday.Friday ? new HoursRange(new TimeOnly(9, 0), new TimeOnly(17, 30)) : null)),
        [new DateSpecificHoursEntry(new DateOnly(2026, 12, 24), new HoursRange(new TimeOnly(10, 0), new TimeOnly(12, 0)))]);

    [Fact]
    public async Task Returns_the_availability_as_camel_case_json()
    {
        _calendly.Availability = Sample();

        var response = await _factory.CreateClient().GetAsync("/api/availability");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        Assert.Equal("America/New_York", root.GetProperty("timeZone").GetString());
        var week = root.GetProperty("weeklyHours");
        Assert.Equal(7, week.GetArrayLength());
        Assert.Equal("monday", week[0].GetProperty("day").GetString());
        Assert.True(week[0].GetProperty("enabled").GetBoolean());
        Assert.Equal("09:00", week[0].GetProperty("start").GetString());
        Assert.Equal("17:30", week[0].GetProperty("end").GetString());
        Assert.Equal("sunday", week[6].GetProperty("day").GetString());
        Assert.False(week[6].GetProperty("enabled").GetBoolean());
        var date = Assert.Single(root.GetProperty("dateSpecificHours").EnumerateArray());
        Assert.Equal("2026-12-24", date.GetProperty("date").GetString());
        Assert.Equal("10:00", date.GetProperty("start").GetString());
        Assert.Equal("12:00", date.GetProperty("end").GetString());
    }

    [Fact]
    public async Task Unsupported_schedules_answer_409_with_the_stable_problem_type()
    {
        _calendly.Failure = new UnsupportedScheduleException("Monday has more than one interval.");

        var response = await _factory.CreateClient().GetAsync("/api/availability");

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal("urn:ctop:scheduling:unsupported-schedule", json.RootElement.GetProperty("type").GetString());
        Assert.Equal(409, json.RootElement.GetProperty("status").GetInt32());
        Assert.Contains("Manage it in Calendly", json.RootElement.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task No_default_schedule_answers_404_problem()
    {
        _calendly.Failure = new NoDefaultScheduleException();

        var response = await _factory.CreateClient().GetAsync("/api/availability");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Calendly_failure_answers_502_problem()
    {
        _calendly.Failure = new CalendlyUnavailableException("Calendly answered 401.");

        var response = await _factory.CreateClient().GetAsync("/api/availability");

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Calendly_rate_limit_answers_429_and_passes_retry_after_through()
    {
        _calendly.Failure = new CalendlyRateLimitedException("17");

        var response = await _factory.CreateClient().GetAsync("/api/availability");

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal("17", Assert.Single(response.Headers.GetValues("Retry-After")));
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Unexpected_failures_answer_500_problem_without_leaking_the_message()
    {
        _calendly.Failure = new InvalidOperationException("secret-token-value");

        var response = await _factory.CreateClient().GetAsync("/api/availability");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.DoesNotContain("secret-token-value", await response.Content.ReadAsStringAsync());
    }
}
