import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { ApiError, UnsupportedScheduleError } from './availabilityErrors'
import { createMockAvailabilityClient } from './mockAvailabilityClient'
import { DAYS } from './types'
import type { Availability, DateSpecificHoursEntry } from './types'
import { ViewAvailability } from './ViewAvailability'
import { addDays, dayOf, formatDay, toYmd } from './viewAvailabilityDates'
import { DAY_LABELS } from './weeklyHoursRules'

const UNSUPPORTED = "This schedule uses hours this screen can't show. Manage it in Calendly."

/** Monday to Saturday 9:00-17:00, Sunday unavailable. */
function availabilityWith(dateSpecificHours: DateSpecificHoursEntry[] = []): Availability {
  return {
    timeZone: 'America/New_York',
    weeklyHours: DAYS.map((day) => ({ day, enabled: day !== 'sunday', start: '09:00', end: '17:00' })),
    dateSpecificHours,
  }
}

function setup(availability: Availability = availabilityWith(), options: Parameters<typeof createMockAvailabilityClient>[0] = {}) {
  const client = createMockAvailabilityClient({ latencyMs: 0, ...options })
  vi.spyOn(client, 'loadAvailability').mockResolvedValue(availability)
  const onEdit = vi.fn()
  render(
    <AvailabilityClientProvider client={client}>
      <ViewAvailability onEdit={onEdit} />
    </AvailabilityClientProvider>,
  )
  return { client, onEdit, user: userEvent.setup() }
}

const region = (name: string) => screen.getByRole('region', { name })
const ready = () => screen.findByTestId('time-zone')

/** A date within the next 14 days, on a Sunday or not. */
function upcomingDate(sunday: boolean, from = 1): Date {
  for (let i = from; i < from + 7; i++) {
    const d = addDays(new Date(), i)
    if ((dayOf(d) === 'sunday') === sunday) return d
  }
  throw new Error('unreachable')
}

