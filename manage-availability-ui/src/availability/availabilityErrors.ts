/** The problem `type` the SchedulingService uses for a schedule this application cannot represent. */
export const UNSUPPORTED_SCHEDULE_TYPE = 'urn:ctop:scheduling:unsupported-schedule'

/** RFC 9457 problem details, as far as the application reads them. */
export interface ProblemDetails {
  type?: string
  title?: string
  status?: number
  detail?: string
  errors?: Record<string, string[]>
}

/** The SchedulingService answered with an error status. */
export class ApiError extends Error {
  readonly status: number
  readonly problem: ProblemDetails | undefined

  constructor(status: number, problem?: ProblemDetails) {
    super(problem?.detail ?? problem?.title ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }
}

/**
 * The Calendly Schedule uses hours this application cannot show (for example several intervals on
 * one day). It is never shown or overwritten here; the clinician manages it in Calendly.
 */
export class UnsupportedScheduleError extends ApiError {
  constructor(problem?: ProblemDetails) {
    super(409, problem)
    this.name = 'UnsupportedScheduleError'
  }
}
