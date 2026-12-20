namespace SchedulingService.Application.Models;

/// <summary>
/// The Clinician a request acts for, identified by their user in Calendly. <paramref name="EventTypeUri"/> is the
/// Calendly event type whose available times are the Clinician's Available Meeting Times; null when none is configured.
/// </summary>
public sealed record Clinician(string CalendlyUserUri, string? EventTypeUri = null);
