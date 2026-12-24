import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { saveSuccessMessage } from './saveMessage'
import type { Availability } from './types'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { AvailabilityScreen } from './AvailabilityScreen'
import { createMockAvailabilityClient } from './mockAvailabilityClient'

function setup() {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  render(
    <AvailabilityClientProvider client={client}>
      <AvailabilityScreen />
    </AvailabilityClientProvider>,
  )
  return { client, user: userEvent.setup() }
}

/** Waits for the view, then turns on edit mode. */
async function ready() {
  await userEvent.click(await screen.findByRole('button', { name: 'Edit availability' }))
  await screen.findByRole('switch', { name: 'Monday' })
}
const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save Availability' }))
const status = () => screen.findByRole('status')

async function addDate(user: ReturnType<typeof userEvent.setup>, date: string) {
  await user.click(screen.getByRole('button', { name: 'Add date-specific hours' }))
  const input = screen.getByLabelText('Date for new date')
  await user.type(input, date)
}

describe('Availability – save success messages', () => {
  it('says "Working hours saved." when only Weekly Hours changed', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await save(user)
    expect(await status()).toHaveTextContent(/^Working hours saved\.$/)
  })

  it('says "Date-specific hours saved." when only Date-Specific Hours changed', async () => {
    const { user } = setup()
    await ready()
    await addDate(user, '2027-02-15')
    await save(user)
    expect(await status()).toHaveTextContent(/^Date-specific hours saved\.$/)
  })

  it('says both in one banner when both changed', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await addDate(user, '2027-02-15')
    await save(user)
    expect(await status()).toHaveTextContent(/^Working hours saved\. Date-specific hours saved\.$/)
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })

  it('says "Availability saved." when nothing changed', async () => {
    const { user } = setup()
    await ready()
    await save(user)
    expect(await status()).toHaveTextContent(/^Availability saved\.$/)
  })

  it('does not count edits that cancel out', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await addDate(user, '2027-02-15')
    await user.click(screen.getByRole('button', { name: 'Remove date 2027-02-15' }))
    await save(user)
    expect(await status()).toHaveTextContent(/^Availability saved\.$/)
  })

  it('moves the baseline after a successful save', async () => {
    const { user } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    await save(user)
    expect(await status()).toHaveTextContent(/^Working hours saved\.$/)

    await ready()
    await save(user)
    expect(await status()).toHaveTextContent(/^Availability saved\.$/)

    await ready()
    await addDate(user, '2027-02-15')
    await save(user)
    expect(await status()).toHaveTextContent(/^Date-specific hours saved\.$/)

    await ready()
    await user.click(screen.getByRole('button', { name: 'Remove date 2027-02-15' }))
    await save(user)
    expect(await status()).toHaveTextContent(/^Date-specific hours saved\.$/)
  })

  it('keeps the baseline when a save fails and shows no success message', async () => {
    const { user, client } = setup()
    await ready()
    await user.click(screen.getByRole('switch', { name: 'Saturday' }))
    client.setSaveFailure(true)
    await save(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    client.setSaveFailure(false)
    await save(user)
    expect(await status()).toHaveTextContent(/^Working hours saved\.$/)
  })
})

describe('saveSuccessMessage – several ranges', () => {
  const week = (monday: Array<{ start: string; end: string }>): Availability => ({
    timeZone: 'UTC',
    weeklyHours: [{ day: 'monday', enabled: true, ranges: monday }],
    dateSpecificHours: [],
  })

  it('counts a change to any range as a Weekly Hours change', () => {
    const baseline = week([{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }])
    const saved = week([{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:30' }])

    expect(saveSuccessMessage(baseline, saved)).toBe('Working hours saved.')
    expect(saveSuccessMessage(baseline, baseline)).toBe('Availability saved.')
  })
})
