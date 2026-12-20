using SchedulingService.Domain.Enums;

namespace SchedulingService.Domain.Entities;

/// <summary>A Weekly Hours day: unavailable when <see cref="Hours"/> is null, otherwise available for that range.</summary>
public sealed record WeeklyHoursDay(Weekday Day, HoursRange? Hours)
{
    public bool Enabled => Hours is not null;
}
