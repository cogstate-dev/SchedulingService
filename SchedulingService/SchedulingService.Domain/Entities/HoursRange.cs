using SchedulingService.Domain.Exceptions;

namespace SchedulingService.Domain.Entities;

/// <summary>One interval of availability within a day; the start is always before the end.</summary>
public sealed record HoursRange
{
    public HoursRange(TimeOnly start, TimeOnly end)
    {
        if (start >= end)
        {
            throw new InvalidAvailabilityException($"Start time {start:HH\\:mm} must be before end time {end:HH\\:mm}.");
        }

        Start = start;
        End = end;
    }

    public TimeOnly Start { get; }

    public TimeOnly End { get; }
}
