import type { TimeOfDay, TimeRange } from './types'

/** Times are edited in steps of this many minutes, like Calendly. */
export const TIME_STEP_MINUTES = 15

/** The range a day or date gets when it is turned on or added. */
export const DEFAULT_RANGE: TimeRange = { start: '09:00', end: '17:00' }

/** "HH:mm" strings of the same shape compare correctly as text. */
export function isEndAfterStart(start: TimeOfDay, end: TimeOfDay): boolean {
  return end > start
}

/** True for a well-formed "HH:mm" whose minutes fall on the 15-minute grid. */
export function isOnTimeStep(time: TimeOfDay): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  return match !== null && Number(match[2]) % TIME_STEP_MINUTES === 0
}

/** The problem with one range taken on its own, or undefined when it is fine. */
export function validateTimeRange(range: TimeRange): string | undefined {
  if (!range.start || !range.end) return 'Enter a start and an end time.'
  if (!isOnTimeStep(range.start) || !isOnTimeStep(range.end)) {
    return 'Times must be in 15-minute steps (for example 09:00, 09:15).'
  }
  if (!isEndAfterStart(range.start, range.end)) return 'End time must be after start time.'
  return undefined
}

/** The ranges in start-time order, without changing the input. */
export const sortRanges = (ranges: TimeRange[]): TimeRange[] =>
  [...ranges].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))

/** "14:30" as "2:30 PM". */
export function formatTime(time: TimeOfDay): string {
  const [h, m] = time.split(':').map(Number)
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, h, m),
  )
}

export const formatRange = (start: TimeOfDay, end: TimeOfDay) =>
  `${formatTime(start)} – ${formatTime(end)}`

/** Several ranges as one line of text: "9:00 AM – 12:00 PM, 1:00 PM – 5:00 PM". */
export const formatRanges = (ranges: TimeRange[]) =>
  sortRanges(ranges)
    .map((r) => formatRange(r.start, r.end))
    .join(', ')
