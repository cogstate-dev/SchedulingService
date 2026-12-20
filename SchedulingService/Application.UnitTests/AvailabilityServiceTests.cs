using SchedulingService.Application.Exceptions;
using SchedulingService.Application.Services;
using SchedulingService.Domain.Entities;
using SchedulingService.Domain.Enums;
using TestSupport;

namespace Application.UnitTests;

public class AvailabilityServiceTests
{
    private static Availability SampleAvailability() => new(
        "Europe/London",
        Enum.GetValues<Weekday>().Select(d => new WeeklyHoursDay(d, null)),
        []);

    [Fact]
    public async Task Loads_the_availability_of_the_current_clinician()
    {
        var calendly = new FakeCalendlyClient { Availability = SampleAvailability() };
        var service = new AvailabilityService(new FakeCurrentClinician("https://api.calendly.com/users/ME"), calendly, TimeProvider.System);

        var result = await service.LoadAsync(CancellationToken.None);

        Assert.Same(calendly.Availability, result);
        Assert.Equal("https://api.calendly.com/users/ME", Assert.Single(calendly.Requested).CalendlyUserUri);
    }

    [Theory]
    [MemberData(nameof(Failures))]
    public async Task Calendly_failures_reach_the_caller_unchanged(Exception failure)
    {
        var calendly = new FakeCalendlyClient { Failure = failure };
        var service = new AvailabilityService(new FakeCurrentClinician(), calendly, TimeProvider.System);

        var thrown = await Assert.ThrowsAsync(failure.GetType(), () => service.LoadAsync(CancellationToken.None));

        Assert.Same(failure, thrown);
    }

    public static TheoryData<Exception> Failures() => new()
    {
        new NoDefaultScheduleException(),
        new UnsupportedScheduleException("Monday has more than one interval."),
        new CalendlyUnavailableException("down"),
        new CalendlyRateLimitedException("30"),
    };
}
