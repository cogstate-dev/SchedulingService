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

export interface WeeklyHoursDay {
  day: Day
  enabled: boolean
  start: TimeOfDay
  end: TimeOfDay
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

/** One Available Meeting Times slot, as supplied by the client for display. */
export interface MeetingTime {
  /** Calendar date of the slot, "YYYY-MM-DD". */
  date: string
  start: TimeOfDay
  end: TimeOfDay
}
