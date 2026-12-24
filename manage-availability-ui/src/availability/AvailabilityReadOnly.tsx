import { useState } from 'react'
import type { Availability } from './types'
import {
  dayOf,
  effectiveDay,
  formatDay,
  parseYmd,
  toYmd,
} from './viewAvailabilityDates'
import { formatRange, formatRanges, sortRanges } from './timeRange'
import { DAY_LABELS } from './weeklyHoursRules'

/**
 * The read-only rendering of an availability: Weekly Hours and upcoming
 * Date-Specific Hours as plain text, with no inputs.
 */
export function AvailabilityReadOnly({ availability }: { availability: Availability }) {
  // "Today" is fixed when the view is shown; entering and leaving edit mode refreshes it.
  const [today] = useState(() => new Date())
  const todayYmd = toYmd(today)

  return (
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
                <span className="range-list">
                  {sortRanges(d.ranges).map((r) => (
                    <span key={`${r.start}-${r.end}`}>{formatRange(r.start, r.end)}</span>
                  ))}
                </span>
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
    </>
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
              {weekly.length > 0 ? ` (${formatRanges(weekly)})` : ' (unavailable)'} on this date.
            </span>
          </li>
        )
      })}
    </ul>
  )
}
