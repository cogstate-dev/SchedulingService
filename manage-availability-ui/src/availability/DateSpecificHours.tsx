import type { TimeOfDay } from './types'
import { sortByDate, weekdayOf } from './dateSpecificHoursRules'
import type { DateSpecificHoursDraft, DateSpecificHoursErrors } from './dateSpecificHoursRules'
import { TIME_STEP_MINUTES } from './weeklyHoursRules'

interface Props {
  entries: DateSpecificHoursDraft[]
  errors: DateSpecificHoursErrors
  disabled?: boolean
  onAdd: () => void
  onChange: (id: string, field: 'date' | 'start' | 'end', value: string) => void
  onRemove: (id: string) => void
}

export function DateSpecificHours({ entries, errors, disabled, onAdd, onChange, onRemove }: Props) {
  const sorted = sortByDate(entries)
  return (
    <section className="card" aria-labelledby="date-specific-hours-heading">
      <div className="card-header">
        <h2 id="date-specific-hours-heading">Date-Specific Hours</h2>
        <button type="button" onClick={onAdd} disabled={disabled}>
          Add date-specific hours
        </button>
      </div>
      <p className="muted">
        Hours for a date replace your weekly hours for that weekday on that date only.
      </p>
      {sorted.length === 0 ? (
        <p className="empty-state">No date-specific hours yet.</p>
      ) : (
        <ul className="weekly-list">
          {sorted.map((entry) => {
            const error = errors[entry.id]
            const weekday = weekdayOf(entry.date)
            const label = entry.date ? `date ${entry.date}` : 'new date'
            const dateErrorId = `${entry.id}-date-error`
            const timesErrorId = `${entry.id}-times-error`
            return (
              <li key={entry.id} className="weekly-row" aria-label={`Date-specific hours for ${label}`}>
                <div className="date-field">
                  <input
                    type="date"
                    value={entry.date}
                    disabled={disabled}
                    aria-label={`Date for ${label}`}
                    aria-invalid={error?.date ? true : undefined}
                    aria-describedby={error?.date ? dateErrorId : undefined}
                    onChange={(e) => onChange(entry.id, 'date', e.target.value)}
                  />
                </div>
                <div className="times">
                  <TimeInput
                    value={entry.start}
                    label={`Start time for ${label}`}
                    disabled={disabled}
                    invalid={!!error?.times}
                    describedBy={error?.times ? timesErrorId : undefined}
                    onChange={(v) => onChange(entry.id, 'start', v)}
                  />
                  <span aria-hidden="true">–</span>
                  <TimeInput
                    value={entry.end}
                    label={`End time for ${label}`}
                    disabled={disabled}
                    invalid={!!error?.times}
                    describedBy={error?.times ? timesErrorId : undefined}
                    onChange={(v) => onChange(entry.id, 'end', v)}
                  />
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Remove ${label}`}
                  onClick={() => onRemove(entry.id)}
                >
                  Remove
                </button>
                {weekday && !error?.date && (
                  <p className="override-note">Replaces your {weekday} weekly hours on this date.</p>
                )}
                {error?.date && (
                  <p id={dateErrorId} className="field-error">
                    {error.date}
                  </p>
                )}
                {error?.times && (
                  <p id={timesErrorId} className="field-error">
                    {error.times}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function TimeInput(props: {
  value: TimeOfDay
  label: string
  disabled?: boolean
  invalid: boolean
  describedBy?: string
  onChange: (value: TimeOfDay) => void
}) {
  return (
    <input
      type="time"
      value={props.value}
      step={TIME_STEP_MINUTES * 60}
      disabled={props.disabled}
      aria-label={props.label}
      aria-invalid={props.invalid ? true : undefined}
      aria-describedby={props.describedBy}
      onChange={(e) => props.onChange(e.target.value)}
    />
  )
}
