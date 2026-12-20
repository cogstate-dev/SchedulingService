namespace SchedulingService.Infrastructure.Calendly;

/// <summary>A Calendly user availability schedule, as the list endpoint returns it.</summary>
public sealed record CalendlySchedule(
    string? Uri,
    string? Name,
    bool Default,
    string? TimeZone,
    IReadOnlyList<CalendlyRule> Rules);

/// <summary>A schedule rule: <c>type</c> is "wday" (with <see cref="Wday"/>) or "date" (with <see cref="Date"/>).</summary>
public sealed record CalendlyRule(
    string? Type,
    string? Wday,
    string? Date,
    IReadOnlyList<CalendlyInterval> Intervals);

/// <summary>An interval of "hh:mm" times.</summary>
public sealed record CalendlyInterval(string? From, string? To);
