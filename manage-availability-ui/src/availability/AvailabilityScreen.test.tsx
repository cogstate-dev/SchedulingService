import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { ApiError, UnsupportedScheduleError } from './availabilityErrors'
import { AvailabilityScreen } from './AvailabilityScreen'
import { createMockAvailabilityClient } from './mockAvailabilityClient'
import { DAYS } from './types'
import type { Availability, DateSpecificHoursEntry } from './types'
import { dayOf, formatDay, toYmd } from './viewAvailabilityDates'
import { DAY_LABELS } from './weeklyHoursRules'

const UNSUPPORTED = "This schedule uses hours this screen can't show. Manage it in Calendly."

/** Monday to Saturday 9:00-17:00, Sunday unavailable. */
function availabilityWith(dateSpecificHours: DateSpecificHoursEntry[] = []): Availability {
  return {
    timeZone: 'America/New_York',
    weeklyHours: DAYS.map((day) => ({
      day,
      enabled: day !== 'sunday',
      ranges: day !== 'sunday' ? [{ start: '09:00', end: '17:00' }] : [],
    })),
    dateSpecificHours,
  }
}

function setup(availability: Availability = availabilityWith()) {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  vi.spyOn(client, 'loadAvailability').mockResolvedValue(availability)
  const save = vi.spyOn(client, 'saveAvailability')
  render(
    <AvailabilityClientProvider client={client}>
      <AvailabilityScreen />
    </AvailabilityClientProvider>,
  )
  return { client, save, user: userEvent.setup() }
}

const addDays = (base: Date, n: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + n)
const region = (name: string) => screen.getByRole('region', { name })
const ready = () => screen.findByTestId('time-zone')
const editButton = () => screen.queryByRole('button', { name: 'Edit availability' })

/** A date within the next week, on a Sunday or not. */
function upcomingDate(sunday: boolean, from = 1): Date {
  for (let i = from; i < from + 7; i++) {
    const d = addDays(new Date(), i)
    if ((dayOf(d) === 'sunday') === sunday) return d
  }
  throw new Error('unreachable')
}

function renderWithLoadFailure(error: Error) {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  client.loadAvailability = () => Promise.reject(error)
  render(
    <AvailabilityClientProvider client={client}>
      <AvailabilityScreen />
    </AvailabilityClientProvider>,
  )
}