describe('View Availability – content', () => {
  it('shows the time zone and the Weekly Hours Monday to Sunday as plain text', async () => {
    setup()
    await ready()
    expect(screen.getByTestId('time-zone')).toHaveTextContent('Time zone: America/New_York')

    const rows = within(region('Weekly hours')).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Monday9:00\sAM\s–\s5:00\sPM$/),
      expect.stringMatching(/^Tuesday9:00\sAM\s–\s5:00\sPM$/),
      expect.stringMatching(/^Wednesday9:00\sAM\s–\s5:00\sPM$/),
      expect.stringMatching(/^Thursday9:00\sAM\s–\s5:00\sPM$/),
      expect.stringMatching(/^Friday9:00\sAM\s–\s5:00\sPM$/),
      expect.stringMatching(/^Saturday9:00\sAM\s–\s5:00\sPM$/),
      'SundayUnavailable',
    ])
  })

  it('is read-only: no inputs and no Save Availability', async () => {
    setup()
    await ready()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(document.querySelector('input, select, textarea')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save Availability' })).not.toBeInTheDocument()
  })

  it('says which weekly hours each upcoming Date-Specific Hours entry replaces, sorted by date, without past dates', async () => {
    const weekday = upcomingDate(false)
    const sunday = upcomingDate(true)
    const later = addDays(new Date(), 40)
    const yesterday = addDays(new Date(), -1)
    setup(
      availabilityWith([
        { date: toYmd(later), start: '08:00', end: '12:00' },
        { date: toYmd(yesterday), start: '08:00', end: '12:00' },
        { date: toYmd(sunday), start: '10:00', end: '14:00' },
        { date: toYmd(weekday), start: '10:00', end: '12:00' },
      ]),
    )
    await ready()

    const rows = within(region('Date-Specific Hours')).getAllByRole('listitem')
    const expected = [weekday, sunday, later].sort((a, b) => toYmd(a).localeCompare(toYmd(b)))
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => within(r).getByText(formatDay(expected[rows.indexOf(r)])).textContent)).toEqual(
      expected.map((d) => formatDay(d)),
    )

    const rowFor = (d: Date) => rows[expected.indexOf(d)]
    expect(rowFor(weekday)).toHaveTextContent(/10:00\sAM\s–\s12:00\sPM/)
    expect(rowFor(weekday)).toHaveTextContent(
      new RegExp(`Replaces your ${DAY_LABELS[dayOf(weekday)]} weekly hours \\(9:00\\sAM\\s–\\s5:00\\sPM\\) on this date\\.`),
    )
    expect(rowFor(sunday)).toHaveTextContent('Replaces your Sunday weekly hours (unavailable) on this date.')
    expect(screen.queryByText(formatDay(yesterday), { selector: '.day-name' })).not.toBeInTheDocument()
  })

  it('says there are no date-specific hours when there are none', async () => {
    setup()
    await ready()
    expect(within(region('Date-Specific Hours')).getByText('No date-specific hours.')).toBeInTheDocument()
  })

  it('treats only past Date-Specific Hours as none', async () => {
    setup(availabilityWith([{ date: toYmd(addDays(new Date(), -3)), start: '08:00', end: '12:00' }]))
    await ready()
    expect(within(region('Date-Specific Hours')).getByText('No date-specific hours.')).toBeInTheDocument()
  })

  it('lists the next 14 days from today with the hours that apply and highlights date-specific days', async () => {
    const sunday = upcomingDate(true, 2)
    const weekday = upcomingDate(false, 1)
    setup(
      availabilityWith([
        { date: toYmd(weekday), start: '10:00', end: '12:00' },
        { date: toYmd(sunday), start: '13:00', end: '15:00' },
        { date: toYmd(addDays(new Date(), 14)), start: '10:00', end: '12:00' },
      ]),
    )
    await ready()

    const rows = within(region('Next 14 days')).getAllByRole('listitem')
    expect(rows).toHaveLength(14)
    rows.forEach((row, i) => {
      const date = addDays(new Date(), i)
      expect(row).toHaveTextContent(formatDay(date))
      const isOverride = [toYmd(weekday), toYmd(sunday)].includes(toYmd(date))
      expect(row.hasAttribute('data-date-specific')).toBe(isOverride)
      if (isOverride) expect(within(row).getByText('Date-specific')).toBeInTheDocument()
      else expect(within(row).queryByText('Date-specific')).not.toBeInTheDocument()
    })

    const weekdayRow = rows[rows.findIndex((_, i) => toYmd(addDays(new Date(), i)) === toYmd(weekday))]
    expect(weekdayRow).toHaveTextContent(/10:00\sAM\s–\s12:00\sPM/)
    expect(weekdayRow).not.toHaveTextContent(/9:00\sAM/)
    const sundayRow = rows[rows.findIndex((_, i) => toYmd(addDays(new Date(), i)) === toYmd(sunday))]
    expect(sundayRow).toHaveTextContent(/1:00\sPM\s–\s3:00\sPM/)

    // A date-specific entry beyond the 14 days highlights nothing; a plain Sunday reads Unavailable.
    expect(within(region('Next 14 days')).getAllByText('Date-specific')).toHaveLength(2)
    const plainSunday = rows.find((r, i) => dayOf(addDays(new Date(), i)) === 'sunday' && !r.hasAttribute('data-date-specific'))
    if (plainSunday) expect(plainSunday).toHaveTextContent('Unavailable')
  })

  it('shows the Available Meeting Times from the client, grouped by date', async () => {
    const date = toYmd(addDays(new Date(), 1))
    setup(availabilityWith(), {
      meetingTimes: [
        { date, start: '09:00', end: '09:30' },
        { date, start: '10:00', end: '10:30' },
      ],
    })
    await ready()
    const times = await screen.findByRole('region', { name: 'Available Meeting Times' })
    expect(await within(times).findAllByRole('listitem')).toHaveLength(2)
    expect(within(times).getByText(/9:00\sAM\s–\s9:30\sAM/)).toBeInTheDocument()
  })
})

