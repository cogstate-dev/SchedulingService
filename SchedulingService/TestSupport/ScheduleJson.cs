namespace TestSupport;

/// <summary>Builds Calendly user availability schedule JSON objects the way the API returns them.</summary>
public static class ScheduleJson
{
    public static object Schedule(bool isDefault, string timezone, params object[] rules) => new
    {
        uri = "https://api.calendly.com/user_availability_schedules/SCHEDULE",
        name = isDefault ? "Working hours" : "Other",
        @default = isDefault,
        timezone,
        user = "https://api.calendly.com/users/USER",
        rules,
    };

    public static object Wday(string day, params (string From, string To)[] intervals) => new
    {
        type = "wday",
        wday = day,
        intervals = intervals.Select(i => new { from = i.From, to = i.To }).ToArray(),
    };

    public static object Date(string date, params (string From, string To)[] intervals) => new
    {
        type = "date",
        date,
        intervals = intervals.Select(i => new { from = i.From, to = i.To }).ToArray(),
    };

    /// <summary>Monday to Friday 09:00-17:00; Saturday and Sunday unavailable.</summary>
    public static object[] OfficeWeek() =>
    [
        Wday("sunday"),
        Wday("monday", ("09:00", "17:00")),
        Wday("tuesday", ("09:00", "17:00")),
        Wday("wednesday", ("09:00", "17:00")),
        Wday("thursday", ("09:00", "17:00")),
        Wday("friday", ("09:00", "17:00")),
        Wday("saturday"),
    ];
}
