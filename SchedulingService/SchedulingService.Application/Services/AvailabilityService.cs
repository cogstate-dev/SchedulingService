using SchedulingService.Application.Abstractions;
using SchedulingService.Domain.Entities;

namespace SchedulingService.Application.Services;

/// <summary>Availability use cases for the Clinician the current caller acts for.</summary>
public sealed class AvailabilityService(ICurrentClinician currentClinician, ICalendlyClient calendly, TimeProvider clock)
{
    public Task<Availability> LoadAsync(CancellationToken cancellationToken) =>
        calendly.GetDefaultAvailabilityAsync(currentClinician.Resolve(), cancellationToken);

    /// <summary>
    /// Replaces the Clinician's default Calendly Schedule with the requested hours. The schedule's own time
    /// zone is kept (the requested one is ignored), Date-Specific Hours before today in that zone are dropped,
    /// and a schedule the application cannot represent is refused before anything is written.
    /// </summary>
    public async Task SaveAsync(Availability requested, CancellationToken cancellationToken)
    {
        var schedule = await calendly.FindDefaultScheduleForWriteAsync(currentClinician.Resolve(), cancellationToken);
        var inScheduleZone = new Availability(schedule.TimeZone, requested.WeeklyHours, requested.DateSpecificHours);
        var toWrite = PastDateFilter.DropPastDates(inScheduleZone, PastDateFilter.TodayIn(schedule.TimeZone, clock));
        await calendly.ReplaceScheduleAsync(schedule, toWrite, cancellationToken);
    }
}
