import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AvailabilityClientProvider } from './AvailabilityClientProvider'
import { ApiError, UnsupportedScheduleError } from './availabilityErrors'
import { ManageAvailability } from './ManageAvailability'
import { createMockAvailabilityClient } from './mockAvailabilityClient'

function renderWithLoadFailure(error: Error) {
  const client = createMockAvailabilityClient({ latencyMs: 0 })
  client.loadAvailability = () => Promise.reject(error)
  render(
    <AvailabilityClientProvider client={client}>
      <ManageAvailability />
    </AvailabilityClientProvider>,
  )
}

describe('Manage Availability – load failures', () => {
  it('says an unsupported schedule is managed in Calendly, with no form and no Save', async () => {
    renderWithLoadFailure(new UnsupportedScheduleError())

    expect(
      await screen.findByText("This schedule uses hours this screen can't show. Manage it in Calendly."),
    ).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Availability' })).not.toBeInTheDocument()
    expect(screen.queryByText('Availability could not be loaded.', { exact: false })).not.toBeInTheDocument()
  })

  it('shows the load error with Retry for any other failure', async () => {
    renderWithLoadFailure(new ApiError(502))

    expect(await screen.findByText('Availability could not be loaded.', { exact: false })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(screen.queryByText("This schedule uses hours this screen can't show.", { exact: false })).not.toBeInTheDocument()
  })
})
