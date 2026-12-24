import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { AvailabilityScreen } from './AvailabilityScreen'
import { createMockAvailabilityClient } from './mockAvailabilityClient'

function setup() {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  const save = vi.spyOn(client, 'saveAvailability')
  const ui = (
    <AvailabilityClientProvider client={client}>
      <AvailabilityScreen />
    </AvailabilityClientProvider>
  )
  return { client, save, user: userEvent.setup(), ...render(ui) }
}

/** Waits for the view, then turns on edit mode. */
async function ready() {
  await userEvent.click(await screen.findByRole('button', { name: 'Edit availability' }))
  await screen.findByRole('switch', { name: 'Monday' })
}

describe('Availability edit mode – Weekly Hours', () => {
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
    expect(save.mock.calls[0][0].weeklyHours[4]).toEqual({
      day: 'friday', enabled: true, ranges: [{ start: '09:15', end: '16:45' }],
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
      day: 'saturday', enabled: true, ranges: [{ start: '09:00', end: '17:00' }],
    })
    expect(sent.weeklyHours[6]).toEqual({ day: 'sunday', enabled: false, ranges: [] })
  })

  it('shows a failure message when the save fails', async () => {
    const { user, client } = setup()
    client.setSaveFailure(true)
    await ready()
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved')
    expect(screen.queryByText('Availability saved.')).not.toBeInTheDocument()
    // Still in edit mode, with Save and Cancel.
    expect(screen.getByRole('button', { name: 'Save Availability' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
  })
  it('loads saved values after reopening the screen in the same session', async () => {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const user = userEvent.setup()
    render(
      <AvailabilityClientProvider client={client}>
        <App />
      </AvailabilityClientProvider>,
    )
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Sunday' }))
    const start = screen.getByLabelText('Sunday start time')
    await user.clear(start)
    await user.type(start, '10:15')
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    await screen.findByText('Working hours saved.')

    await user.click(screen.getByRole('button', { name: 'Home' }))
    await user.click(screen.getByRole('button', { name: 'Availability' }))
    await ready()
    expect(screen.getByLabelText('Sunday start time')).toHaveValue('10:15')
  })
})

describe('Availability edit mode – several time ranges per weekday', () => {
  /** Monday has 09:00-12:00 and 13:00-17:00; the other weekdays keep their one range. */
  function setupTwoRanges() {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    vi.spyOn(client, 'loadAvailability').mockImplementation(async () => {
      const base = await createMockAvailabilityClient({ latencyMs: 0 }).loadAvailability()
      return {
        ...base,
        weeklyHours: base.weeklyHours.map((d) =>
          d.day === 'monday'
            ? {
                ...d,
                ranges: [
                  { start: '09:00', end: '12:00' },
                  { start: '13:00', end: '17:00' },
                ],
              }
            : d,
        ),
      }
    })
    const save = vi.spyOn(client, 'saveAvailability')
    render(
      <AvailabilityClientProvider client={client}>
        <AvailabilityScreen />
      </AvailabilityClientProvider>,
    )
    return { client, save, user: userEvent.setup() }
  }

  const saveButton = () => screen.getByRole('button', { name: 'Save Availability' })

  async function setTime(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
    const input = screen.getByLabelText(label)
    await user.clear(input)
    await user.type(input, value)
  }

  it('shows every range with its own start and end inputs and distinct names', async () => {
    setupTwoRanges()
    await ready()

    // Tuesday has one range, so it keeps the plain names.
    expect(screen.getByLabelText('Tuesday start time')).toHaveValue('09:00')
    expect(screen.getByLabelText('Monday range 1 start time')).toBeInTheDocument()
    expect(screen.getByLabelText('Monday range 1 end time')).toBeInTheDocument()
    expect(screen.getByLabelText('Monday range 2 start time')).toBeInTheDocument()
    expect(screen.getByLabelText('Monday range 2 end time')).toBeInTheDocument()
    expect(screen.queryByLabelText('Monday start time')).not.toBeInTheDocument()
  })

  it('saves all ranges of a day sorted by start, after editing one of them', async () => {
    const { user, save } = setupTwoRanges()
    await ready()

    // Moving the first range after the second one: it is sent after it.
    await setTime(user, 'Monday range 1 start time', '18:00')
    await setTime(user, 'Monday range 1 end time', '19:00')
    await user.click(saveButton())

    expect(await screen.findByRole('status')).toHaveTextContent('Working hours saved.')
    expect(save.mock.calls[0][0].weeklyHours[0]).toEqual({
      day: 'monday',
      enabled: true,
      ranges: [
        { start: '13:00', end: '17:00' },
        { start: '18:00', end: '19:00' },
      ],
    })
  })

  it('flags an overlap on both ranges and blocks Save; touching ranges are allowed', async () => {
    const { user } = setupTwoRanges()
    await ready()

    await setTime(user, 'Monday range 2 start time', '11:30')
    expect(screen.getAllByText(/^Overlaps the .* range\.$/)).toHaveLength(2)
    expect(screen.getByLabelText('Monday range 1 end time')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Monday range 2 start time')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Tuesday start time')).not.toHaveAttribute('aria-invalid')
    expect(saveButton()).toBeDisabled()

    // Starting exactly when the first range ends only touches it.
    await setTime(user, 'Monday range 2 start time', '12:00')
    expect(screen.queryByText(/Overlaps/)).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
  })

  it('flags an invalid range on that range only', async () => {
    const { user } = setupTwoRanges()
    await ready()

    await setTime(user, 'Monday range 2 end time', '08:00')

    expect(screen.getByText('End time must be after start time.')).toBeInTheDocument()
    expect(screen.getByLabelText('Monday range 2 end time')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Monday range 1 end time')).not.toHaveAttribute('aria-invalid')
    expect(saveButton()).toBeDisabled()
  })
})

describe('Availability edit mode – adding and removing time ranges', () => {
  function setupDefault() {
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    const save = vi.spyOn(client, 'saveAvailability')
    render(
      <AvailabilityClientProvider client={client}>
        <AvailabilityScreen />
      </AvailabilityClientProvider>,
    )
    return { save, user: userEvent.setup() }
  }

  const saveButton = () => screen.getByRole('button', { name: 'Save Availability' })

  async function setTime(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
    const input = screen.getByLabelText(label)
    await user.clear(input)
    await user.type(input, value)
  }

  it('adds a one-hour range starting one hour after the latest range ends', async () => {
    const { user } = setupDefault()
    await ready()

    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))

    expect(screen.getByLabelText('Monday range 1 end time')).toHaveValue('17:00')
    expect(screen.getByLabelText('Monday range 2 start time')).toHaveValue('18:00')
    expect(screen.getByLabelText('Monday range 2 end time')).toHaveValue('19:00')
    expect(screen.queryByText(/Enter a start and an end time/)).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
  })

  it('adds a range with empty, flagged times when it would end after 23:45', async () => {
    const { user, save } = setupDefault()
    await ready()
    await setTime(user, 'Monday end time', '22:45')

    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))

    expect(screen.getByLabelText('Monday range 2 start time')).toHaveValue('')
    expect(screen.getByLabelText('Monday range 2 end time')).toHaveValue('')
    expect(screen.getByText('Enter a start and an end time.')).toBeInTheDocument()
    expect(screen.getByLabelText('Monday range 2 start time')).toHaveAttribute('aria-invalid', 'true')
    expect(saveButton()).toBeDisabled()
    expect(save).not.toHaveBeenCalled()
  })

  it('removes a range, clears its errors and re-validates the day', async () => {
    const { user } = setupDefault()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))
    await setTime(user, 'Monday range 2 start time', '16:00')
    expect(screen.getAllByText(/^Overlaps the .* range\.$/)).toHaveLength(2)
    expect(saveButton()).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Remove Monday range 2' }))

    expect(screen.queryByText(/Overlaps/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Monday start time')).toHaveValue('09:00')
    expect(screen.queryByLabelText('Monday range 2 start time')).not.toBeInTheDocument()
    expect(saveButton()).toBeEnabled()
  })

  it("has no remove control for a day's only range", async () => {
    const { user } = setupDefault()
    await ready()
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))
    expect(screen.getAllByRole('button', { name: /^Remove Monday range/ })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Remove Monday range 1' }))

    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Monday start time')).toHaveValue('18:00')
  })

  it('shows no add or remove controls on disabled days', async () => {
    const { user } = setupDefault()
    await ready()
    expect(screen.queryByRole('button', { name: 'Add time range to Saturday' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))
    await user.click(screen.getByRole('switch', { name: 'Monday' }))
    expect(screen.queryByRole('button', { name: 'Add time range to Monday' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove Monday/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    expect(screen.getByLabelText('Saturday start time')).toHaveValue('09:00')
    expect(screen.getByRole('button', { name: 'Add time range to Saturday' })).toBeInTheDocument()
  })

  it('blocks Save for an added range that overlaps another', async () => {
    const { user, save } = setupDefault()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))

    await setTime(user, 'Monday range 2 start time', '16:30')

    expect(screen.getAllByText(/^Overlaps the .* range\.$/)).toHaveLength(2)
    expect(saveButton()).toBeDisabled()
    await user.click(saveButton())
    expect(save).not.toHaveBeenCalled()
  })

  it('saves added and removed ranges', async () => {
    const { user, save } = setupDefault()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))
    await user.click(screen.getByRole('button', { name: 'Add time range to Tuesday' }))
    await user.click(screen.getByRole('button', { name: 'Remove Tuesday range 1' }))
    await user.click(saveButton())

    expect(await screen.findByRole('status')).toHaveTextContent('Working hours saved.')
    const sent = save.mock.calls[0][0].weeklyHours
    expect(sent[0].ranges).toEqual([
      { start: '09:00', end: '17:00' },
      { start: '18:00', end: '19:00' },
    ])
    expect(sent[1].ranges).toEqual([{ start: '18:00', end: '19:00' }])
  })

  it('discards added and removed ranges on Cancel, without saving', async () => {
    const { user, save } = setupDefault()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Add time range to Monday' }))
    await user.click(screen.getByRole('button', { name: 'Add time range to Tuesday' }))
    await user.click(screen.getByRole('button', { name: 'Remove Tuesday range 1' }))

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Edit availability' }))
    await screen.findByRole('switch', { name: 'Monday' })

    expect(screen.getByLabelText('Monday start time')).toHaveValue('09:00')
    expect(screen.queryByLabelText('Monday range 2 start time')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Tuesday start time')).toHaveValue('09:00')
    expect(save).not.toHaveBeenCalled()
  })
})
