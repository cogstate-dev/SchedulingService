import type { TimeOfDay, TimeRange, WeeklyHoursDay } from './types'
import { formatRange, validateTimeRange } from './timeRange'

/**
 * Errors per enabled day, one entry per range in the day's order (`undefined`
 * for a range with no problem). A day appears only when it has an error.
 */
export type WeeklyHoursErrors = Partial<Record<WeeklyHoursDay['day'], Array<string | undefined>>>

export const DAY_LABELS: Record<WeeklyHoursDay['day'], string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
}

/** The latest time a new range may end. */
const LAST_END_MINUTES = 23 * 60 + 45

const toMinutes = (time: TimeOfDay) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const toTime = (minutes: number): TimeOfDay =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/**
 * The range added to a day: one hour long, starting one hour after the day's
 * latest range ends. When that would end after 23:45 (or no range has a usable
 * end time), the times are left empty so validation flags the new range.
 */
export function nextRange(ranges: TimeRange[]): TimeRange {
  const ends = ranges.filter((r) => /^\d{2}:\d{2}$/.test(r.end)).map((r) => toMinutes(r.end))
  if (ends.length === 0) return { start: '', end: '' }
  const start = Math.max(...ends) + 60
  const end = start + 60
  if (end > LAST_END_MINUTES) return { start: '', end: '' }
  return { start: toTime(start), end: toTime(end) }
}

/** Two ranges overlap when one starts before the other ends; ranges that only touch do not. */
export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end
}

/**
 * Only enabled days are validated; a disabled day is simply unavailable. Each
 * range is checked on its own first; then every valid range that overlaps
 * another valid range of the same day is flagged, so both ranges show the problem.
 */
export function validateWeeklyHours(days: WeeklyHoursDay[]): WeeklyHoursErrors {
  const errors: WeeklyHoursErrors = {}
  for (const d of days) {
    if (!d.enabled) continue
    const own = d.ranges.map(validateTimeRange)
    const perRange = own.map((error, i) => {
      if (error) return error
      const other = d.ranges.find((r, j) => j !== i && !own[j] && rangesOverlap(d.ranges[i], r))
      return other ? `Overlaps the ${formatRange(other.start, other.end)} range.` : undefined
    })
    if (perRange.some(Boolean)) errors[d.day] = perRange
  }
  return errors
}
