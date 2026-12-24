export const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

export type Day = (typeof DAYS)[number]

/** Time of day as 24-hour "HH:mm". An empty string means "not entered". */
export type TimeOfDay = string

/** One time range within a day: a start and an end time. */
export interface TimeRange {
  start: TimeOfDay
  end: TimeOfDay
}

/**
 * Weekly Hours for one weekday. A disabled day has `ranges: []`; an enabled day
 * has one or more ranges, sorted by start time and not overlapping (ranges that
 * only touch are allowed).
 */
export interface WeeklyHoursDay {
  day: Day
  enabled: boolean
  ranges: TimeRange[]
}

/** Hours for one calendar date ("YYYY-MM-DD"), overriding the weekly hours. */
export interface DateSpecificHoursEntry {
  date: string
  start: TimeOfDay
  end: TimeOfDay
}

export interface Availability {
  /** IANA time zone of the schedule, supplied by the client and shown read-only. */
  timeZone: string
  weeklyHours: WeeklyHoursDay[]
  dateSpecificHours: DateSpecificHoursEntry[]
}
