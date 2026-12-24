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

    /// <summary>
    /// Finds the Clinician's default Calendly Schedule for writing. The schedule is re-read and must be
    /// one the application can represent, so a schedule it cannot show is never overwritten.
    /// </summary>
    /// <exception cref="Exceptions.NoDefaultScheduleException">The Clinician has no default schedule.</exception>
    /// <exception cref="Exceptions.UnsupportedScheduleException">The schedule holds hours the application cannot represent.</exception>
    /// <exception cref="Exceptions.CalendlyUnavailableException">Calendly could not be reached or refused the request.</exception>
    /// <exception cref="Exceptions.CalendlyRateLimitedException">Calendly rate-limited the request.</exception>
    Task<ScheduleReference> FindDefaultScheduleForWriteAsync(Clinician clinician, CancellationToken cancellationToken);

    /// <summary>
    /// Replaces every rule of the schedule with the availability's Weekly Hours and Date-Specific Hours,
    /// keeping the availability's time zone (which the caller takes from the schedule itself).
    /// </summary>
    /// <exception cref="Exceptions.CalendlyRejectedException">Calendly rejected the rules as invalid.</exception>
    /// <exception cref="Exceptions.CalendlyUnavailableException">Calendly could not be reached or refused the request.</exception>
    /// <exception cref="Exceptions.CalendlyRateLimitedException">Calendly rate-limited the request.</exception>
    Task ReplaceScheduleAsync(ScheduleReference schedule, Availability availability, CancellationToken cancellationToken);

    /// <summary>
    /// Reads the available times of an event type between <paramref name="start"/> and <paramref name="end"/>
    /// (at most 31 days apart, start not in the past), with the time zone of the Clinician's default Calendly
    /// Schedule and the event duration. The schedule need not be one the application can represent.
    /// </summary>
    /// <exception cref="Exceptions.NoDefaultScheduleException">The Clinician has no default schedule.</exception>
    /// <exception cref="Exceptions.CalendlyUnavailableException">Calendly could not be reached or refused the request.</exception>
    /// <exception cref="Exceptions.CalendlyRateLimitedException">Calendly rate-limited the request.</exception>
    Task<CalendlyAvailableTimes> GetAvailableTimesAsync(
        Clinician clinician, string eventTypeUri, DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken);
}
