using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Models;
using SchedulingService.Domain.Entities;

namespace TestSupport;

/// <summary>An <see cref="ICalendlyClient"/> that answers with what the test gave it, or throws what the test gave it.</summary>
public sealed class FakeCalendlyClient : ICalendlyClient
{
    public Availability? Availability { get; set; }

    public Exception? Failure { get; set; }

    public List<Clinician> Requested { get; } = [];

    public Task<Availability> GetDefaultAvailabilityAsync(Clinician clinician, CancellationToken cancellationToken)
    {
        Requested.Add(clinician);
        if (Failure is not null)
        {
            throw Failure;
        }

        return Task.FromResult(Availability ?? throw new InvalidOperationException("No availability arranged."));
    }
}

public sealed class FakeCurrentClinician(string calendlyUserUri = "https://api.calendly.com/users/FAKE") : ICurrentClinician
{
    public Clinician Resolve() => new(calendlyUserUri);
}
