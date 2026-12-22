import { useMemo, useReducer, useState } from 'react'
import { useAvailabilityClient } from './clientContext'
import type { Availability, Day, TimeOfDay } from './types'
import { DateSpecificHours } from './DateSpecificHours'
import {
  DEFAULT_END,
  DEFAULT_START,
  sortByDate,
  validateDateSpecificHours,
} from './dateSpecificHoursRules'
import type { DateSpecificHoursDraft } from './dateSpecificHoursRules'
import { WeeklyHours } from './WeeklyHours'
import { validateWeeklyHours } from './weeklyHoursRules'
import './ManageAvailability.css'

/** Form state: the availability with local ids on its date-specific entries. */
interface Draft extends Omit<Availability, 'dateSpecificHours'> {
  dateSpecificHours: DateSpecificHoursDraft[]
}

let nextEntryId = 0
const newEntryId = () => `date-entry-${++nextEntryId}`

function toDraft(availability: Availability): Draft {
  return {
    ...availability,
    dateSpecificHours: availability.dateSpecificHours.map((e) => ({ ...e, id: newEntryId() })),
  }
}

/** The payload for the client: sorted by date, without local ids. */
function toAvailability(draft: Draft): Availability {
  return {
    ...draft,
    dateSpecificHours: sortByDate(draft.dateSpecificHours).map(({ date, start, end }) => ({
      date,
      start,
      end,
    })),
  }
}

type Action =
  | { type: 'add-date' }
  | { type: 'change-date'; id: string; field: 'date' | 'start' | 'end'; value: string }
  | { type: 'remove-date'; id: string }
  | { type: 'toggle'; day: Day; enabled: boolean }
  | { type: 'time'; day: Day; field: 'start' | 'end'; value: TimeOfDay }

function reducer(state: Draft, action: Action): Draft {
  if (action.type === 'add-date') {
    return {
      ...state,
      dateSpecificHours: [
        ...state.dateSpecificHours,
        { id: newEntryId(), date: '', start: DEFAULT_START, end: DEFAULT_END },
      ],
    }
  }
  if (action.type === 'change-date') {
    return {
      ...state,
      dateSpecificHours: state.dateSpecificHours.map((e) =>
        e.id === action.id ? { ...e, [action.field]: action.value } : e,
      ),
    }
  }
  if (action.type === 'remove-date') {
    return {
      ...state,
      dateSpecificHours: state.dateSpecificHours.filter((e) => e.id !== action.id),
    }
  }
  return {
    ...state,
    weeklyHours: state.weeklyHours.map((d) => {
      if (d.day !== action.day) return d
      return action.type === 'toggle'
        ? { ...d, enabled: action.enabled }
        : { ...d, [action.field]: action.value }
    }),
  }
}

type SaveState = 'idle' | 'saving' | 'error'

interface Props {
  /** The availability last loaded or saved: what the form starts from. */
  initial: Availability
  /** Called with the saved availability once the client has saved it. */
  onSaved: (saved: Availability) => void
  /** Called when the Clinician cancels; unsaved edits are discarded. */
  onCancel: () => void
}

/**
 * The edit mode of the Availability screen: the Weekly Hours and Date-Specific
 * Hours controls with Save and Cancel. It starts from `initial` and keeps its
 * edits until the screen unmounts it after a save or a cancel.
 */
export function AvailabilityEditor({ initial, onSaved, onCancel }: Props) {
  const client = useAvailabilityClient()
  const [draft, dispatch] = useReducer(reducer, initial, toDraft)
  const [saveState, setSaveState] = useState<SaveState>('idle')

  const errors = useMemo(() => validateWeeklyHours(draft.weeklyHours), [draft])
  const dateErrors = useMemo(() => validateDateSpecificHours(draft.dateSpecificHours), [draft])
  const hasErrors = Object.keys(errors).length > 0 || Object.keys(dateErrors).length > 0
  const saving = saveState === 'saving'

  async function save() {
    if (hasErrors) return
    setSaveState('saving')
    const toSave = toAvailability(draft)
    try {
      await client.saveAvailability(toSave)
    } catch {
      setSaveState('error')
      return
    }
    onSaved(toSave)
  }

  function edit(action: Action) {
    setSaveState('idle')
    dispatch(action)
  }

  return (
    <main className="manage-availability">
      <header className="page-header">
        <h1>Availability</h1>
        <div className="header-actions">
          <button type="button" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={save} disabled={hasErrors || saving}>
            {saving ? 'Saving…' : 'Save Availability'}
          </button>
        </div>
      </header>

      <div aria-live="polite">
        {saveState === 'error' && (
          <p role="alert" className="banner failure">
            Availability could not be saved. Please try again.
          </p>
        )}
      </div>
      {hasErrors && <p className="muted">Fix the highlighted hours to save.</p>}

      <p className="muted" data-testid="time-zone">
        Time zone: <strong>{draft.timeZone}</strong>
      </p>
      <WeeklyHours
        days={draft.weeklyHours}
        errors={errors}
        disabled={saving}
        onToggle={(day, enabled) => edit({ type: 'toggle', day, enabled })}
        onTimeChange={(day, field, value) => edit({ type: 'time', day, field, value })}
      />
      <DateSpecificHours
        entries={draft.dateSpecificHours}
        errors={dateErrors}
        disabled={saving}
        onAdd={() => edit({ type: 'add-date' })}
        onChange={(id, field, value) => edit({ type: 'change-date', id, field, value })}
        onRemove={(id) => edit({ type: 'remove-date', id })}
      />
    </main>
  )
}
