namespace SchedulingService.Application.Exceptions;

/// <summary>The Clinician has no default Calendly Schedule.</summary>
public sealed class NoDefaultScheduleException()
    : Exception("No Calendly Schedule for this Clinician.");

/// <summary>
/// The Calendly Schedule holds hours the CTOP Setup Application cannot represent (more than one
/// interval on a weekday or date, or a date rule with no intervals), so it is never shown or overwritten.
/// </summary>
public sealed class UnsupportedScheduleException(string reason)
    : Exception($"This Calendly Schedule uses hours this application cannot show: {reason}")
{
    public string Reason { get; } = reason;
}

/// <summary>Calendly could not be reached, or answered with an error other than rate limiting.</summary>
public sealed class CalendlyUnavailableException(string message, Exception? inner = null)
    : Exception(message, inner);

/// <summary>Calendly answered 429. <see cref="RetryAfter"/> is Calendly's Retry-After header value, if sent.</summary>
public sealed class CalendlyRateLimitedException(string? retryAfter)
    : Exception("Calendly rate-limited the request.")
{
    public string? RetryAfter { get; } = retryAfter;
}

/// <summary>No Calendly event type is configured for the Clinician, so there are no Available Meeting Times to read.</summary>
public sealed class EventTypeNotConfiguredException()
    : Exception("ConfiguredClinician:EventTypeUri is not configured. Set it to the Calendly event type whose available times to show.");

/// <summary>Calendly answered 400: it rejected the rules sent. <see cref="Exception.Message"/> is Calendly's own explanation.</summary>
public sealed class CalendlyRejectedException(string message) : Exception(message);

