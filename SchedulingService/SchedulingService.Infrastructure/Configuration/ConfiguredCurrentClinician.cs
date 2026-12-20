using Microsoft.Extensions.Options;
using SchedulingService.Application.Abstractions;
using SchedulingService.Application.Models;

namespace SchedulingService.Infrastructure.Configuration;

/// <summary>Resolves every caller to the Configured Clinician.</summary>
public sealed class ConfiguredCurrentClinician(IOptions<ConfiguredClinicianOptions> options) : ICurrentClinician
{
    public Clinician Resolve()
    {
        var uri = options.Value.CalendlyUserUri;
        if (string.IsNullOrWhiteSpace(uri))
        {
            throw new InvalidOperationException("ConfiguredClinician:CalendlyUserUri is not configured.");
        }

        return new Clinician(uri);
    }
}
