namespace SchedulingService.Domain.Exceptions;

/// <summary>Raised when availability breaks a Domain rule, for example an interval that ends before it starts.</summary>
public sealed class InvalidAvailabilityException(string message) : Exception(message);
