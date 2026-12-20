import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { ManageAvailability } from './ManageAvailability'
import { createMockAvailabilityClient } from './mockAvailabilityClient'

function setup() {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  render(
    <AvailabilityClientProvider client={client}>
      <ManageAvailability />
    </AvailabilityClientProvider>,
  )
  return { client, user: userEvent.setup() }
}

const ready = () => screen.findByRole('switch', { name: 'Monday' })
const save = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save Availability' }))
const status = () => screen.findByRole('status')

async function addDate(user: ReturnType<typeof userEvent.setup>, date: string) {
  await user.click(screen.getByRole('button', { name: 'Add date-specific hours' }))
  const input = screen.getByLabelText('Date for new date')
  await user.type(input, date)
}

describe('Manage Availability – save success messages', () => {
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

    await save(user)
    expect(await status()).toHaveTextContent(/^Availability saved\.$/)

    await addDate(user, '2027-02-15')
    await save(user)
    expect(await status()).toHaveTextContent(/^Date-specific hours saved\.$/)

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
