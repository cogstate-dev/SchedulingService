import type { TimeOfDay, WeeklyHoursDay } from './types'
import { TIME_STEP_MINUTES } from './timeRange'
import { DAY_LABELS } from './weeklyHoursRules'
import type { WeeklyHoursErrors } from './weeklyHoursRules'

interface Props {
  days: WeeklyHoursDay[]
  errors: WeeklyHoursErrors
  disabled?: boolean
  onToggle: (day: WeeklyHoursDay['day'], enabled: boolean) => void
  onTimeChange: (
    day: WeeklyHoursDay['day'],
    rangeIndex: number,
    field: 'start' | 'end',
    value: TimeOfDay,
  ) => void
  onAddRange: (day: WeeklyHoursDay['day']) => void
  onRemoveRange: (day: WeeklyHoursDay['day'], rangeIndex: number) => void
}

export function WeeklyHours({
  days,
  errors,
  disabled,
  onToggle,
  onTimeChange,
  onAddRange,
  onRemoveRange,
}: Props) {
  return (
    <section className="card" aria-labelledby="weekly-hours-heading">
      <h2 id="weekly-hours-heading">Weekly hours</h2>
      <p className="muted">Set the hours you are generally available each week.</p>
      <ul className="weekly-list">
        {days.map((d) => {
          const label = DAY_LABELS[d.day]
          // A day with one range keeps the plain names ("Monday start time"); with several,
          // each range gets its own ("Monday range 2 start time").
          const several = d.ranges.length > 1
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
                <div className="ranges">
                  {d.ranges.map((range, i) => {
                    const error = errors[d.day]?.[i]
                    const errorId = `${d.day}-range-${i + 1}-error`
                    const name = several ? `${label} range ${i + 1}` : label
                    return (
                      <div key={i} className="range">
                        <div className="times">
                          <input
                            type="time"
                            value={range.start}
                            step={TIME_STEP_MINUTES * 60}
                            disabled={disabled}
                            aria-label={`${name} start time`}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            onChange={(e) => onTimeChange(d.day, i, 'start', e.target.value)}
                          />
                          <span aria-hidden="true">–</span>
                          <input
                            type="time"
                            value={range.end}
                            step={TIME_STEP_MINUTES * 60}
                            disabled={disabled}
                            aria-label={`${name} end time`}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            onChange={(e) => onTimeChange(d.day, i, 'end', e.target.value)}
                          />
                          {several && (
                            <button
                              type="button"
                              className="icon-button"
                              disabled={disabled}
                              aria-label={`Remove ${label} range ${i + 1}`}
                              onClick={() => onRemoveRange(d.day, i)}
                            >
                              <span aria-hidden="true">×</span>
                            </button>
                          )}
                        </div>
                        {error && (
                          <p id={errorId} className="field-error">
                            {error}
                          </p>
                        )}
                      </div>
                    )
                  })}
                  <button
                    type="button"
                    className="icon-button"
                    disabled={disabled}
                    aria-label={`Add time range to ${label}`}
                    onClick={() => onAddRange(d.day)}
                  >
                    <span aria-hidden="true">+</span>
                  </button>
                </div>
              ) : (
                <span className="unavailable">Unavailable</span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
