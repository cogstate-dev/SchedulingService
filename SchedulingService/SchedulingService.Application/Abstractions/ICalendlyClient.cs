using SchedulingService.Application.Models;
using SchedulingService.Domain.Entities;

namespace SchedulingService.Application.Abstractions;

/// <summary>
/// The only way the service reaches Calendly. Implementations speak Calendly's API and report
/// failures as the exceptions in <c>SchedulingService.Application.Exceptions</c>.
/// </summary>
public interface ICalendlyClient
{
    /// <summary>
    /// Reads the Clinician's default Calendly Schedule as availability.
    /// </summary>
    /// <exception cref="Exceptions.NoDefaultScheduleException">The Clinician has no default schedule.</exception>
    /// <exception cref="Exceptions.UnsupportedScheduleException">The schedule holds hours the application cannot represent.</exception>
    /// <exception cref="Exceptions.CalendlyUnavailableException">Calendly could not be reached or refused the request.</exception>
    /// <exception cref="Exceptions.CalendlyRateLimitedException">Calendly rate-limited the request.</exception>
    Task<Availability> GetDefaultAvailabilityAsync(Clinician clinician, CancellationToken cancellationToken);
}
