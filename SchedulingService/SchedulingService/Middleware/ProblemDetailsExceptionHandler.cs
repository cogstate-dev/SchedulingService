using Microsoft.AspNetCore.Diagnostics;
using SchedulingService.Application.Exceptions;
using SchedulingService.Domain.Exceptions;

namespace SchedulingService.Api.Middleware;

/// <summary>
/// Turns failures into RFC 9457 <c>application/problem+json</c> responses. Messages never include
/// request headers or configuration, so secrets cannot leak through them.
/// </summary>
public sealed class ProblemDetailsExceptionHandler(ILogger<ProblemDetailsExceptionHandler> logger) : IExceptionHandler
{
    public const string UnsupportedScheduleType = "urn:ctop:scheduling:unsupported-schedule";

    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        if (exception is OperationCanceledException && context.RequestAborted.IsCancellationRequested)
        {
            return true;
        }

        var (status, title, detail, type) = exception switch
        {
            BadHttpRequestException => (400, "Bad request", "The request body could not be read as availability.", null),
            InvalidAvailabilityException ex => (422, "Invalid availability", ex.Message, null),
            CalendlyRejectedException ex => (422, "Calendly rejected the hours", ex.Message, null),
            NoDefaultScheduleException => (404, "No Calendly Schedule", "There is no Calendly Schedule for this Clinician.", null),
            UnsupportedScheduleException => (
                409,
                "Unsupported Calendly Schedule",
                "This Calendly Schedule uses hours this application cannot show. Manage it in Calendly.",
                UnsupportedScheduleType),
            EventTypeNotConfiguredException ex => (500, "Event type not configured", ex.Message, null),
            CalendlyRateLimitedException => (429, "Calendly rate limit", "Calendly is limiting requests. Try again shortly.", null),
            CalendlyUnavailableException => (502, "Calendly unavailable", "Calendly could not be reached or refused the request.", null),
            _ => (500, "Unexpected error", "The service could not complete the request.", null),
        };

        if (status >= 500)
        {
            logger.LogError(exception, "Request failed with {Status}", status);
        }
        else
        {
            logger.LogInformation("Request answered {Status}: {Message}", status, exception.Message);
        }

        if (exception is CalendlyRateLimitedException { RetryAfter: { Length: > 0 } retryAfter })
        {
            context.Response.Headers.RetryAfter = retryAfter;
        }

        await Results.Problem(detail: detail, statusCode: status, title: title, type: type)
            .ExecuteAsync(context);
        return true;
    }
}
