using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Models;
using SchedulingService.Domain.Entities;

namespace SchedulingService.Application.Services;

/// <summary>Availability use cases for the Clinician the current caller acts for.</summary>
public sealed class AvailabilityService(ICurrentClinician currentClinician, ICalendlyClient calendly, TimeProvider clock)
{
    /// <summary>Calendly's documented maximum span of one available-times request.</summary>
    private const int MaxDaysAhead = 31;

    public Task<Availability> LoadAsync(CancellationToken cancellationToken) =>
        calendly.GetDefaultAvailabilityAsync(currentClinician.Resolve(), cancellationToken);

    /// <summary>
    /// The Clinician's bookable slots from now through 31 days ahead, in one Calendly request, in the
    /// time zone of their default Calendly Schedule.
    /// </summary>
    public async Task<IReadOnlyList<MeetingTime>> GetMeetingTimesAsync(CancellationToken cancellationToken)
    {
        var clinician = currentClinician.Resolve();
        if (string.IsNullOrWhiteSpace(clinician.EventTypeUri))
        {
            throw new EventTypeNotConfiguredException();
        }

        // Calendly rejects a start in the past, so start at the current second and end at the 31-day maximum.
        var now = clock.GetUtcNow();
        var start = new DateTimeOffset(now.Ticks - now.Ticks % TimeSpan.TicksPerSecond, TimeSpan.Zero);
        var times = await calendly.GetAvailableTimesAsync(clinician, clinician.EventTypeUri, start, start.AddDays(MaxDaysAhead), cancellationToken);
        return MeetingTimeConverter.Convert(times);
    }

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
