import type { Availability } from './types'

/**
 * The success message for a save, naming what changed against the baseline
 * (the availability last loaded or last saved). Both arguments are in the shape
 * sent to the client, so edits that cancel out are not counted.
 */
export function saveSuccessMessage(baseline: Availability, saved: Availability): string {
  // Weekly Hours are compared with all their ranges, so a change to any range counts.
  const weeklyChanged = JSON.stringify(baseline.weeklyHours) !== JSON.stringify(saved.weeklyHours)
  const dateChanged =
    JSON.stringify(baseline.dateSpecificHours) !== JSON.stringify(saved.dateSpecificHours)
  const parts: string[] = []
  if (weeklyChanged) parts.push('Working hours saved.')
  if (dateChanged) parts.push('Date-specific hours saved.')
  return parts.length > 0 ? parts.join(' ') : 'Availability saved.'
}
