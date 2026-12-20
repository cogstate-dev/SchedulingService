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

/** Forgets every arranged response; the stub then answers 404 to everything. */
export const resetStub = () => admin('/mappings', { method: 'DELETE' })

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
