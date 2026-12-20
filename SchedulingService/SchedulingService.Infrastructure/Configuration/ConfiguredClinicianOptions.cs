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
}
