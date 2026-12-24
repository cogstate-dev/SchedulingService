import { useEffect, useState } from 'react'
import { useAvailabilityClient } from '../../../../../../manage-availability-ui/src/availability/clientContext'
import { MeetingTimes } from '../../../../../../manage-availability-ui/src/availability/MeetingTimes'
import { DAY_LABELS } from '../../../../../../manage-availability-ui/src/availability/weeklyHoursRules'
import type { Availability } from '../../../../../../manage-availability-ui/src/availability/types'
import { addDays, effectiveDay, formatDay, formatRange, parseYmd, toYmd } from './dates'
import './ViewAvailability.css'

type LoadState = 'loading' | 'ready' | 'error'

/**
 * Read-only View Availability. Same data path as Manage Availability
 * (loadAvailability + MeetingTimes), same card layout, same loading/error
 * wording; no inputs, no Save. The only action is "Edit availability".
 */
export function ViewAvailability({ onEdit }: { onEdit: () => void }) {
  const client = useAvailabilityClient()
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [state, setState] = useState<LoadState>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    client.loadAvailability().then(
      (a) => {
        if (cancelled) return
        setAvailability(a)
        setState('ready')
      },
      () => {
        if (!cancelled) setState('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [client, attempt])

  const today = new Date()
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

      {state === 'ready' && availability && (
        <>
          <p className="muted">
            Time zone: <strong>{availability.timeZone}</strong>
          </p>

          <section className="card" aria-labelledby="v-weekly">
            <h2 id="v-weekly">Weekly hours</h2>
            <p className="muted">The hours you are generally available each week.</p>
            <ul className="weekly-list">
              {availability.weeklyHours.map((d) => (
                <li key={d.day} className="read-only-row">
                  <span className="day-name">{DAY_LABELS[d.day]}</span>
                  {d.enabled ? <span>{formatRange(d.start, d.end)}</span> : <span className="unavailable">Unavailable</span>}
                </li>
              ))}
            </ul>
          </section>

          <section className="card" aria-labelledby="v-date">
            <h2 id="v-date">Date-Specific Hours</h2>
            <p className="muted">Hours for a date replace your weekly hours for that weekday on that date only.</p>
            {(() => {
              const upcoming = availability.dateSpecificHours.filter((e) => e.date >= todayYmd).sort((a, b) => a.date.localeCompare(b.date))
              if (upcoming.length === 0) return <p className="empty-state">No date-specific hours.</p>
              return (
                <ul className="weekly-list">
                  {upcoming.map((e) => {
                    const day = effectiveDay(availability, parseYmd(e.date))
                    return (
                      <li key={e.date} className="read-only-row">
                        <span className="day-name">{formatDay(parseYmd(e.date))}</span>
                        <span>{formatRange(e.start, e.end)}</span>
                        <span className="override-note">
                          Replaces your {DAY_LABELS[(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'] as const)[(parseYmd(e.date).getDay() + 6) % 7]]} weekly hours
                          {day.weekly ? ` (${formatRange(day.weekly.start, day.weekly.end)})` : ' (unavailable)'} on this date.
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )
            })()}
          </section>

          <section className="card" aria-labelledby="v-next">
            <h2 id="v-next">Next 14 days</h2>
            <p className="muted">The hours that apply each day. Highlighted days use Date-Specific Hours.</p>
            <ul className="upcoming-list">
              {Array.from({ length: 14 }, (_, i) => effectiveDay(availability, addDays(today, i))).map((d) => (
                <li key={toYmd(d.date)} className={`upcoming-row${d.override ? ' override' : ''}`}>
                  <span className="when">{formatDay(d.date)}</span>
                  {d.hours ? <span>{formatRange(d.hours.start, d.hours.end)}</span> : <span className="unavailable">Unavailable</span>}
                  {d.override && <span className="badge">Date-specific</span>}
                </li>
              ))}
            </ul>
          </section>

          <div>
            <MeetingTimes refreshKey={0} />
          </div>
        </>
      )}
    </main>
  )
}
