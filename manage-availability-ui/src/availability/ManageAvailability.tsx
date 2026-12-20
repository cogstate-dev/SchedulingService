import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { UnsupportedScheduleError } from './availabilityErrors'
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
import { MeetingTimes } from './MeetingTimes'
import { WeeklyHours } from './WeeklyHours'
import { saveSuccessMessage } from './saveMessage'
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
  | { type: 'loaded'; availability: Availability }
  | { type: 'add-date' }
  | { type: 'change-date'; id: string; field: 'date' | 'start' | 'end'; value: string }
  | { type: 'remove-date'; id: string }
  | { type: 'toggle'; day: Day; enabled: boolean }
  | { type: 'time'; day: Day; field: 'start' | 'end'; value: TimeOfDay }

function reducer(state: Draft | null, action: Action): Draft | null {
  if (action.type === 'loaded') return toDraft(action.availability)
  if (!state) return state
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

type LoadState = 'loading' | 'ready' | 'error' | 'unsupported'
type SaveState = 'idle' | 'saving' | 'success' | 'error'

interface Props {
  /** Goes to the read-only View Availability screen; the link shows only when given. */
  onView?: () => void
}

export function ManageAvailability({ onView }: Props = {}) {
  const client = useAvailabilityClient()
  const [draft, dispatch] = useReducer(reducer, null)
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [loadAttempt, setLoadAttempt] = useState(0)
  // Bumped after each successful save so Available Meeting Times refetches.
  const [meetingTimesRefresh, setMeetingTimesRefresh] = useState(0)
  // The availability last loaded or last saved; the success message names what differs from it.
  const baseline = useRef<Availability | null>(null)
  const [successMessage, setSuccessMessage] = useState('Availability saved.')

  useEffect(() => {
    let cancelled = false
    client.loadAvailability().then(
      (availability) => {
        if (cancelled) return
        baseline.current = toAvailability(toDraft(availability))
        dispatch({ type: 'loaded', availability })
        setLoadState('ready')
      },
      (error: unknown) => {
        if (cancelled) return
        setLoadState(error instanceof UnsupportedScheduleError ? 'unsupported' : 'error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [client, loadAttempt])

  const errors = useMemo(
    () => (draft ? validateWeeklyHours(draft.weeklyHours) : {}),
    [draft],
  )
  const dateErrors = useMemo(
    () => (draft ? validateDateSpecificHours(draft.dateSpecificHours) : {}),
    [draft],
  )
  const hasErrors =
    Object.keys(errors).length > 0 || Object.keys(dateErrors).length > 0

  async function save() {
    if (!draft || hasErrors) return
    setSaveState('saving')
    try {
      const toSave = toAvailability(draft)
      await client.saveAvailability(toSave)
      setSuccessMessage(
        baseline.current ? saveSuccessMessage(baseline.current, toSave) : 'Availability saved.',
      )
      baseline.current = toSave
      setSaveState('success')
      setMeetingTimesRefresh((n) => n + 1)
    } catch {
      setSaveState('error')
    }
  }

  return (
    <main className="manage-availability">
      <header className="page-header">
        <h1>Manage Availability</h1>
        {loadState !== 'unsupported' && (
          <button
            type="button"
            className="primary"
            onClick={save}
            disabled={loadState !== 'ready' || hasErrors || saveState === 'saving'}
          >
            {saveState === 'saving' ? 'Saving…' : 'Save Availability'}
          </button>
        )}
      </header>
      {onView && (
        <p className="muted">
          <button type="button" className="link-button" onClick={onView}>
            View availability
          </button>
        </p>
      )}

      <div aria-live="polite">
        {saveState === 'success' && (
          <p role="status" className="banner success">
            {successMessage}
          </p>
        )}
        {saveState === 'error' && (
          <p role="alert" className="banner failure">
            Availability could not be saved. Please try again.
          </p>
        )}
      </div>
      {hasErrors && loadState === 'ready' && (
        <p className="muted">Fix the highlighted hours to save.</p>
      )}

      {loadState === 'loading' && <p role="status">Loading availability…</p>}
      {loadState === 'error' && (
        <div role="alert" className="banner failure">
          Availability could not be loaded.{' '}
          <button type="button" onClick={() => {
              setLoadState('loading')
              setLoadAttempt((n) => n + 1)
            }}>
            Retry
          </button>
        </div>
      )}
      {loadState === 'unsupported' && (
        <p role="alert" className="banner failure">
          This schedule uses hours this screen can't show. Manage it in Calendly.
        </p>
      )}
      {loadState === 'ready' && draft && (
        <>
        <p className="muted" data-testid="time-zone">
          Time zone: <strong>{draft.timeZone}</strong>
        </p>
        <WeeklyHours
          days={draft.weeklyHours}
          errors={errors}
          disabled={saveState === 'saving'}
          onToggle={(day, enabled) => {
            setSaveState('idle')
            dispatch({ type: 'toggle', day, enabled })
          }}
          onTimeChange={(day, field, value) => {
            setSaveState('idle')
            dispatch({ type: 'time', day, field, value })
          }}
        />
        <DateSpecificHours
          entries={draft.dateSpecificHours}
          errors={dateErrors}
          disabled={saveState === 'saving'}
          onAdd={() => {
            setSaveState('idle')
            dispatch({ type: 'add-date' })
          }}
          onChange={(id, field, value) => {
            setSaveState('idle')
            dispatch({ type: 'change-date', id, field, value })
          }}
          onRemove={(id) => {
            setSaveState('idle')
            dispatch({ type: 'remove-date', id })
          }}
        />
        <MeetingTimes refreshKey={meetingTimesRefresh} />
        </>
      )}
    </main>
  )
}
