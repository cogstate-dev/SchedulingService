namespace SchedulingService.Domain.Entities;

/// <summary>Hours for one calendar date that override the Weekly Hours for that date.</summary>
public sealed record DateSpecificHoursEntry(DateOnly Date, HoursRange Hours);
