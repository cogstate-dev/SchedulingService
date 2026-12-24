namespace SchedulingService.Infrastructure.Configuration;

/// <summary>
/// The one Clinician this deployment acts for, bound from the <c>ConfiguredClinician</c> section.
/// A stand-in for real identity: every caller acts for this Clinician.
/// </summary>
public sealed class ConfiguredClinicianOptions
{
    public const string SectionName = "ConfiguredClinician";

    /// <summary>The Clinician's Calendly user URI, for example <c>https://api.calendly.com/users/AAAA</c>.</summary>
    public string CalendlyUserUri { get; set; } = "";

    /// <summary>
    /// The Calendly event type whose available times are the Available Meeting Times, for example
    /// <c>https://api.calendly.com/event_types/BBBB</c>. Optional: without it only meeting times are unavailable.
    /// </summary>
    public string EventTypeUri { get; set; } = "";
}
