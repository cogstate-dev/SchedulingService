import { useEffect, useState } from 'react'
import { UnsupportedScheduleError } from './availabilityErrors'
import { AvailabilityEditor } from './AvailabilityEditor'
import { AvailabilityReadOnly } from './AvailabilityReadOnly'
import { useAvailabilityClient } from './clientContext'
import { saveSuccessMessage } from './saveMessage'
import type { Availability } from './types'
import './ManageAvailability.css'
import './ViewAvailability.css'

type LoadState = 'loading' | 'ready' | 'error' | 'unsupported'

const UNSUPPORTED_MESSAGE = "This schedule uses hours this screen can't show. Manage it in Calendly."

/** Sorted by date and without local ids, the shape the client is sent, so it compares equal to a saved one. */
function normalize(availability: Availability): Availability {
  return {
    ...availability,
    dateSpecificHours: [...availability.dateSpecificHours]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, start, end }) => ({ date, start, end })),
  }
}

/**
 * The Availability screen: the Clinician's Weekly Hours and Date-Specific Hours
 * read-only by default, with "Edit availability" turning the same controls on
 * in place (Save and Cancel). Cancel discards edits; a successful Save returns
 * to the read-only view showing the saved hours.
 */
export function AvailabilityScreen() {
  const client = useAvailabilityClient()
  // The availability last loaded or last saved: what the view shows and an edit starts from.
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [state, setState] = useState<LoadState>('loading')
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    client.loadAvailability().then(
      (loaded) => {
        if (cancelled) return
        setAvailability(normalize(loaded))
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

  if (editing && availability) {
    return (
      <AvailabilityEditor
        initial={availability}
        onCancel={() => setEditing(false)}
        onSaved={(saved) => {
          setSuccessMessage(saveSuccessMessage(availability, saved))
          setAvailability(saved)
          setEditing(false)
        }}
      />
    )
  }

  return (
    <main className="manage-availability">
      <header className="page-header">
        <h1>Availability</h1>
        {state === 'ready' && (
          <button
            type="button"
            onClick={() => {
              setSuccessMessage(null)
              setEditing(true)
            }}
          >
            Edit availability
          </button>
        )}
      </header>

      <div aria-live="polite">
        {successMessage && (
          <p role="status" className="banner success">
            {successMessage}
          </p>
        )}
      </div>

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
      {state === 'ready' && availability && <AvailabilityReadOnly availability={availability} />}
    </main>
  )
}