describe('Availability screen – view mode content', () => {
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

  it('lists every range of a weekday in start-time order', async () => {
    const base = availabilityWith()
    setup({
      ...base,
      weeklyHours: base.weeklyHours.map((d) =>
        d.day === 'monday'
          ? {
              ...d,
              ranges: [
                { start: '13:00', end: '17:00' },
                { start: '09:00', end: '12:00' },
              ],
            }
          : d,
      ),
    })
    await ready()

    const monday = within(region('Weekly hours')).getAllByRole('listitem')[0]
    expect(within(monday).getAllByText(/\d:\d\d\s[AP]M/).map((e) => e.textContent)).toEqual([
      expect.stringMatching(/^9:00\sAM\s–\s12:00\sPM$/),
      expect.stringMatching(/^1:00\sPM\s–\s5:00\sPM$/),
    ])
  })

  it('lists all ranges of the weekday a Date-Specific Hours entry replaces', async () => {
    const weekday = upcomingDate(false)
    const base = availabilityWith([{ date: toYmd(weekday), start: '10:00', end: '12:00' }])
    setup({
      ...base,
      weeklyHours: base.weeklyHours.map((d) =>
        d.day === dayOf(weekday)
          ? {
              ...d,
              ranges: [
                { start: '09:00', end: '12:00' },
                { start: '13:00', end: '17:00' },
              ],
            }
          : d,
      ),
    })
    await ready()

    expect(within(region('Date-Specific Hours')).getByText(/Replaces your/)).toHaveTextContent(
      new RegExp(
        `Replaces your ${DAY_LABELS[dayOf(weekday)]} weekly hours \\(9:00\\sAM\\s–\\s12:00\\sPM, 1:00\\sPM\\s–\\s5:00\\sPM\\) on this date\\.`,
      ),
    )
  })

  it('is read-only: no inputs, no Save Availability and no Cancel', async () => {
    setup()
    await ready()
    expect(screen.getByRole('heading', { name: 'Availability', level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(document.querySelector('input, select, textarea')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save Availability' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })

  it('has no Next 14 days or Available Meeting Times section', async () => {
    setup()
    await ready()
    expect(screen.queryByText(/Next 14 days|Available Meeting Times/i)).not.toBeInTheDocument()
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
})

describe('Availability screen – states', () => {
  it('shows loading first, without Edit availability', () => {
    setup()
    expect(screen.getByText('Loading availability…')).toBeInTheDocument()
    expect(editButton()).not.toBeInTheDocument()
  })

  it('shows the empty state for a Clinician with nothing set, not an error', async () => {
    const empty: Availability = {
      timeZone: 'UTC',
      weeklyHours: DAYS.map((day) => ({ day, enabled: false, ranges: [] })),
      dateSpecificHours: [],
    }
    setup(empty)
    await ready()

    expect(within(region('Weekly hours')).getAllByText('Unavailable')).toHaveLength(7)
    expect(within(region('Date-Specific Hours')).getByText('No date-specific hours.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(editButton()).toBeInTheDocument()
  })

  it('shows the load error with Retry and no Edit, and Retry loads again', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const load = vi.spyOn(client, 'loadAvailability').mockRejectedValueOnce(new ApiError(502))
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <AvailabilityScreen />
      </AvailabilityClientProvider>,
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Availability could not be loaded.')
    expect(screen.queryByText(UNSUPPORTED)).not.toBeInTheDocument()
    expect(editButton()).not.toBeInTheDocument()
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))

    await ready()
    expect(load).toHaveBeenCalledTimes(2)
    expect(editButton()).toBeInTheDocument()
  })

  it('shows the load error with Retry for any other failure', async () => {
    renderWithLoadFailure(new ApiError(502))
    expect(await screen.findByText('Availability could not be loaded.', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })

  it('says an unsupported schedule is managed in Calendly, with no hours, form, Save or Edit', async () => {
    renderWithLoadFailure(new UnsupportedScheduleError())

    expect(await screen.findByText(UNSUPPORTED)).toBeInTheDocument()
    expect(screen.queryByText('Availability could not be loaded.', { exact: false })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Weekly hours' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Date-Specific Hours' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Availability' })).not.toBeInTheDocument()
    expect(editButton()).not.toBeInTheDocument()
  })
})

describe('Availability screen – edit mode', () => {
  it('"Edit availability" turns the same screen into the editable form, with Save and Cancel', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))

    expect(screen.getByRole('heading', { name: 'Availability', level: 1 })).toBeInTheDocument()
    expect(screen.getAllByRole('switch')).toHaveLength(7)
    expect(screen.getByLabelText('Monday start time')).toHaveValue('09:00')
    expect(screen.getByRole('switch', { name: 'Sunday' })).not.toBeChecked()
    expect(screen.getByTestId('time-zone')).toHaveTextContent('Time zone: America/New_York')
    expect(screen.getByRole('button', { name: 'Save Availability' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    expect(editButton()).not.toBeInTheDocument()
  })

  it('Cancel discards unsaved edits without a prompt and shows the original hours, sending nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { user, save } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    await user.click(screen.getByRole('switch', { name: 'Sunday' }))
    await user.click(screen.getByRole('button', { name: 'Add date-specific hours' }))
    const end = screen.getByLabelText('Monday end time')
    await user.clear(end)
    await user.type(end, '15:00')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(confirm).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    await ready()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    const rows = within(region('Weekly hours')).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent(/^Monday9:00\sAM\s–\s5:00\sPM$/)
    expect(rows[6]).toHaveTextContent('SundayUnavailable')
    expect(within(region('Date-Specific Hours')).getByText('No date-specific hours.')).toBeInTheDocument()

    // A new edit starts again from the saved hours, not the discarded edits.
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    expect(screen.getByRole('switch', { name: 'Sunday' })).not.toBeChecked()
    expect(screen.getByLabelText('Monday end time')).toHaveValue('17:00')
  })

  it('a successful Save returns to view mode showing the saved hours, with the success message', async () => {
    const { user, save } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    await user.click(screen.getByRole('switch', { name: 'Sunday' }))
    const start = screen.getByLabelText('Sunday start time')
    await user.clear(start)
    await user.type(start, '10:15')
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))

    expect(await screen.findByRole('status')).toHaveTextContent(/^Working hours saved\.$/)
    expect(save).toHaveBeenCalledTimes(1)
    await ready()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Availability' })).not.toBeInTheDocument()
    const sunday = within(region('Weekly hours')).getByText('Sunday').closest('li')!
    expect(sunday).toHaveTextContent(/^Sunday10:15\sAM\s–\s5:00\sPM$/)
  })

  it('keeps the success message in view mode until the next edit begins', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    await user.click(screen.getByRole('switch', { name: 'Sunday' }))
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Working hours saved.')

    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    expect(screen.queryByText('Working hours saved.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('Working hours saved.')).not.toBeInTheDocument()
  })

  it('a failed Save shows the failure banner and stays in edit mode with the edits intact', async () => {
    const { user, client } = setup()
    client.setSaveFailure(true)
    await ready()
    await user.click(screen.getByRole('button', { name: 'Edit availability' }))
    await user.click(screen.getByRole('switch', { name: 'Sunday' }))
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Availability could not be saved. Please try again.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Sunday' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Save Availability' })).toBeEnabled()

    // Cancel still discards them.
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await ready()
    expect(within(region('Weekly hours')).getByText('Sunday').closest('li')).toHaveTextContent('SundayUnavailable')
  })
})

describe('Availability screen – navigation', () => {
  it('is the default page, with Home and one Availability item in the sidebar', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    render(
      <AvailabilityClientProvider client={client}>
        <App />
      </AvailabilityClientProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Availability', level: 1 })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getAllByRole('button').map((b) => b.textContent)).toEqual(['Home', 'Availability'])
    expect(within(nav).getByRole('button', { name: 'Availability' })).toHaveAttribute('aria-current', 'page')
    await ready()
  })
})
