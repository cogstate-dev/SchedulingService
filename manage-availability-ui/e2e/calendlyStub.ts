const ADMIN = 'http://localhost:9091/__admin'

interface Interval {
  from: string
  to: string
}

type Rule =
  | { type: 'wday'; wday: string; intervals: Interval[] }
  | { type: 'date'; date: string; intervals: Interval[] }

export const wday = (day: string, ...intervals: Interval[]): Rule => ({ type: 'wday', wday: day, intervals })
export const dateRule = (date: string, ...intervals: Interval[]): Rule => ({ type: 'date', date, intervals })
export const hours = (from: string, to: string): Interval => ({ from, to })

/** Monday to Friday 09:00-17:00, weekend off, as Calendly lists them (Sunday first). */
export function officeWeek(): Rule[] {
  const nine = hours('09:00', '17:00')
  return [
    wday('sunday'),
    wday('monday', nine),
    wday('tuesday', nine),
    wday('wednesday', nine),
    wday('thursday', nine),
    wday('friday', nine),
    wday('saturday'),
  ]
}

export function schedule(isDefault: boolean, timezone: string, rules: Rule[]) {
  return {
    uri: 'https://api.calendly.com/user_availability_schedules/E2E',
    name: isDefault ? 'Working hours' : 'Other',
    default: isDefault,
    timezone,
    user: 'https://api.calendly.com/users/E2E',
    rules,
  }
}

async function admin(path: string, init: RequestInit) {
  const response = await fetch(`${ADMIN}${path}`, init)
  if (!response.ok) throw new Error(`Stub admin ${path} answered ${response.status}`)
}

/** Forgets every arranged response and received request; the stub then answers 404 to everything. */
export const resetStub = async () => {
  await admin('/mappings', { method: 'DELETE' })
  await admin('/requests', { method: 'DELETE' })
}

/** Makes the stub answer the schedule list request with this status, body and headers. */
export const arrangeSchedulesResponse = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  admin('/mappings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      Request: { Path: '/user_availability_schedules', Methods: ['GET'] },
      Response: {
        StatusCode: status,
        Headers: { 'Content-Type': 'application/json', ...headers },
        BodyAsJson: body,
      },
    }),
  })

export const arrangeSchedules = (...schedules: ReturnType<typeof schedule>[]) =>
  arrangeSchedulesResponse(200, { collection: schedules, pagination: { count: schedules.length } })

/** Makes the stub answer schedule updates (PATCH) for any schedule with this status and body. */
export const arrangeUpdateResponse = (status: number, body: unknown = {}) =>
  admin('/mappings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      Request: { Path: '/user_availability_schedules/*', Methods: ['PATCH'] },
      Response: { StatusCode: status, Headers: { 'Content-Type': 'application/json' }, BodyAsJson: body },
    }),
  })

export interface ScheduleUpdate {
  path: string
  body: { timezone: string; rules: Rule[] }
}

/** The schedule updates (PATCH) the stub has received since the last reset, oldest first. */
export async function receivedUpdates(): Promise<ScheduleUpdate[]> {
  const response = await fetch(`${ADMIN}/requests`)
  if (!response.ok) throw new Error(`Stub admin /requests answered ${response.status}`)
  const entries = (await response.json()) as { Request: { Method: string; Path: string; Body?: string } }[]
  return entries
    .filter((e) => e.Request.Method === 'PATCH')
    .reverse()
    .map((e) => ({ path: e.Request.Path, body: JSON.parse(e.Request.Body ?? '{}') }))
}

/** Today's date, and a date `days` later, as "YYYY-MM-DD" in UTC (the schedules in these tests use UTC). */
export function utcDate(days = 0): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

const arrangeGet = (path: string, status: number, body: unknown, headers: Record<string, string> = {}) =>
  admin('/mappings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      Request: { Path: path, Methods: ['GET'] },
      Response: { StatusCode: status, Headers: { 'Content-Type': 'application/json', ...headers }, BodyAsJson: body },
    }),
  })

/** Makes the stub answer the event type read for any event type with this duration in minutes. */
export const arrangeEventType = (durationMinutes: number) =>
  arrangeGet('/event_types/*', 200, { resource: { duration: durationMinutes } })

/** Makes the stub answer the available-times request with a slot at each UTC start, e.g. "2026-12-21T15:00:00Z". */
export const arrangeAvailableTimes = (...starts: string[]) =>
  arrangeGet('/event_type_available_times', 200, {
    collection: starts.map((start_time) => ({ status: 'available', invitees_remaining: 1, start_time })),
  })

/** Makes the stub answer the available-times request with this status and body. */
export const arrangeAvailableTimesResponse = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  arrangeGet('/event_type_available_times', status, body, headers)

/** The query strings of the available-times requests the stub has received since the last reset. */
export async function receivedAvailableTimesQueries(): Promise<URLSearchParams[]> {
  const response = await fetch(`${ADMIN}/requests`)
  if (!response.ok) throw new Error(`Stub admin /requests answered ${response.status}`)
  const entries = (await response.json()) as { Request: { Path: string; Query?: Record<string, string[]> } }[]
  return entries
    .filter((e) => e.Request.Path === '/event_type_available_times')
    .map((e) => new URLSearchParams(Object.entries(e.Request.Query ?? {}).map(([k, v]) => [k, v[0] ?? ''])))
}
