using System.Text.Json;
using WireMock.RequestBuilders;
using WireMock.ResponseBuilders;
using WireMock.Server;
using WireMock.Settings;

namespace TestSupport;

/// <summary>
/// A stub of the Calendly HTTP API. Tests arrange responses with the helpers below; the end-to-end
/// tests arrange them through WireMock's admin interface (<c>/__admin</c>) instead.
/// </summary>
public sealed class CalendlyStub : IDisposable
{
    private readonly WireMockServer _server;

    private CalendlyStub(WireMockServer server) => _server = server;

    /// <summary>Base URL to give the service as <c>Calendly:BaseUrl</c>.</summary>
    public string BaseUrl => _server.Url!;

    public static CalendlyStub Start(int? port = null, bool adminInterface = false) =>
        new(WireMockServer.Start(new WireMockServerSettings
        {
            Port = port,
            StartAdminInterface = adminInterface,
        }));

    public void Reset() => _server.Reset();

    /// <summary>Answers the schedule list request for any user with the given schedules.</summary>
    public void ReturnSchedules(params object[] schedules) =>
        Respond(200, JsonSerializer.Serialize(new { collection = schedules, pagination = new { count = schedules.Length } }));

    public void Respond(int status, string? body = null, IDictionary<string, string>? headers = null)
    {
        var response = Response.Create().WithStatusCode(status);
        if (body is not null)
        {
            response = response.WithHeader("Content-Type", "application/json").WithBody(body);
        }

        foreach (var (name, value) in headers ?? new Dictionary<string, string>())
        {
            response = response.WithHeader(name, value);
        }

        _server.Given(Request.Create().WithPath("/user_availability_schedules").UsingGet()).RespondWith(response);
    }

    /// <summary>The query strings and Authorization headers of the schedule list requests received so far.</summary>
    public IReadOnlyList<(string Query, string? Authorization)> ScheduleRequests() =>
        _server.LogEntries
            .Where(e => e.RequestMessage?.Path == "/user_availability_schedules")
            .Select(e => (e.RequestMessage!.RawQuery ?? "", AuthorizationOf(e.RequestMessage)))
            .ToList();


    /// <summary>Answers schedule update (PATCH) requests for any schedule.</summary>
    public void RespondToUpdate(int status, string? body = null, IDictionary<string, string>? headers = null)
    {
        var response = Response.Create().WithStatusCode(status);
        if (body is not null)
        {
            response = response.WithHeader("Content-Type", "application/json").WithBody(body);
        }

        foreach (var (name, value) in headers ?? new Dictionary<string, string>())
        {
            response = response.WithHeader(name, value);
        }

        _server.Given(Request.Create().WithPath("/user_availability_schedules/*").UsingPatch()).RespondWith(response);
    }

    /// <summary>The path, JSON body and Authorization header of every schedule update (PATCH) received so far.</summary>
    public IReadOnlyList<(string Path, string Body, string? Authorization)> ScheduleUpdates() =>
        _server.LogEntries
            .Where(e => string.Equals(e.RequestMessage?.Method, "PATCH", StringComparison.OrdinalIgnoreCase))
            .Select(e => (e.RequestMessage!.Path, e.RequestMessage.Body ?? "", AuthorizationOf(e.RequestMessage)))
            .ToList();

    /// <summary>Answers the event type read (<c>GET /event_types/{uuid}</c>) for any event type.</summary>
    public void ReturnEventType(int durationMinutes) =>
        RespondToEventType(200, JsonSerializer.Serialize(new { resource = new { duration = durationMinutes } }));

    public void RespondToEventType(int status, string? body = null) =>
        Arrange("/event_types/*", status, body, null);

    /// <summary>Answers the available-times request with a slot for each UTC start, such as <c>2026-12-21T14:00:00Z</c>.</summary>
    public void ReturnAvailableTimes(params string[] starts) =>
        RespondToAvailableTimes(200, JsonSerializer.Serialize(new
        {
            collection = starts.Select(s => new { status = "available", invitees_remaining = 1, start_time = s }).ToArray(),
        }));

    public void RespondToAvailableTimes(int status, string? body = null, IDictionary<string, string>? headers = null) =>
        Arrange("/event_type_available_times", status, body, headers);

    /// <summary>The query strings and Authorization headers of the available-times requests received so far.</summary>
    public IReadOnlyList<(string Query, string? Authorization)> AvailableTimesRequests() =>
        _server.LogEntries
            .Where(e => e.RequestMessage?.Path == "/event_type_available_times")
            .Select(e => (e.RequestMessage!.RawQuery ?? "", AuthorizationOf(e.RequestMessage)))
            .ToList();

    private void Arrange(string path, int status, string? body, IDictionary<string, string>? headers)
    {
        var response = Response.Create().WithStatusCode(status);
        if (body is not null)
        {
            response = response.WithHeader("Content-Type", "application/json").WithBody(body);
        }

        foreach (var (name, value) in headers ?? new Dictionary<string, string>())
        {
            response = response.WithHeader(name, value);
        }

        _server.Given(Request.Create().WithPath(path).UsingGet()).RespondWith(response);
    }

    private static string? AuthorizationOf(WireMock.IRequestMessage request) =>
        request.Headers is not null && request.Headers.TryGetValue("Authorization", out var values)
            ? values.FirstOrDefault()
            : null;

    public void Dispose() => _server.Dispose();
}
