import { useEffect, useState } from 'react'
import { useAvailabilityClient } from './clientContext'
import type { MeetingTime } from './types'

type Outcome = { error: true } | { error: false; times: MeetingTime[] }
type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; times: MeetingTime[] }

interface Props {
  /** Changing this value fetches the slots again (for example after a save). */
  refreshKey: number
}

function groupByDate(times: MeetingTime[]): [string, MeetingTime[]][] {
  const groups = new Map<string, MeetingTime[]>()
  for (const slot of [...times].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))) {
    groups.set(slot.date, [...(groups.get(slot.date) ?? []), slot])
  }
  return [...groups]
}

/** "2026-12-21" as a readable date; the date is parsed as a calendar date, not an instant. */
function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return date
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(y, m - 1, d))
}

/** "14:30" as a readable time such as "2:30 PM". */
function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number)
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return time
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, h, m),
  )
}

export function MeetingTimes({ refreshKey }: Props) {
  const client = useAvailabilityClient()
  const [attempt, setAttempt] = useState(0)
  // The outcome is tagged with the request it answers, so a newer request
  // (refresh or retry) reads as loading until its own outcome arrives.
  const request = `${refreshKey}:${attempt}`
  const [settled, setSettled] = useState<{ request: string; outcome: Outcome } | null>(null)

  useEffect(() => {
    let cancelled = false
    client.getMeetingTimes().then(
      (times) => {
        if (!cancelled) setSettled({ request, outcome: { error: false, times } })
      },
      () => {
        if (!cancelled) setSettled({ request, outcome: { error: true } })
      },
    )
    return () => {
      cancelled = true
    }
  }, [client, request])

  const state: State =
    settled?.request !== request
      ? { status: 'loading' }
      : settled.outcome.error
        ? { status: 'error' }
        : { status: 'ready', times: settled.outcome.times }

  return (
    <section className="card" aria-labelledby="meeting-times-heading">
      <h2 id="meeting-times-heading">Available Meeting Times</h2>
      {state.status === 'loading' && <p role="status">Loading available meeting times…</p>}
      {state.status === 'error' && (
        <div role="alert" className="banner failure">
          Available meeting times could not be loaded.{' '}
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}
      {state.status === 'ready' &&
        (state.times.length === 0 ? (
          <p className="empty-state">No available meeting times.</p>
        ) : (
          groupByDate(state.times).map(([date, slots]) => (
            <div key={date} className="meeting-times-day" role="group" aria-label={formatDate(date)}>
              <h3>{formatDate(date)}</h3>
              <ul className="meeting-slots">
                {slots.map((slot) => (
                  <li key={slot.start} className="meeting-slot">
                    {formatTime(slot.start)} – {formatTime(slot.end)}
                  </li>
                ))}
              </ul>
            </div>
          ))
        ))}
    </section>
  )
}
