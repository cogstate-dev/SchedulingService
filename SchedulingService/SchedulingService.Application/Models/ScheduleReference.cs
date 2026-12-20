namespace SchedulingService.Application.Models;

/// <summary>A Clinician's default Calendly Schedule that is safe to overwrite, with its current time zone.</summary>
public sealed record ScheduleReference(string Uri, string TimeZone);
