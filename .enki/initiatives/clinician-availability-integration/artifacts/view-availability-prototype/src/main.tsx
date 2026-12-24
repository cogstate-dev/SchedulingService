import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AvailabilityClientProvider } from '../../../../../../manage-availability-ui/src/availability/AvailabilityClientProvider'
import { ManageAvailability } from '../../../../../../manage-availability-ui/src/availability/ManageAvailability'
import { createMockAvailabilityClient } from '../../../../../../manage-availability-ui/src/availability/mockAvailabilityClient'
import type { AvailabilityClient } from '../../../../../../manage-availability-ui/src/availability/availabilityClient'
import { DAYS } from '../../../../../../manage-availability-ui/src/availability/types'
import type { Availability, MeetingTime } from '../../../../../../manage-availability-ui/src/availability/types'
import '../../../../../../manage-availability-ui/src/index.css'
import '../../../../../../manage-availability-ui/src/App.css'
import '../../../../../../manage-availability-ui/src/availability/ManageAvailability.css'
import { ViewAvailability } from './ViewAvailability'
import { addDays, effectiveDay, toYmd } from './dates'

const pad = (n: number) => String(n).padStart(2, '0')
const today = new Date()

const seed: Availability = {
  timeZone: 'America/New_York',
  weeklyHours: DAYS.map((day, i) => ({ day, enabled: i < 5, start: i === 4 ? '09:00' : '09:00', end: i === 4 ? '13:00' : '17:00' })),
  dateSpecificHours: [
    { date: toYmd(addDays(today, 3)), start: '10:00', end: '14:00' },
    { date: toYmd(addDays(today, 8)), start: '09:00', end: '12:00' },
    { date: toYmd(addDays(today, 20)), start: '13:00', end: '17:00' },
  ],
}

/** A few 30-minute slots a day from the effective hours, as the backend would compute them. */
function slotsFor(a: Availability): MeetingTime[] {
  const out: MeetingTime[] = []
  for (let i = 1; i <= 7; i++) {
    const day = effectiveDay(a, addDays(today, i))
    if (!day.hours) continue
    const startH = Number(day.hours.start.slice(0, 2))
    const endH = Number(day.hours.end.slice(0, 2))
    for (let h = startH; h < Math.min(endH, startH + 4); h++) {
      out.push({ date: toYmd(day.date), start: `${pad(h)}:00`, end: `${pad(h)}:30` })
    }
  }
  return out
}

async function seeded(extra: (c: ReturnType<typeof createMockAvailabilityClient>) => void = () => {}) {
  const c = createMockAvailabilityClient({ latencyMs: 400, meetingTimes: slotsFor(seed) })
  await c.saveAvailability(seed)
  extra(c)
  return c
}

const never = <T,>() => new Promise<T>(() => {})
const clients: Record<string, AvailabilityClient> = {
  normal: await seeded(),
  mtError: await seeded((c) => c.setMeetingTimesFailure(true)),
  loading: { loadAvailability: never, saveAvailability: never, getMeetingTimes: never },
  error: { loadAvailability: () => Promise.reject(new Error('x')), saveAvailability: never, getMeetingTimes: never },
  empty: await (async () => {
    const c = createMockAvailabilityClient({ latencyMs: 400, meetingTimes: [] })
    await c.saveAvailability({ timeZone: 'America/New_York', weeklyHours: DAYS.map((day) => ({ day, enabled: false, start: '09:00', end: '17:00' })), dateSpecificHours: [] })
    return c
  })(),
}

// Open with ?state=loading | empty | error | mtError to see the other View Availability states.
const STATES: Record<string, string> = { loading: 'loading', empty: 'empty', error: 'error', mtError: 'mtError' }
const viewClient = clients[STATES[new URLSearchParams(window.location.search).get('state') ?? ''] ?? 'normal']

type Page = 'home' | 'view' | 'manage'

/** Prototype shell: the application sidebar with the proposed View Availability entry added. */
function Shell() {
  // View Availability is the default landing page.
  const [page, setPage] = useState<Page>('view')
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">CTOP Setup</div>
        <button type="button" aria-current={page === 'home' ? 'page' : undefined} onClick={() => setPage('home')}>Home</button>
        <button type="button" aria-current={page === 'view' ? 'page' : undefined} onClick={() => setPage('view')}>View Availability</button>
        <button type="button" aria-current={page === 'manage' ? 'page' : undefined} onClick={() => setPage('manage')}>Manage Availability</button>
      </nav>
      <div className="content">
        <AvailabilityClientProvider client={page === 'view' ? viewClient : clients.normal}>
          {page === 'view' ? <ViewAvailability onEdit={() => setPage('manage')} />
            : page === 'manage' ? <ManageAvailability />
            : <main className="manage-availability"><h1>Home</h1></main>}
        </AvailabilityClientProvider>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Shell /></StrictMode>)
