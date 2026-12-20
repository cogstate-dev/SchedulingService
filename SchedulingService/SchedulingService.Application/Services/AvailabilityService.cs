using SchedulingService.Application.Abstractions;
using SchedulingService.Domain.Entities;

namespace SchedulingService.Application.Services;

/// <summary>Availability use cases for the Clinician the current caller acts for.</summary>
public sealed class AvailabilityService(ICurrentClinician currentClinician, ICalendlyClient calendly)
{
    public Task<Availability> LoadAsync(CancellationToken cancellationToken) =>
        calendly.GetDefaultAvailabilityAsync(currentClinician.Resolve(), cancellationToken);
}
