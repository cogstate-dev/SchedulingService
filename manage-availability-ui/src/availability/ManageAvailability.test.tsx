import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { ManageAvailability } from './ManageAvailability'
import { createMockAvailabilityClient } from './mockAvailabilityClient'

function setup() {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  const save = vi.spyOn(client, 'saveAvailability')
  const ui = (
    <AvailabilityClientProvider client={client}>
      <ManageAvailability />
    </AvailabilityClientProvider>
  )
  return { client, save, user: userEvent.setup(), ...render(ui) }
}

async function ready() {
  await screen.findByRole('switch', { name: 'Monday' })
}

describe('Manage Availability – Weekly Hours', () => {
  it('shows the schedule time zone from the client, read-only', async () => {
    setup()
    await ready()
    expect(screen.getByTestId('time-zone')).toHaveTextContent('Time zone: America/New_York')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/time zone/i)).not.toBeInTheDocument()
  })

  it('lists Monday to Sunday with times only on enabled days', async () => {
    setup()
    await ready()
    const names = screen.getAllByRole('switch').map((s) => s.getAttribute('aria-label'))
    expect(names).toEqual([
      'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
    ])
    expect(screen.getByLabelText('Monday start time')).toHaveValue('09:00')
    expect(screen.queryByLabelText('Saturday start time')).not.toBeInTheDocument()
    expect(screen.getAllByText('Unavailable')).toHaveLength(2)
  })

  it('enables and disables a day', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    expect(screen.getByLabelText('Saturday start time')).toBeInTheDocument()
    await user.click(screen.getByRole('switch', { name: 'Monday' }))
    expect(screen.queryByLabelText('Monday start time')).not.toBeInTheDocument()
    expect(screen.getAllByText('Unavailable')).toHaveLength(2)
  })

  it('edits start and end times', async () => {
    const { user } = setup()
    await ready()
    const start = screen.getByLabelText('Tuesday start time')
    await user.clear(start)
    await user.type(start, '08:30')
    expect(start).toHaveValue('08:30')
    const end = screen.getByLabelText('Tuesday end time')
    await user.clear(end)
    await user.type(end, '16:00')
    expect(end).toHaveValue('16:00')
  })

  it('flags an end time not after start and blocks Save', async () => {
    const { user, save } = setup()
    await ready()
    const end = screen.getByLabelText('Wednesday end time')
    await user.clear(end)
    await user.type(end, '09:00')
    expect(screen.getByText('End time must be after start time.')).toBeInTheDocument()
    expect(end).toHaveAttribute('aria-invalid', 'true')
    const button = screen.getByRole('button', { name: 'Save Availability' })
    expect(button).toBeDisabled()
    await user.click(button)
    expect(save).not.toHaveBeenCalled()

    await user.clear(end)
    await user.type(end, '12:00')
    expect(screen.queryByText('End time must be after start time.')).not.toBeInTheDocument()
    expect(button).toBeEnabled()
  })

  it('offers 15-minute steps on the time inputs', async () => {
    setup()
    await ready()
    expect(screen.getByLabelText('Monday start time')).toHaveAttribute('step', '900')
    expect(screen.getByLabelText('Monday end time')).toHaveAttribute('step', '900')
  })

  it.each(['start', 'end'] as const)(
    'rejects a %s time that is not on a 15-minute step and blocks Save',
    async (field) => {
      const { user, save } = setup()
      await ready()
      const input = screen.getByLabelText(`Thursday ${field} time`)
      await user.clear(input)
      await user.type(input, field === 'start' ? '14:03' : '17:07')
      expect(
        screen.getByText('Times must be in 15-minute steps (for example 09:00, 09:15).'),
      ).toBeInTheDocument()
      expect(input).toHaveAttribute('aria-invalid', 'true')
      const button = screen.getByRole('button', { name: 'Save Availability' })
      expect(button).toBeDisabled()
      await user.click(button)
      expect(save).not.toHaveBeenCalled()

      await user.clear(input)
      await user.type(input, field === 'start' ? '14:15' : '17:45')
      expect(screen.queryByText(/15-minute steps/)).not.toBeInTheDocument()
      expect(button).toBeEnabled()
    },
  )

  it('accepts every 15-minute step and saves it', async () => {
    const { user, save } = setup()
    await ready()
    for (const [field, value] of [
      ['start', '09:15'],
      ['end', '16:45'],
    ] as const) {
      const input = screen.getByLabelText(`Friday ${field} time`)
      await user.clear(input)
      await user.type(input, value)
    }
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    await screen.findByText('Working hours saved.')
    expect(save.mock.calls[0][0].weeklyHours[4]).toMatchObject({
      day: 'friday', start: '09:15', end: '16:45',
    })
  })

  it('shows the end-before-start error rather than the step error for on-step times', async () => {
    const { user } = setup()
    await ready()
    const end = screen.getByLabelText('Monday end time')
    await user.clear(end)
    await user.type(end, '08:00')
    expect(screen.getByText('End time must be after start time.')).toBeInTheDocument()
    expect(screen.queryByText(/15-minute steps/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Availability' })).toBeDisabled()
  })

  it('ignores invalid times on a disabled day', async () => {
    const { user } = setup()
    await ready()
    const end = screen.getByLabelText('Thursday end time')
    await user.clear(end)
    await user.type(end, '08:00')
    await user.click(screen.getByRole('switch', { name: 'Thursday' }))
    expect(screen.getByRole('button', { name: 'Save Availability' })).toBeEnabled()
  })

  it('saves the full weekly hours and shows success', async () => {
    const { user, save } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Working hours saved.')
    expect(save).toHaveBeenCalledTimes(1)
    const sent = save.mock.calls[0][0]
    expect(sent.weeklyHours).toHaveLength(7)
    expect(sent.weeklyHours[5]).toEqual({
      day: 'saturday', enabled: true, start: '09:00', end: '17:00',
    })
  })

  it('shows a failure message when the save fails', async () => {
    const { user, client } = setup()
    client.setSaveFailure(true)
    await ready()
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved')
    expect(screen.queryByText('Availability saved.')).not.toBeInTheDocument()
  })

  it('shows a load error with retry', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const load = vi
      .spyOn(client, 'loadAvailability')
      .mockRejectedValueOnce(new Error('boom'))
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <ManageAvailability />
      </AvailabilityClientProvider>,
    )
    const alert = await screen.findByRole('alert')
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))
    await ready()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('loads saved values after reopening the screen in the same session', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <App />
      </AvailabilityClientProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Manage Availability' }))
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Sunday' }))
    const start = screen.getByLabelText('Sunday start time')
    await user.clear(start)
    await user.type(start, '10:15')
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    await screen.findByText('Working hours saved.')

    await user.click(screen.getByRole('button', { name: 'Home' }))
    await user.click(screen.getByRole('button', { name: 'Manage Availability' }))
    await ready()
    expect(screen.getByLabelText('Sunday start time')).toHaveValue('10:15')
  })
})
