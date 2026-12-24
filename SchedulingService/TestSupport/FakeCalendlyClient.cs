using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Models;
using SchedulingService.Domain.Entities;

namespace TestSupport;

/// <summary>An <see cref="ICalendlyClient"/> that answers with what the test gave it, or throws what the test gave it.</summary>
public sealed class FakeCalendlyClient : ICalendlyClient
{
    public Availability? Availability { get; set; }

    /// <summary>Thrown by every operation, reads and writes alike, when set.</summary>
    public Exception? Failure { get; set; }

    /// <summary>Thrown only by <see cref="ReplaceScheduleAsync"/>, when set.</summary>
    public Exception? WriteFailure { get; set; }

    /// <summary>What <see cref="FindDefaultScheduleForWriteAsync"/> answers.</summary>
    public ScheduleReference Schedule { get; set; } = new("https://api.calendly.com/user_availability_schedules/FAKE", "UTC");

    public List<Clinician> Requested { get; } = [];

    /// <summary>The schedule and availability of each write received.</summary>
    public List<(ScheduleReference Schedule, Availability Availability)> Written { get; } = [];

    /// <summary>What <see cref="GetAvailableTimesAsync"/> answers.</summary>
    public CalendlyAvailableTimes AvailableTimes { get; set; } = new("UTC", 30, []);

    /// <summary>The event type, start and end of each available-times read received.</summary>
    public List<(string EventTypeUri, DateTimeOffset Start, DateTimeOffset End)> AvailableTimesRequested { get; } = [];

    public Task<CalendlyAvailableTimes> GetAvailableTimesAsync(
        Clinician clinician, string eventTypeUri, DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken)
    {
        Requested.Add(clinician);
        AvailableTimesRequested.Add((eventTypeUri, start, end));
        if (Failure is not null)
        {
            throw Failure;
        }

        return Task.FromResult(AvailableTimes);
    }

    public Task<Availability> GetDefaultAvailabilityAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        Requested.Add(clinician);
        if (Failure is not null)
        {
            throw Failure;
        }

        return Task.FromResult(Availability ?? throw new InvalidOperationException("No availability arranged."));
    }

    public Task<ScheduleReference> FindDefaultScheduleForWriteAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        Requested.Add(clinician);
        if (Failure is not null)
        {
            throw Failure;
        }

        return Task.FromResult(Schedule);
    }

    public Task ReplaceScheduleAsync(ScheduleReference schedule, Availability availability, CancellationToken cancellationToken)
    {
        if (Failure is not null || WriteFailure is not null)
        {
            throw (WriteFailure ?? Failure)!;
        }

        Written.Add((schedule, availability));
        return Task.CompletedTask;
    }
}

public sealed class FakeCurrentClinician(
    string calendlyUserUri = "https://api.calendly.com/users/FAKE",
    string? eventTypeUri = "https://api.calendly.com/event_types/FAKE") : ICurrentClinician
{
    public Clinician Resolve() => new(calendlyUserUri, eventTypeUri);
}

/// <summary>A clock that shows the instant the test sets.</summary>
public sealed class FakeClock(DateTimeOffset now) : TimeProvider
{
    public DateTimeOffset Now { get; set; } = now;

    public override DateTimeOffset GetUtcNow() => Now.ToUniversalTime();
}
