import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { ManageAvailability } from './ManageAvailability'
import { createMockAvailabilityClient } from './mockAvailabilityClient'
import type { MeetingTime } from './types'

const SLOTS: MeetingTime[] = [
  { date: '2026-12-22', start: '14:00', end: '14:30' },
  { date: '2026-12-21', start: '09:00', end: '09:30' },
  { date: '2026-12-21', start: '10:15', end: '10:45' },
]

function setup(options: Parameters<typeof createMockAvailabilityClient>[0] = {}) {
  const client = createMockAvailabilityClient({ latencyMs: 0, meetingTimes: SLOTS, ...options })
  const getMeetingTimes = vi.spyOn(client, 'getMeetingTimes')
  render(
    <AvailabilityClientProvider client={client}>
      <ManageAvailability />
    </AvailabilityClientProvider>,
  )
  return { client, getMeetingTimes, user: userEvent.setup() }
}

const section = () => screen.getByRole('region', { name: 'Available Meeting Times' })

describe('Manage Availability – Available Meeting Times', () => {
  it('shows a loading state, then slots grouped by date with readable times', async () => {
    let release!: (times: MeetingTime[]) => void
    const client = createMockAvailabilityClient({ latencyMs: 0 })
    vi.spyOn(client, 'getMeetingTimes').mockImplementation(
      () => new Promise<MeetingTime[]>((resolve) => (release = resolve)),
    )
    render(
      <AvailabilityClientProvider client={client}>
        <ManageAvailability />
      </AvailabilityClientProvider>,
    )
    expect(await within(await screen.findByRole('region', { name: 'Available Meeting Times' })).findByRole('status'))
      .toHaveTextContent('Loading available meeting times')

    release(SLOTS)
    const groups = await within(section()).findAllByRole('group')
    expect(groups).toHaveLength(2)
    expect(within(groups[0]).getByRole('heading', { level: 3 })).toHaveTextContent('December 21, 2026')
    expect(within(groups[0]).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '9:00 AM – 9:30 AM',
      '10:15 AM – 10:45 AM',
    ])
    expect(within(groups[1]).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '2:00 PM – 2:30 PM',
    ])
    expect(within(section()).queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows an empty state when the mock returns no slots', async () => {
    setup({ meetingTimes: [] })
    expect(await within(await screen.findByRole('region', { name: 'Available Meeting Times' })).findByText('No available meeting times.')).toBeInTheDocument()
    expect(within(section()).queryByRole('group')).not.toBeInTheDocument()
  })

  it('shows an error state without breaking the rest of the screen, and can retry', async () => {
    const { client, user } = setup({ failMeetingTimes: true })
    expect(await screen.findByRole('alert')).toHaveTextContent('Available meeting times could not be loaded')
    expect(screen.getByRole('switch', { name: 'Monday' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Availability' })).toBeEnabled()

    client.setMeetingTimesFailure(false)
    await user.click(within(section()).getByRole('button', { name: 'Retry' }))
    expect(await within(section()).findAllByRole('group')).toHaveLength(2)
  })

  it('fetches the slots again after a successful save and updates the list', async () => {
    const { client, getMeetingTimes, user } = setup()
    await within(await screen.findByRole('region', { name: 'Available Meeting Times' })).findAllByRole('group')
    expect(getMeetingTimes).toHaveBeenCalledTimes(1)

    client.setMeetingTimes([{ date: '2027-01-04', start: '08:00', end: '08:30' }])
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))

    expect(await within(section()).findByRole('heading', { level: 3 })).toHaveTextContent('January 4, 2027')
    expect(getMeetingTimes).toHaveBeenCalledTimes(2)
    expect(within(section()).getAllByRole('listitem')).toHaveLength(1)
  })

  it('does not fetch the slots again when a save fails', async () => {
    const { client, getMeetingTimes, user } = setup()
    await within(await screen.findByRole('region', { name: 'Available Meeting Times' })).findAllByRole('group')
    client.setSaveFailure(true)
    await user.click(screen.getByRole('button', { name: 'Save Availability' }))
    await screen.findByText(/could not be saved/)
    await waitFor(() => expect(getMeetingTimes).toHaveBeenCalledTimes(1))
  })
})
