import type { AvailabilityClient } from './availabilityClient'
import { ApiError, UNSUPPORTED_SCHEDULE_TYPE, UnsupportedScheduleError } from './availabilityErrors'
import type { ProblemDetails } from './availabilityErrors'
import type { Availability, MeetingTime } from './types'

export interface HttpClientOptions {
  /** Prefix for the API paths; empty for same-origin `/api/...` (the dev proxy or a reverse proxy). */
  baseUrl?: string
  fetch?: typeof fetch
}

async function readProblem(response: Response): Promise<ProblemDetails | undefined> {
  try {
    return (await response.json()) as ProblemDetails
  } catch {
    return undefined
  }
}

/** The SchedulingService-backed client: same shapes as `types.ts`, plain JSON over `/api/availability`. */
export function createHttpAvailabilityClient(options: HttpClientOptions = {}): AvailabilityClient {
  const { baseUrl = '' } = options
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init))

  async function request(path: string, init?: RequestInit): Promise<Response> {
    const response = await doFetch(`${baseUrl}${path}`, init)
    if (response.ok) return response
    const problem = await readProblem(response)
    if (response.status === 409 && problem?.type === UNSUPPORTED_SCHEDULE_TYPE) {
      throw new UnsupportedScheduleError(problem)
    }
    throw new ApiError(response.status, problem)
  }

  return {
    async loadAvailability() {
      const response = await request('/api/availability', { headers: { Accept: 'application/json' } })
      return (await response.json()) as Availability
    },
    async saveAvailability(availability) {
      await request('/api/availability', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(availability),
      })
    },
    async getMeetingTimes() {
      const response = await request('/api/availability/meeting-times', {
        headers: { Accept: 'application/json' },
      })
      return (await response.json()) as MeetingTime[]
    },
  }
}
