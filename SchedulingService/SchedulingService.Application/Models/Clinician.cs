namespace SchedulingService.Application.Models;

/// <summary>The Clinician a request acts for, identified by their user in Calendly.</summary>
public sealed record Clinician(string CalendlyUserUri);
