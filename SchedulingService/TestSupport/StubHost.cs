namespace TestSupport;

/// <summary>
/// Runs the stub Calendly server until stopped. Argument: [port], default 9091. The admin interface is
/// on, so end-to-end tests arrange responses with WireMock's /__admin/mappings API.
/// </summary>
internal static class StubHost
{
    private static async Task Main(string[] args)
    {
        var port = args.Length > 0 ? int.Parse(args[0]) : 9091;
        using var stub = CalendlyStub.Start(port, adminInterface: true);
        Console.WriteLine($"Calendly stub listening on {stub.BaseUrl}");
        await Task.Delay(Timeout.Infinite);
    }
}
