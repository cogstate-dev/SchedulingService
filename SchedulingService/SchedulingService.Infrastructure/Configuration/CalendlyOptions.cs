namespace SchedulingService.Infrastructure.Configuration;

/// <summary>
/// Calendly API access, bound from the <c>Calendly</c> configuration section. The access token is a
/// secret: set it with user-secrets locally or the environment when deployed, never in a committed file.
/// </summary>
public sealed class CalendlyOptions
{
    public const string SectionName = "Calendly";

    public string BaseUrl { get; set; } = "https://api.calendly.com";

    public string AccessToken { get; set; } = "";
}
