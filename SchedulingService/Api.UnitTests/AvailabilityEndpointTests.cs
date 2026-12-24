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

    private static HoursRange Range(string from, string to) => new(TimeOnly.Parse(from), TimeOnly.Parse(to));

    private static Availability Sample() => new(
        "America/New_York",
        Enum.GetValues<Weekday>().Select(d => d switch
        {
            Weekday.Monday => new WeeklyHoursDay(d, [Range("09:00", "12:00"), Range("13:00", "17:30")]),
            <= Weekday.Friday => WeeklyHoursDay.Single(d, Range("09:00", "17:30")),
            _ => WeeklyHoursDay.Off(d),
        }),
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
        var monday = week[0].GetProperty("ranges");
        Assert.Equal(2, monday.GetArrayLength());
        Assert.Equal(("09:00", "12:00"), (monday[0].GetProperty("start").GetString(), monday[0].GetProperty("end").GetString()));
        Assert.Equal(("13:00", "17:30"), (monday[1].GetProperty("start").GetString(), monday[1].GetProperty("end").GetString()));
        Assert.False(week[0].TryGetProperty("start", out _));
        var tuesday = Assert.Single(week[1].GetProperty("ranges").EnumerateArray());
        Assert.Equal("09:00", tuesday.GetProperty("start").GetString());
        Assert.Equal("sunday", week[6].GetProperty("day").GetString());
        Assert.False(week[6].GetProperty("enabled").GetBoolean());
        Assert.Equal(0, week[6].GetProperty("ranges").GetArrayLength());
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

public sealed class MeetingTimesEndpointTests : IDisposable
{
    private readonly FakeCalendlyClient _calendly = new();
    private readonly WebApplicationFactory<Program> _factory;

    public MeetingTimesEndpointTests() : this(new FakeCurrentClinician())
    {
    }

    private MeetingTimesEndpointTests(ICurrentClinician clinician)
    {
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(host => host.ConfigureServices(services =>
        {
            services.RemoveAll<ICalendlyClient>();
            services.AddSingleton<ICalendlyClient>(_calendly);
            services.RemoveAll<ICurrentClinician>();
            services.AddSingleton(clinician);
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(new FakeClock(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero)));
        }));
    }

    public void Dispose() => _factory.Dispose();

    private static string[] Starts(JsonElement array) => array.EnumerateArray().Select(e => e.GetProperty("start").GetString()!).ToArray();

    [Fact]
    public async Task Returns_the_slots_as_camel_case_json_in_the_schedules_time_zone_sorted()
    {
        _calendly.AvailableTimes = new("America/New_York", 30,
        [
            DateTimeOffset.Parse("2026-12-22T15:00:00Z"),
            DateTimeOffset.Parse("2026-12-21T14:00:00Z"),
        ]);

        var response = await _factory.CreateClient().GetAsync("/api/availability/meeting-times");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var slots = json.RootElement;
        Assert.Equal(2, slots.GetArrayLength());
        Assert.Equal("2026-12-21", slots[0].GetProperty("date").GetString());
        Assert.Equal("09:00", slots[0].GetProperty("start").GetString());
        Assert.Equal("09:30", slots[0].GetProperty("end").GetString());
        Assert.Equal("2026-12-22", slots[1].GetProperty("date").GetString());
        Assert.Equal(["09:00", "10:00"], Starts(slots));
    }

    [Fact]
    public async Task No_slots_answers_an_empty_array()
    {
        var response = await _factory.CreateClient().GetAsync("/api/availability/meeting-times");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("[]", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Asks_calendly_from_now_to_31_days_ahead_for_the_configured_event_type()
    {
        await _factory.CreateClient().GetAsync("/api/availability/meeting-times");

        var (eventType, start, end) = Assert.Single(_calendly.AvailableTimesRequested);
        Assert.Equal("https://api.calendly.com/event_types/FAKE", eventType);
        Assert.Equal(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero), start);
        Assert.Equal(start.AddDays(31), end);
    }

    [Fact]
    public async Task A_missing_event_type_answers_500_problem_that_says_what_to_configure()
    {
        using var factory = new MeetingTimesEndpointTests(new FakeCurrentClinician(eventTypeUri: null));

        var response = await factory._factory.CreateClient().GetAsync("/api/availability/meeting-times");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Contains("ConfiguredClinician:EventTypeUri", json.RootElement.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task Calendly_failure_answers_502_problem()
    {
        _calendly.Failure = new CalendlyUnavailableException("Calendly answered 401.");

        var response = await _factory.CreateClient().GetAsync("/api/availability/meeting-times");

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Calendly_rate_limit_answers_429_and_passes_retry_after_through()
    {
        _calendly.Failure = new CalendlyRateLimitedException("17");

        var response = await _factory.CreateClient().GetAsync("/api/availability/meeting-times");

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal("17", Assert.Single(response.Headers.GetValues("Retry-After")));
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task No_default_schedule_answers_404_problem()
    {
        _calendly.Failure = new NoDefaultScheduleException();

        var response = await _factory.CreateClient().GetAsync("/api/availability/meeting-times");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}

public sealed class SaveAvailabilityEndpointTests : IDisposable
{
    private readonly FakeCalendlyClient _calendly = new();
    private readonly WebApplicationFactory<Program> _factory;

    public SaveAvailabilityEndpointTests()
    {
        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(host => host.ConfigureServices(services =>
        {
            services.RemoveAll<ICalendlyClient>();
            services.AddSingleton<ICalendlyClient>(_calendly);
            services.RemoveAll<ICurrentClinician>();
            services.AddSingleton<ICurrentClinician>(new FakeCurrentClinician());
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(new FakeClock(new DateTimeOffset(2026, 12, 20, 12, 0, 0, TimeSpan.Zero)));
        }));
    }

    public void Dispose() => _factory.Dispose();

    private static readonly string[] Days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

    private static object Week(Func<string, object>? day = null) =>
        Days.Select(d => day?.Invoke(d) ?? new { day = d, enabled = d != "saturday" && d != "sunday", ranges = Ranges(("09:00", "17:00")) }).ToArray();

    private static object[] Ranges(params (string Start, string End)[] ranges) =>
        ranges.Select(r => (object)new { start = r.Start, end = r.End }).ToArray();

    private static object Day(string day, params (string Start, string End)[] ranges) =>
        new { day, enabled = ranges.Length > 0, ranges = Ranges(ranges) };

    private static StringContent Json(object body) =>
        new(JsonSerializer.Serialize(body), System.Text.Encoding.UTF8, "application/json");

    private Task<HttpResponseMessage> Put(object body) => _factory.CreateClient().PutAsync("/api/availability", Json(body));

    private static async Task<JsonElement> Problem(HttpResponseMessage response)
    {
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.Clone();
    }

    [Fact]
    public async Task A_valid_save_answers_204_and_writes_the_hours_in_the_schedules_time_zone()
    {
        var response = await Put(new
        {
            timeZone = "Asia/Tokyo",
            weeklyHours = Week(),
            dateSpecificHours = new[] { new { date = "2026-12-24", start = "10:00", end = "12:00" } },
        });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var (_, written) = Assert.Single(_calendly.Written);
        Assert.Equal("UTC", written.TimeZone);
        Assert.Equal(5, written.WeeklyHours.Count(d => d.Enabled));
        Assert.Equal(new DateOnly(2026, 12, 24), Assert.Single(written.DateSpecificHours).Date);
    }

    [Fact]
    public async Task Several_ranges_on_a_day_are_written_sorted_and_touching_ranges_are_allowed()
    {
        var response = await Put(new
        {
            weeklyHours = Week(d => d == "monday"
                ? Day(d, ("13:00", "17:00"), ("12:00", "13:00"), ("09:00", "12:00"))
                : new { day = d, enabled = false, ranges = Array.Empty<object>() }),
            dateSpecificHours = Array.Empty<object>(),
        });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var monday = Assert.Single(_calendly.Written).Availability.WeeklyHours[0];
        Assert.Equal(
            [("09:00", "12:00"), ("12:00", "13:00"), ("13:00", "17:00")],
            monday.Ranges.Select(r => (r.Start.ToString("HH:mm"), r.End.ToString("HH:mm"))));
    }

    [Fact]
    public async Task The_error_for_an_overlap_names_the_range_it_overlaps()
    {
        var response = await Put(new
        {
            weeklyHours = Week(d => Day(d, ("09:00", "12:00"), ("11:00", "13:00"))),
            dateSpecificHours = Array.Empty<object>(),
        });

        var problem = await Problem(response);
        var message = problem.GetProperty("errors").GetProperty("weeklyHours[0].ranges[1].start")[0].GetString();
        Assert.Contains("range 1", message);
        Assert.Contains("09:00-12:00", message);
    }

    [Fact]
    public async Task A_disabled_day_needs_no_valid_times()
    {
        var response = await Put(new
        {
            weeklyHours = Week(d => new { day = d, enabled = false, ranges = Array.Empty<object>() }),
            dateSpecificHours = Array.Empty<object>(),
        });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.DoesNotContain(Assert.Single(_calendly.Written).Availability.WeeklyHours, d => d.Enabled);
    }

    [Fact]
    public async Task An_unsupported_schedule_answers_409_with_the_stable_type_and_writes_nothing()
    {
        _calendly.Failure = new UnsupportedScheduleException("Monday has more than one interval.");

        var response = await Put(new { weeklyHours = Week(), dateSpecificHours = Array.Empty<object>() });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal("urn:ctop:scheduling:unsupported-schedule", (await Problem(response)).GetProperty("type").GetString());
        Assert.Empty(_calendly.Written);
    }

    public static TheoryData<string, object, string> InvalidPayloads() => new()
    {
        { "six days", new { weeklyHours = Week().As<object[]>().Take(6).ToArray(), dateSpecificHours = Array.Empty<object>() }, "weeklyHours" },
        { "a repeated day", new { weeklyHours = Week(d => Day("monday", ("09:00", "17:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[1].day" },
        { "an unknown day", new { weeklyHours = Week(d => Day(d == "friday" ? "funday" : d, ("09:00", "17:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[4].day" },
        { "start not before end", new { weeklyHours = Week(d => Day(d, ("17:00", "09:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[0].end" },
        { "an unreadable time", new { weeklyHours = Week(d => Day(d, ("9am", "17:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[0].start" },
        { "a bad time in the second range", new { weeklyHours = Week(d => Day(d, ("09:00", "12:00"), ("13:00", "5pm"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[1].end" },
        { "second range ends before it starts", new { weeklyHours = Week(d => Day(d, ("09:00", "12:00"), ("15:00", "13:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[1].end" },
        { "an enabled day with no ranges", new { weeklyHours = Week(d => new { day = d, enabled = true, ranges = Array.Empty<object>() }), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges" },
        { "an enabled day without a ranges list", new { weeklyHours = Week(d => new { day = d, enabled = true }), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges" },
        { "a null range", new { weeklyHours = Week(d => new { day = d, enabled = true, ranges = new object?[] { null } }), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[0]" },
        { "overlapping ranges", new { weeklyHours = Week(d => Day(d, ("09:00", "12:00"), ("11:00", "13:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[1].start" },
        { "a range inside another, listed first", new { weeklyHours = Week(d => Day(d, ("10:00", "11:00"), ("09:00", "17:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[0].start" },
        { "identical ranges", new { weeklyHours = Week(d => Day(d, ("09:00", "12:00"), ("09:00", "12:00"))), dateSpecificHours = Array.Empty<object>() }, "weeklyHours[0].ranges[1].start" },
        { "a repeated date", new { weeklyHours = Week(), dateSpecificHours = new[] { new { date = "2026-12-24", start = "10:00", end = "11:00" }, new { date = "2026-12-24", start = "12:00", end = "13:00" } } }, "dateSpecificHours[1].date" },
        { "a date that is not a date", new { weeklyHours = Week(), dateSpecificHours = new[] { new { date = "2026-02-30", start = "10:00", end = "11:00" } } }, "dateSpecificHours[0].date" },
        { "date hours not in order", new { weeklyHours = Week(), dateSpecificHours = new[] { new { date = "2026-12-24", start = "12:00", end = "11:00" } } }, "dateSpecificHours[0].end" },
        { "no body fields", new { }, "weeklyHours" },
    };

    [Theory]
    [MemberData(nameof(InvalidPayloads))]
    public async Task Invalid_payloads_answer_422_with_field_errors_and_write_nothing(string _, object body, string field)
    {
        var response = await Put(body);

        Assert.Equal((HttpStatusCode)422, response.StatusCode);
        var problem = await Problem(response);
        Assert.Equal(422, problem.GetProperty("status").GetInt32());
        Assert.True(problem.GetProperty("errors").TryGetProperty(field, out var messages), $"no error for {field}");
        Assert.NotEmpty(messages.EnumerateArray());
        Assert.Empty(_calendly.Written);
        Assert.Empty(_calendly.Requested);
    }

    [Fact]
    public async Task A_body_that_is_not_json_answers_400_problem()
    {
        var response = await _factory.CreateClient().PutAsync(
            "/api/availability", new StringContent("{not json", System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(400, (await Problem(response)).GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task An_empty_body_answers_422_with_field_errors()
    {
        var response = await _factory.CreateClient().PutAsync("/api/availability", new StringContent("", System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal((HttpStatusCode)422, response.StatusCode);
    }

    [Fact]
    public async Task Calendly_rejection_answers_422_with_its_message_in_detail()
    {
        _calendly.WriteFailure = new CalendlyRejectedException("The date rule is invalid.");

        var response = await Put(new { weeklyHours = Week(), dateSpecificHours = Array.Empty<object>() });

        Assert.Equal((HttpStatusCode)422, response.StatusCode);
        Assert.Equal("The date rule is invalid.", (await Problem(response)).GetProperty("detail").GetString());
    }

    [Fact]
    public async Task Calendly_failure_answers_502_problem()
    {
        _calendly.WriteFailure = new CalendlyUnavailableException("Calendly answered 403.");

        var response = await Put(new { weeklyHours = Week(), dateSpecificHours = Array.Empty<object>() });

        Assert.Equal(HttpStatusCode.BadGateway, response.StatusCode);
        await Problem(response);
    }

    [Fact]
    public async Task Calendly_rate_limit_answers_429_with_retry_after()
    {
        _calendly.WriteFailure = new CalendlyRateLimitedException("12");

        var response = await Put(new { weeklyHours = Week(), dateSpecificHours = Array.Empty<object>() });

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal("12", Assert.Single(response.Headers.GetValues("Retry-After")));
        await Problem(response);
    }
}

file static class ObjectExtensions
{
    public static T As<T>(this object value) => (T)value;
}
