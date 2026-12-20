import type { TimeOfDay, WeeklyHoursDay } from './types'
import { DAY_LABELS, TIME_STEP_MINUTES } from './weeklyHoursRules'
import type { WeeklyHoursErrors } from './weeklyHoursRules'

interface Props {
  days: WeeklyHoursDay[]
  errors: WeeklyHoursErrors
  disabled?: boolean
  onToggle: (day: WeeklyHoursDay['day'], enabled: boolean) => void
  onTimeChange: (
    day: WeeklyHoursDay['day'],
    field: 'start' | 'end',
    value: TimeOfDay,
  ) => void
}

export function WeeklyHours({ days, errors, disabled, onToggle, onTimeChange }: Props) {
  return (
    <section className="card" aria-labelledby="weekly-hours-heading">
      <h2 id="weekly-hours-heading">Weekly hours</h2>
      <p className="muted">Set the hours you are generally available each week.</p>      <ul className="weekly-list">
        {days.map((d) => {
          const label = DAY_LABELS[d.day]
          const error = errors[d.day]
          const errorId = `${d.day}-error`
          return (
            <li key={d.day} className="weekly-row">
              <label className="day-toggle">
                <input
                  type="checkbox"
                  role="switch"
                  checked={d.enabled}
                  disabled={disabled}
                  aria-label={label}
                  onChange={(e) => onToggle(d.day, e.target.checked)}
                />
                <span className="day-name" aria-hidden="true">
                  {label}
                </span>
              </label>
              {d.enabled ? (
                <div className="times">
                  <input
                    type="time"
                    value={d.start}
                    step={TIME_STEP_MINUTES * 60}
                    disabled={disabled}
                    aria-label={`${label} start time`}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(e) => onTimeChange(d.day, 'start', e.target.value)}
                  />
                  <span aria-hidden="true">–</span>
                  <input
                    type="time"
                    value={d.end}
                    step={TIME_STEP_MINUTES * 60}
                    disabled={disabled}
                    aria-label={`${label} end time`}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(e) => onTimeChange(d.day, 'end', e.target.value)}
                  />
                </div>
              ) : (
                <span className="unavailable">Unavailable</span>
              )}
              {error && (
                <p id={errorId} className="field-error">
                  {error}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