describe('View Availability – states', () => {
  it('shows loading first', () => {
    setup()
    expect(screen.getByText('Loading availability…')).toBeInTheDocument()
  })

  it('shows the empty state for a Clinician with nothing set, not an error', async () => {
    const empty: Availability = {
      timeZone: 'UTC',
      weeklyHours: DAYS.map((day) => ({ day, enabled: false, start: '09:00', end: '17:00' })),
      dateSpecificHours: [],
    }
    setup(empty, { meetingTimes: [] })
    await ready()

    expect(within(region('Weekly hours')).getAllByText('Unavailable')).toHaveLength(7)
    expect(within(region('Date-Specific Hours')).getByText('No date-specific hours.')).toBeInTheDocument()
    expect(within(region('Next 14 days')).getAllByText('Unavailable')).toHaveLength(14)
    expect(await screen.findByText('No available meeting times.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the load error with Retry, and Retry loads again', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const load = vi.spyOn(client, 'loadAvailability').mockRejectedValueOnce(new ApiError(502))
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <ViewAvailability onEdit={() => {}} />
      </AvailabilityClientProvider>,
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Availability could not be loaded.')
    expect(screen.queryByText(UNSUPPORTED)).not.toBeInTheDocument()
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))

    await ready()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('isolates a meeting-times error inside its card; the rest of the screen shows', async () => {
    setup(availabilityWith(), { failMeetingTimes: true })
    await ready()

    const times = await screen.findByRole('region', { name: 'Available Meeting Times' })
    expect(await within(times).findByText('Available meeting times could not be loaded.', { exact: false })).toBeInTheDocument()
    expect(within(times).getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(screen.queryByText('Availability could not be loaded.', { exact: false })).not.toBeInTheDocument()
    expect(region('Weekly hours')).toBeInTheDocument()
    expect(region('Next 14 days')).toBeInTheDocument()
  })

  it('says an unsupported schedule is managed in Calendly, still shows meeting times, and has no hours sections', async () => {
    const date = toYmd(addDays(new Date(), 1))
    const client = createMockAvailabilityClient({ latencyMs: 0, meetingTimes: [{ date, start: '09:00', end: '09:30' }] })
    vi.spyOn(client, 'loadAvailability').mockRejectedValue(new UnsupportedScheduleError())
    render(
      <AvailabilityClientProvider client={client}>
        <ViewAvailability onEdit={() => {}} />
      </AvailabilityClientProvider>,
    )

    expect(await screen.findByText(UNSUPPORTED)).toBeInTheDocument()
    expect(screen.queryByText('Availability could not be loaded.', { exact: false })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Weekly hours' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Next 14 days' })).not.toBeInTheDocument()
    const times = await screen.findByRole('region', { name: 'Available Meeting Times' })
    expect(await within(times).findByText(/9:00\sAM\s–\s9:30\sAM/)).toBeInTheDocument()
  })

  it('does not show meeting times while the hours are loading or after a load error', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    vi.spyOn(client, 'loadAvailability').mockRejectedValue(new ApiError(500))
    const meetingTimes = vi.spyOn(client, 'getMeetingTimes')
    render(
      <AvailabilityClientProvider client={client}>
        <ViewAvailability onEdit={() => {}} />
      </AvailabilityClientProvider>,
    )
    await screen.findByRole('alert')
    expect(screen.queryByRole('region', { name: 'Available Meeting Times' })).not.toBeInTheDocument()
    expect(meetingTimes).not.toHaveBeenCalled()
  })
})

describe('View Availability – navigation', () => {
  function renderApp() {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <App />
      </AvailabilityClientProvider>,
    )
    return { user }
  }

  it('is the default page and sits directly above Manage Availability in the sidebar', async () => {
    renderApp()
    expect(screen.getByRole('heading', { name: 'View Availability', level: 1 })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Main' })
    const labels = within(nav).getAllByRole('button').map((b) => b.textContent)
    expect(labels).toEqual(['Home', 'View Availability', 'Manage Availability'])
    expect(within(nav).getByRole('button', { name: 'View Availability' })).toHaveAttribute('aria-current', 'page')
    await ready()
  })

  it('"Edit availability" goes to Manage Availability and "View availability" goes back', async () => {
    const { user } = renderApp()
    await ready()

    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    expect(screen.getByRole('heading', { name: 'Manage Availability', level: 1 })).toBeInTheDocument()
    await screen.findByRole('switch', { name: 'Monday' })

    await user.click(screen.getByRole('button', { name: 'View availability' }))
    expect(screen.getByRole('heading', { name: 'View Availability', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit availability' })).toBeInTheDocument()
  })

  it('shows a change saved on Manage when returning to View', async () => {
    const { user } = renderApp()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    await user.click(await screen.findByRole('switch', { name: 'Sunday' }))
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    await screen.findByText('Working hours saved.')

    await user.click(screen.getByRole('button', { name: 'View availability' }))
    await ready()
    const sunday = within(region('Weekly hours')).getByText('Sunday').closest('li')!
    expect(sunday).not.toHaveTextContent('Unavailable')
  })

  it('shows the Manage link only when the screen is given somewhere to go', async () => {
    const { ManageAvailability } = await import('./ManageAvailability')
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    render(
      <AvailabilityClientProvider client={client}>
        <ManageAvailability />
      </AvailabilityClientProvider>,
    )
    await screen.findByRole('switch', { name: 'Monday' })
    expect(screen.queryByRole('button', { name: 'View availability' })).not.toBeInTheDocument()
  })
})
