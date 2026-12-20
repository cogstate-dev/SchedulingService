import type { TimeOfDay, WeeklyHoursDay } from './types'

export type WeeklyHoursErrors = Partial<Record<WeeklyHoursDay['day'], string>>

export const DAY_LABELS: Record<WeeklyHoursDay['day'], string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
}

/** Times are edited in steps of this many minutes, like Calendly. */
export const TIME_STEP_MINUTES = 15

/** "HH:mm" strings of the same shape compare correctly as text. */
export function isEndAfterStart(start: TimeOfDay, end: TimeOfDay): boolean {
  return end > start
}

/** True for a well-formed "HH:mm" whose minutes fall on the 15-minute grid. */
export function isOnTimeStep(time: TimeOfDay): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  return match !== null && Number(match[2]) % TIME_STEP_MINUTES === 0
}

/** Only enabled days are validated; a disabled day is simply unavailable. */
export function validateWeeklyHours(days: WeeklyHoursDay[]): WeeklyHoursErrors {
  const errors: WeeklyHoursErrors = {}
  for (const d of days) {
    if (!d.enabled) continue
    if (!d.start || !d.end) {
      errors[d.day] = 'Enter a start and an end time.'
    } else if (!isOnTimeStep(d.start) || !isOnTimeStep(d.end)) {
      errors[d.day] = 'Times must be in 15-minute steps (for example 09:00, 09:15).'
    } else if (!isEndAfterStart(d.start, d.end)) {
      errors[d.day] = 'End time must be after start time.'
    }
  }
  return errors
}
