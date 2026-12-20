import { useEffect, useState } from 'react'
import { UnsupportedScheduleError } from './availabilityErrors'
import { useAvailabilityClient } from './clientContext'
import { MeetingTimes } from './MeetingTimes'
import type { Availability } from './types'
import {
  addDays,
  dayOf,
  effectiveDay,
  formatDay,
  formatRange,
  parseYmd,
  toYmd,
} from './viewAvailabilityDates'
import { DAY_LABELS } from './weeklyHoursRules'
import './ManageAvailability.css'
import './ViewAvailability.css'

type LoadState = 'loading' | 'ready' | 'error' | 'unsupported'

const UNSUPPORTED_MESSAGE = "This schedule uses hours this screen can't show. Manage it in Calendly."

/** How many days the "Next 14 days" section lists. */
const UPCOMING_DAYS = 14

/**
 * Read-only View Availability: the Clinician's Weekly Hours, Date-Specific
 * Hours and Available Meeting Times, with no inputs and no Save Availability.
 * Reads through the same client calls as Manage Availability; slots always come
 * from the client, never from the hours shown here.
 */
export function ViewAvailability({ onEdit }: { onEdit: () => void }) {
  const client = useAvailabilityClient()
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [state, setState] = useState<LoadState>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    client.loadAvailability().then(
      (loaded) => {
        if (cancelled) return
        setAvailability(loaded)
        setState('ready')
      },
      (error: unknown) => {
        if (cancelled) return
        setState(error instanceof UnsupportedScheduleError ? 'unsupported' : 'error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [client, attempt])

  // "Today" is fixed when the screen opens; leaving and returning refreshes it.
  const [today] = useState(() => new Date())
  const todayYmd = toYmd(today)

  return (
    <main className="manage-availability">
      <header className="page-header">
        <h1>View Availability</h1>
        <button type="button" onClick={onEdit}>
          Edit availability
        </button>
      </header>

      {state === 'loading' && <p role="status">Loading availability…</p>}
      {state === 'error' && (
        <div role="alert" className="banner failure">
          Availability could not be loaded.{' '}
          <button
            type="button"
            onClick={() => {
              setState('loading')
              setAttempt((n) => n + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {state === 'unsupported' && (
        <p role="alert" className="banner failure">
          {UNSUPPORTED_MESSAGE}
        </p>
      )}

      {state === 'ready' && availability && (
        <>
          <p className="muted" data-testid="time-zone">
            Time zone: <strong>{availability.timeZone}</strong>
          </p>

          <section className="card" aria-labelledby="view-weekly-hours-heading">
            <h2 id="view-weekly-hours-heading">Weekly hours</h2>
            <p className="muted">The hours you are generally available each week.</p>
            <ul className="weekly-list">
              {availability.weeklyHours.map((d) => (
                <li key={d.day} className="read-only-row">
                  <span className="day-name">{DAY_LABELS[d.day]}</span>
                  {d.enabled ? (
                    <span>{formatRange(d.start, d.end)}</span>
                  ) : (
                    <span className="unavailable">Unavailable</span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="card" aria-labelledby="view-date-specific-hours-heading">
            <h2 id="view-date-specific-hours-heading">Date-Specific Hours</h2>
            <p className="muted">
              Hours for a date replace your weekly hours for that weekday on that date only.
            </p>
            <DateSpecificList availability={availability} todayYmd={todayYmd} />
          </section>

          <section className="card" aria-labelledby="view-next-days-heading">
            <h2 id="view-next-days-heading">Next 14 days</h2>
            <p className="muted">
              The hours that apply each day. Highlighted days use Date-Specific Hours.
            </p>
            <ul className="upcoming-list">
              {Array.from({ length: UPCOMING_DAYS }, (_, i) =>
                effectiveDay(availability, addDays(today, i)),
              ).map((d) => (
                <li
                  key={toYmd(d.date)}
                  className={`upcoming-row${d.override ? ' override' : ''}`}
                  data-date-specific={d.override ? 'true' : undefined}
                >
                  <span className="when">{formatDay(d.date)}</span>
                  {d.hours ? (
                    <span>{formatRange(d.hours.start, d.hours.end)}</span>
                  ) : (
                    <span className="unavailable">Unavailable</span>
                  )}
                  {d.override && <span className="badge">Date-specific</span>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {/* Meeting times load on their own, so they show even when the hours cannot be displayed. */}
      {(state === 'ready' || state === 'unsupported') && <MeetingTimes refreshKey={0} />}
    </main>
  )
}

/** Upcoming Date-Specific Hours (today onward), each saying which weekly hours it replaces. */
function DateSpecificList({ availability, todayYmd }: { availability: Availability; todayYmd: string }) {
  const upcoming = availability.dateSpecificHours
    .filter((e) => e.date >= todayYmd)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (upcoming.length === 0) return <p className="empty-state">No date-specific hours.</p>

  return (
    <ul className="weekly-list">
      {upcoming.map((e) => {
        const date = parseYmd(e.date)
        const weekly = effectiveDay(availability, date).weekly
        return (
          <li key={e.date} className="read-only-row">
            <span className="day-name">{formatDay(date)}</span>
            <span>{formatRange(e.start, e.end)}</span>
            <span className="override-note">
              Replaces your {DAY_LABELS[dayOf(date)]} weekly hours
              {weekly ? ` (${formatRange(weekly.start, weekly.end)})` : ' (unavailable)'} on this date.
            </span>
          </li>
        )
      })}
    </ul>
  )
}
