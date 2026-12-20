import { DAYS } from './types'
import type { Availability, DateSpecificHoursEntry, TimeOfDay } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** A local calendar date as "YYYY-MM-DD". */
export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function addDays(base: Date, n: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + n)
}

/** Monday-first weekday of a date, matching `Day` in types.ts. */
export function dayOf(d: Date) {
  return DAYS[(d.getDay() + 6) % 7]
}

/** "YYYY-MM-DD" as a local calendar date (not an instant). */
export function parseYmd(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "14:30" as "2:30 PM". */
export function formatTime(time: TimeOfDay): string {
  const [h, m] = time.split(':').map(Number)
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, h, m),
  )
}

export const formatRange = (start: TimeOfDay, end: TimeOfDay) =>
  `${formatTime(start)} – ${formatTime(end)}`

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
  /** The hours that apply on this date, or null when unavailable. */
  hours: { start: TimeOfDay; end: TimeOfDay } | null
  /** Set when a Date-Specific Hours entry replaces the Weekly Hours of this date. */
  override?: DateSpecificHoursEntry
  /** The Weekly Hours the date would otherwise have, or null when that weekday is unavailable. */
  weekly: { start: TimeOfDay; end: TimeOfDay } | null
}

/**
 * Display only: which hours apply on a date. Available Meeting Times slots are
 * never derived from this; they always come from the client.
 */
export function effectiveDay(a: Availability, date: Date): EffectiveDay {
  const w = a.weeklyHours.find((d) => d.day === dayOf(date))
  const weekly = w?.enabled ? { start: w.start, end: w.end } : null
  const override = a.dateSpecificHours.find((e) => e.date === toYmd(date))
  return {
    date,
    weekly,
    override,
    hours: override ? { start: override.start, end: override.end } : weekly,
  }
}
