import { DAYS } from './types'
import { sortRanges } from './timeRange'
import type { Availability, DateSpecificHoursEntry, TimeRange } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** A local calendar date as "YYYY-MM-DD". */
export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Monday-first weekday of a date, matching `Day` in types.ts. */
export function dayOf(d: Date) {
  return DAYS[(d.getDay() + 6) % 7]
}

/** "YYYY-MM-DD" as a local calendar date (not an instant). */
export function parseYmd(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "Wed, Dec 23". */
export function formatDay(d: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(d)
}

export interface EffectiveDay {
  date: Date
  /** The hours that apply on this date, in start order; empty when unavailable. */
  hours: TimeRange[]
  /** Set when a Date-Specific Hours entry replaces the Weekly Hours of this date. */
  override?: DateSpecificHoursEntry
  /** The Weekly Hours the date would otherwise have, in start order; empty when that weekday is unavailable. */
  weekly: TimeRange[]
}

/**
 * Display only: which hours apply on a date. Available Meeting Times slots are
 * never derived from this; they always come from the client.
 */
export function effectiveDay(a: Availability, date: Date): EffectiveDay {
  const w = a.weeklyHours.find((d) => d.day === dayOf(date))
  const weekly = w?.enabled ? sortRanges(w.ranges) : []
  const override = a.dateSpecificHours.find((e) => e.date === toYmd(date))
  return {
    date,
    weekly,
    override,
    hours: override ? [{ start: override.start, end: override.end }] : weekly,
  }
}
