import type { Availability, MeetingTime } from './types'

/**
 * The only way UI components reach availability data. The app wires in a
 * mock today; a SchedulingService-backed client can replace it without any
 * change to the components.
 *
 * TODO(integration): the API contract, which system holds the master copy of
 * availability, the clinician-to-Calendly mapping and time-zone handling are
 * undecided. The shapes below are UI-oriented and deliberately minimal. */
export interface AvailabilityClient {
  loadAvailability(): Promise<Availability>
  /** Sends the full availability; rejects when the save fails. */
  saveAvailability(availability: Availability): Promise<void>
  /** The Available Meeting Times slots; computed by the backend, never by the UI. */
  getMeetingTimes(): Promise<MeetingTime[]>
}
