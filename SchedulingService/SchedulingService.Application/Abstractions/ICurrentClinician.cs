using SchedulingService.Application.Models;

namespace SchedulingService.Application.Abstractions;

/// <summary>
/// Resolves the Clinician the current caller acts for. The API never accepts a Clinician identifier
/// from a request, so every use case gets its Clinician here; a real identity mechanism replaces
/// the implementation without touching callers.
/// </summary>
public interface ICurrentClinician
{
    Clinician Resolve();
}
