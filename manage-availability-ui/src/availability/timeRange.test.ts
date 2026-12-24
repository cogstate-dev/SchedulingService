import { describe, expect, it } from 'vitest'
import { DEFAULT_RANGE, isOnTimeStep, validateTimeRange } from './timeRange'

describe('validateTimeRange', () => {
  it('accepts a valid range', () => {
    expect(validateTimeRange({ start: '09:00', end: '17:00' })).toBeUndefined()
  })

  it('asks for both times when one is missing', () => {
    const message = 'Enter a start and an end time.'
    expect(validateTimeRange({ start: '', end: '17:00' })).toBe(message)
    expect(validateTimeRange({ start: '09:00', end: '' })).toBe(message)
  })

  it('requires 15-minute steps', () => {
    const message = 'Times must be in 15-minute steps (for example 09:00, 09:15).'
    expect(validateTimeRange({ start: '09:10', end: '17:00' })).toBe(message)
    expect(validateTimeRange({ start: '09:00', end: '17:10' })).toBe(message)
    expect(validateTimeRange({ start: '09:15', end: '17:00' })).toBeUndefined()
  })

  it('requires the end to be after the start', () => {
    const message = 'End time must be after start time.'
    expect(validateTimeRange({ start: '10:00', end: '09:00' })).toBe(message)
    expect(validateTimeRange({ start: '10:00', end: '10:00' })).toBe(message)
  })

  it('reports a missing time before the step, and the step before the order', () => {
    expect(validateTimeRange({ start: '', end: '09:10' })).toBe('Enter a start and an end time.')
    expect(validateTimeRange({ start: '10:10', end: '09:00' })).toBe(
      'Times must be in 15-minute steps (for example 09:00, 09:15).',
    )
  })
})

describe('isOnTimeStep', () => {
  it('accepts quarter hours and rejects other minutes and malformed times', () => {
    expect(isOnTimeStep('09:15')).toBe(true)
    expect(isOnTimeStep('09:10')).toBe(false)
    expect(isOnTimeStep('24:00')).toBe(false)
  })
})

describe('DEFAULT_RANGE', () => {
  it('is 09:00-17:00', () => {
    expect(DEFAULT_RANGE).toEqual({ start: '09:00', end: '17:00' })
  })
})
