import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { AvailabilityScreen } from './AvailabilityScreen'
import { createMockAvailabilityClient } from './mockAvailabilityClient'
import type { Availability } from './types'

function setup(seed?: Availability['dateSpecificHours']) {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  const save = vi.spyOn(client, 'saveAvailability')
  if (seed) {
    vi.spyOn(client, 'loadAvailability').mockImplementation(async () => {
      const base = await createMockAvailabilityClient({ latencyMs: 0 }).loadAvailability()
      return { ...base, dateSpecificHours: seed }
    })
  }
  render(
    <AvailabilityClientProvider client={client}>
      <AvailabilityScreen />
    </AvailabilityClientProvider>,
  )
  return { client, save, user: userEvent.setup() }
}

/** Waits for the view, then turns on edit mode. */
async function ready() {
  await userEvent.click(await screen.findByRole('button', { name: 'Edit availability' }))
  await screen.findByRole('switch', { name: 'Monday' })
}

const saveButton = () => screen.getByRole('button', { name: 'Save Availability' })

function setDate(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function setTime(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  const input = screen.getByLabelText(label)
  await user.clear(input)
  await user.type(input, value)
}

/** Adds an entry and gives it a date; returns the date for building labels. */
async function addEntry(user: ReturnType<typeof userEvent.setup>, date: string) {
  await user.click(screen.getByRole('button', { name: 'Add date-specific hours' }))
  setDate('Date for new date', date)
}

describe('Availability edit mode – Date-Specific Hours', () => {
  it('shows an empty state when there are no entries', async () => {
    setup()
    await ready()
    expect(screen.getByText('No date-specific hours yet.')).toBeInTheDocument()
  })

  it('lists entries sorted by date and says they replace the weekday hours', async () => {
    setup([
      { date: '2027-03-10', start: '10:00', end: '12:00' },
      { date: '2027-01-04', start: '08:00', end: '09:00' },
    ])
    await ready()
    const dates = screen
      .getAllByLabelText(/^Date for date /)
      .map((i) => (i as HTMLInputElement).value)
    expect(dates).toEqual(['2027-01-04', '2027-03-10'])
    expect(screen.queryByText('No date-specific hours yet.')).not.toBeInTheDocument()
    expect(screen.getByText('Replaces your Monday weekly hours on this date.')).toBeInTheDocument()
    expect(screen.getByText('Replaces your Wednesday weekly hours on this date.')).toBeInTheDocument()
  })

  it('adds an entry with a date, start and end time', async () => {
    const { user, save } = setup()
    await ready()
    await addEntry(user, '2027-02-15')
    await setTime(user, 'Start time for date 2027-02-15', '10:30')
    await setTime(user, 'End time for date 2027-02-15', '14:00')
    expect(screen.queryByText('No date-specific hours yet.')).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
    await user.click(saveButton())
    await screen.findByText('Date-specific hours saved.')
    expect(save.mock.calls[0][0].dateSpecificHours).toEqual([
      { date: '2027-02-15', start: '10:30', end: '14:00' },
    ])
  })

  it('changes an existing entry', async () => {
    const { user, save } = setup([{ date: '2027-02-15', start: '09:00', end: '17:00' }])
    await ready()
    await setTime(user, 'Start time for date 2027-02-15', '11:00')
    await setTime(user, 'End time for date 2027-02-15', '13:15')
    await user.click(saveButton())
    await screen.findByText('Date-specific hours saved.')
    expect(save.mock.calls[0][0].dateSpecificHours).toEqual([
      { date: '2027-02-15', start: '11:00', end: '13:15' },
    ])
  })

  it('removes an entry and shows the empty state again', async () => {
    const { user, save } = setup([{ date: '2027-02-15', start: '09:00', end: '17:00' }])
    await ready()
    await user.click(screen.getByRole('button', { name: 'Remove date 2027-02-15' }))
    expect(screen.getByText('No date-specific hours yet.')).toBeInTheDocument()
    await user.click(saveButton())
    await screen.findByText('Date-specific hours saved.')
    expect(save.mock.calls[0][0].dateSpecificHours).toEqual([])
  })

  it('flags a missing date and blocks Save', async () => {
    const { user, save } = setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Add date-specific hours' }))
    expect(screen.getByText('Choose a date.')).toBeInTheDocument()
    expect(screen.getByLabelText('Date for new date')).toHaveAttribute('aria-invalid', 'true')
    expect(saveButton()).toBeDisabled()
    await user.click(saveButton())
    expect(save).not.toHaveBeenCalled()

    setDate('Date for new date', '2027-02-15')
    expect(screen.queryByText('Choose a date.')).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
  })

  it('flags a date that already has an entry and blocks Save', async () => {
    const { user, save } = setup([{ date: '2027-02-15', start: '09:00', end: '17:00' }])
    await ready()
    await addEntry(user, '2027-02-15')
    expect(screen.getAllByText('This date already has hours. Use one entry per date.')).not.toHaveLength(0)
    expect(saveButton()).toBeDisabled()
    await user.click(saveButton())
    expect(save).not.toHaveBeenCalled()

    const [, duplicate] = screen.getAllByLabelText('Date for date 2027-02-15')
    fireEvent.change(duplicate, { target: { value: '2027-02-16' } })
    expect(screen.queryByText(/already has hours/)).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
  })

  it('flags an end time not after the start time and blocks Save', async () => {
    const { user, save } = setup([{ date: '2027-02-15', start: '09:00', end: '17:00' }])
    await ready()
    await setTime(user, 'End time for date 2027-02-15', '08:00')
    expect(screen.getByText('End time must be after start time.')).toBeInTheDocument()
    expect(screen.getByLabelText('End time for date 2027-02-15')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(saveButton()).toBeDisabled()
    await user.click(saveButton())
    expect(save).not.toHaveBeenCalled()

    await setTime(user, 'End time for date 2027-02-15', '12:00')
    expect(saveButton()).toBeEnabled()
  })

  it('flags a time that is not on a 15-minute step and blocks Save', async () => {
    const { user } = setup([{ date: '2027-02-15', start: '09:00', end: '17:00' }])
    await ready()
    await setTime(user, 'Start time for date 2027-02-15', '09:07')
    expect(screen.getByText(/15-minute steps/)).toBeInTheDocument()
    expect(saveButton()).toBeDisabled()
  })

  it('sends Weekly Hours and Date-Specific Hours together, and loads both back', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const save = vi.spyOn(client, 'saveAvailability')
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <App />
      </AvailabilityClientProvider>,
    )
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await addEntry(user, '2027-05-20')
    await addEntry(user, '2027-04-01')
    await user.click(saveButton())
    await screen.findByText('Working hours saved. Date-specific hours saved.')

    expect(save).toHaveBeenCalledTimes(1)
    const sent = save.mock.calls[0][0]
    expect(sent.weeklyHours[5]).toMatchObject({ day: 'saturday', enabled: true })
    expect(sent.dateSpecificHours).toEqual([
      { date: '2027-04-01', start: '09:00', end: '17:00' },
      { date: '2027-05-20', start: '09:00', end: '17:00' },
    ])

    await user.click(screen.getByRole('button', { name: 'Home' }))
    await user.click(screen.getByRole('button', { name: 'Availability' }))
    await ready()
    expect(screen.getByRole('switch', { name: 'Saturday' })).toBeChecked()
    expect(screen.getByLabelText('Date for date 2027-04-01')).toBeInTheDocument()
    expect(screen.getByLabelText('Date for date 2027-05-20')).toBeInTheDocument()
  })
})
