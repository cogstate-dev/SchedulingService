using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using SchedulingService.Application.Abstractions;
using SchedulingService.Infrastructure.Calendly;
using SchedulingService.Infrastructure.Configuration;

namespace SchedulingService.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<CalendlyOptions>(configuration.GetSection(CalendlyOptions.SectionName));
        services.Configure<ConfiguredClinicianOptions>(configuration.GetSection(ConfiguredClinicianOptions.SectionName));

        services.AddSingleton<ICurrentClinician, ConfiguredCurrentClinician>();
        services.AddSingleton(TimeProvider.System);
        services.AddHttpClient<ICalendlyClient, CalendlyClient>((provider, client) =>
        {
            var baseUrl = provider.GetRequiredService<IOptions<CalendlyOptions>>().Value.BaseUrl;
            // A trailing slash keeps relative request paths under any base path.
            client.BaseAddress = new Uri(baseUrl.TrimEnd('/') + "/");
            client.Timeout = TimeSpan.FromSeconds(15);
        });
        return services;
    }
}
