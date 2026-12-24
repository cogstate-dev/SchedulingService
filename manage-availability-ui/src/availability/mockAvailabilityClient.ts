import type { AvailabilityClient } from './availabilityClient'
import { DAYS } from './types'
import type { Availability } from './types'

export interface MockAvailabilityClient extends AvailabilityClient {
  /** When true, every following save rejects. */
  setSaveFailure(fail: boolean): void
}

export interface MockOptions {
  latencyMs?: number
  failSaves?: boolean
}

function defaultAvailability(): Availability {
  return {
    timeZone: 'America/New_York',
    weeklyHours: DAYS.map((day, index) => ({
      day,
      enabled: index < 5,
      ranges: index < 5 ? [{ start: '09:00', end: '17:00' }] : [],
    })),
    dateSpecificHours: [],
  }
}

/** In-memory client; data lives as long as the instance (the session). */
export function createMockAvailabilityClient(
  options: MockOptions = {},
): MockAvailabilityClient {
  const { latencyMs = 300 } = options
  let failSaves = options.failSaves ?? false
  let stored: Availability = defaultAvailability()

  const delay = () => new Promise<void>((resolve) => setTimeout(resolve, latencyMs))

  return {
    setSaveFailure(fail) {
      failSaves = fail
    },
    async loadAvailability() {
      await delay()
      return structuredClone(stored)
    },
    async saveAvailability(availability) {
      await delay()
      if (failSaves) throw new Error('Mock save failure')
      stored = structuredClone(availability)
    },
  }
}
