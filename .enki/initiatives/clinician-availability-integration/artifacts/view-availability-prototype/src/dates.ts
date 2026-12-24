import type { Availability, DateSpecificHoursEntry, TimeOfDay } from '../../../../../../manage-availability-ui/src/availability/types'
import { DAYS } from '../../../../../../manage-availability-ui/src/availability/types'

const pad = (n: number) => String(n).padStart(2, '0')

export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function addDays(base: Date, n: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + n)
}

/** Monday-first weekday name of a date, matching Day in types.ts. */
export function dayOf(d: Date) {
  return DAYS[(d.getDay() + 6) % 7]
}

export function parseYmd(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function formatTime(time: TimeOfDay): string {
  const [h, m] = time.split(':').map(Number)
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m))
}

export const formatRange = (start: TimeOfDay, end: TimeOfDay) => `${formatTime(start)} – ${formatTime(end)}`

export function formatDay(d: Date, long = false): string {
  return new Intl.DateTimeFormat('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' }).format(d)
}

export interface EffectiveDay {
  date: Date
  hours: { start: TimeOfDay; end: TimeOfDay } | null
  /** Set when a Date-Specific Hours entry replaces the Weekly Hours of this date. */
  override?: DateSpecificHoursEntry
  weekly: { start: TimeOfDay; end: TimeOfDay } | null
}

/** Display-only: which hours apply on a date. Meeting slots always come from the client. */
export function effectiveDay(a: Availability, date: Date): EffectiveDay {
  const w = a.weeklyHours.find((d) => d.day === dayOf(date))
  const weekly = w?.enabled ? { start: w.start, end: w.end } : null
  const override = a.dateSpecificHours.find((e) => e.date === toYmd(date))
  return { date, weekly, override, hours: override ? { start: override.start, end: override.end } : weekly }
}
