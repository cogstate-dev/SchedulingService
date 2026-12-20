import type { DateSpecificHoursEntry } from './types'
import { isEndAfterStart, isOnTimeStep } from './weeklyHoursRules'

/** An entry being edited. The id is local to the form and never sent to the client. */
export interface DateSpecificHoursDraft extends DateSpecificHoursEntry {
  id: string
}

export interface DateSpecificHoursError {
  date?: string
  times?: string
}

export type DateSpecificHoursErrors = Record<string, DateSpecificHoursError>

export const DEFAULT_START = '09:00'
export const DEFAULT_END = '17:00'

const WEEKDAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
] as const

/** Weekday name of a "YYYY-MM-DD" date, or undefined when it is not a real date. */
export function weekdayOf(date: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return undefined
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return undefined
  }
  return WEEKDAY_NAMES[parsed.getUTCDay()]
}

/** Ascending by date; entries without a date go last, in their given order. */
export function sortByDate<T extends { date: string }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => {
    if (a.date === b.date) return 0
    if (!a.date) return 1
    if (!b.date) return -1
    return a.date < b.date ? -1 : 1
  })
}

export function validateDateSpecificHours(
  entries: DateSpecificHoursDraft[],
): DateSpecificHoursErrors {
  const counts = new Map<string, number>()
  for (const e of entries) counts.set(e.date, (counts.get(e.date) ?? 0) + 1)

  const errors: DateSpecificHoursErrors = {}
  for (const e of entries) {
    const error: DateSpecificHoursError = {}
    if (!e.date || weekdayOf(e.date) === undefined) {
      error.date = 'Choose a date.'
    } else if ((counts.get(e.date) ?? 0) > 1) {
      error.date = 'This date already has hours. Use one entry per date.'
    }
    if (!e.start || !e.end) {
      error.times = 'Enter a start and an end time.'
    } else if (!isOnTimeStep(e.start) || !isOnTimeStep(e.end)) {
      error.times = 'Times must be in 15-minute steps (for example 09:00, 09:15).'
    } else if (!isEndAfterStart(e.start, e.end)) {
      error.times = 'End time must be after start time.'
    }
    if (error.date || error.times) errors[e.id] = error
  }
  return errors
}
