import { describe, expect, it } from 'vitest'
import type { WeeklyHoursDay } from './types'
import { nextRange, rangesOverlap, validateWeeklyHours } from './weeklyHoursRules'

const monday = (...ranges: Array<[string, string]>): WeeklyHoursDay => ({
  day: 'monday',
  enabled: true,
  ranges: ranges.map(([start, end]) => ({ start, end })),
})

describe('rangesOverlap', () => {
  it('is true when one range starts before the other ends', () => {
    expect(rangesOverlap({ start: '09:00', end: '12:00' }, { start: '11:00', end: '13:00' })).toBe(true)
    expect(rangesOverlap({ start: '09:00', end: '17:00' }, { start: '10:00', end: '11:00' })).toBe(true)
    expect(rangesOverlap({ start: '09:00', end: '12:00' }, { start: '09:00', end: '12:00' })).toBe(true)
  })

  it('is false for ranges that only touch or are apart', () => {
    expect(rangesOverlap({ start: '09:00', end: '12:00' }, { start: '12:00', end: '13:00' })).toBe(false)
    expect(rangesOverlap({ start: '12:00', end: '13:00' }, { start: '09:00', end: '12:00' })).toBe(false)
    expect(rangesOverlap({ start: '09:00', end: '10:00' }, { start: '11:00', end: '12:00' })).toBe(false)
  })
})

describe('validateWeeklyHours', () => {
  it('has no errors for valid, touching and out-of-order ranges', () => {
    expect(validateWeeklyHours([monday(['09:00', '12:00'], ['12:00', '13:00'], ['13:00', '17:00'])])).toEqual({})
    expect(validateWeeklyHours([monday(['13:00', '17:00'], ['09:00', '12:00'])])).toEqual({})
  })

  it('reports each range on its own position', () => {
    const errors = validateWeeklyHours([monday(['09:00', '12:00'], ['', '17:00'], ['13:10', '14:00'], ['15:00', '14:00'])])

    expect(errors.monday).toEqual([
      undefined,
      'Enter a start and an end time.',
      'Times must be in 15-minute steps (for example 09:00, 09:15).',
      'End time must be after start time.',
    ])
  })

  it('flags both ranges of an overlap, naming the other one', () => {
    const errors = validateWeeklyHours([monday(['09:00', '12:00'], ['11:00', '13:00'], ['14:00', '15:00'])])

    expect(errors.monday?.[0]).toMatch(/^Overlaps the 11:00\sAM\s–\s1:00\sPM range\.$/)
    expect(errors.monday?.[1]).toMatch(/^Overlaps the 9:00\sAM\s–\s12:00\sPM range\.$/)
    expect(errors.monday?.[2]).toBeUndefined()
  })

  it('does not report an overlap for a range that is itself invalid', () => {
    const errors = validateWeeklyHours([monday(['09:00', '12:00'], ['11:00', '10:00'])])

    expect(errors.monday).toEqual([undefined, 'End time must be after start time.'])
  })

  it('ignores disabled days', () => {
    expect(validateWeeklyHours([{ day: 'monday', enabled: false, ranges: [{ start: '', end: '' }] }])).toEqual({})
  })
})

describe('nextRange', () => {
  it('starts one hour after the latest end and lasts one hour', () => {
    expect(nextRange([{ start: '09:00', end: '17:00' }])).toEqual({ start: '18:00', end: '19:00' })
    expect(
      nextRange([
        { start: '13:00', end: '17:00' },
        { start: '08:00', end: '09:00' },
      ]),
    ).toEqual({ start: '18:00', end: '19:00' })
  })

  it('allows an end of exactly 23:45 and gives empty times beyond it', () => {
    expect(nextRange([{ start: '09:00', end: '21:45' }])).toEqual({ start: '22:45', end: '23:45' })
    expect(nextRange([{ start: '09:00', end: '22:00' }])).toEqual({ start: '', end: '' })
    expect(nextRange([{ start: '09:00', end: '' }])).toEqual({ start: '', end: '' })
  })
})
