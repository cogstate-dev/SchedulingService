import type { AvailabilityClient } from './availabilityClient'
import { DAYS } from './types'
import type { Availability, MeetingTime } from './types'

export interface MockAvailabilityClient extends AvailabilityClient {
  /** When true, every following save rejects. */
  setSaveFailure(fail: boolean): void
  /** Replaces the slots returned by getMeetingTimes; an empty array simulates no slots. */
  setMeetingTimes(times: MeetingTime[]): void
  /** When true, every following getMeetingTimes call rejects. */
  setMeetingTimesFailure(fail: boolean): void
}

export interface MockOptions {
  latencyMs?: number
  failSaves?: boolean
  failMeetingTimes?: boolean
  /** Slots to return; defaults to a few slots on the next three days. */
  meetingTimes?: MeetingTime[]
}

function defaultAvailability(): Availability {
  return {
    timeZone: 'America/New_York',
    weeklyHours: DAYS.map((day, index) => ({
      day,
      enabled: index < 5,
      start: '09:00',
      end: '17:00',
    })),
    dateSpecificHours: [],
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

function mockMeetingTimes(): MeetingTime[] {
  const times: MeetingTime[] = []
  const base = new Date()
  for (let dayOffset = 1; dayOffset <= 3; dayOffset++) {
    const day = new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset)
    const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
    for (const hour of [9, 10, 14]) {
      times.push({ date, start: `${pad(hour)}:00`, end: `${pad(hour)}:30` })
    }
  }
  return times
}

/** In-memory client; data lives as long as the instance (the session). */
export function createMockAvailabilityClient(
  options: MockOptions = {},
): MockAvailabilityClient {
  const { latencyMs = 300 } = options
  let failSaves = options.failSaves ?? false
  let failMeetingTimes = options.failMeetingTimes ?? false
  let meetingTimes: MeetingTime[] = options.meetingTimes ?? mockMeetingTimes()
  let stored: Availability = defaultAvailability()

  const delay = () => new Promise<void>((resolve) => setTimeout(resolve, latencyMs))

  return {
    setSaveFailure(fail) {
      failSaves = fail
    },
    setMeetingTimes(times) {
      meetingTimes = structuredClone(times)
    },
    setMeetingTimesFailure(fail) {
      failMeetingTimes = fail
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
    async getMeetingTimes() {
      await delay()
      if (failMeetingTimes) throw new Error('Mock meeting times failure')
      return structuredClone(meetingTimes)
    },
  }
}
