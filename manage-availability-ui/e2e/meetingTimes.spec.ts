import { expect, test } from '@playwright/test'
import {
  arrangeAvailableTimes,
  arrangeAvailableTimesResponse,
  arrangeEventType,
  arrangeSchedules,
  officeWeek,
  receivedAvailableTimesQueries,
  resetStub,
  schedule,
} from './calendlyStub.ts'
import { openManage } from './navigation.ts'

// Available Meeting Times through the real UI and the real SchedulingService to a stub Calendly.
// Slots are arranged in UTC; the schedule's time zone (America/Chicago, UTC-6 in December) decides what the screen shows.

test.beforeEach(resetStub)

const section = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: 'Available Meeting Times' })

test('shows the configured event type’s slots in the schedule’s time zone, grouped by date', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'America/Chicago', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimes('2026-12-22T15:00:00Z', '2026-12-21T16:00:00Z', '2026-12-21T15:00:00Z')

  await openManage(page)

  const monday = section(page).getByRole('group', { name: 'Monday, December 21, 2026' })
  await expect(monday.getByRole('listitem')).toHaveText([/^9:00\sAM\s–\s9:30\sAM$/, /^10:00\sAM\s–\s10:30\sAM$/])
  const tuesday = section(page).getByRole('group', { name: 'Tuesday, December 22, 2026' })
  await expect(tuesday.getByRole('listitem')).toHaveText([/^9:00\sAM\s–\s9:30\sAM$/])
  await expect(section(page).getByRole('group')).toHaveCount(2)
})

test('asks Calendly for the configured event type from now to at most 31 days ahead, in one window', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimes('2026-12-21T09:00:00Z')
  const before = Date.now()

  await openManage(page)
  await expect(section(page).getByRole('listitem')).toHaveCount(1)

  // The dev server may render the section twice, so each request is checked rather than counted.
  const queries = await receivedAvailableTimesQueries()
  expect(queries.length).toBeGreaterThan(0)
  for (const query of queries) {
    expect(query.get('event_type')).toBe('https://api.calendly.com/event_types/E2E')
    const start = Date.parse(query.get('start_time')!)
    const end = Date.parse(query.get('end_time')!)
    expect(start).toBeGreaterThan(before - 60_000)
    expect(start).toBeLessThanOrEqual(Date.now())
    expect(end - start).toBeLessThanOrEqual(31 * 24 * 60 * 60 * 1000)
    expect(end - start).toBeGreaterThan(30 * 24 * 60 * 60 * 1000)
  }
})

test('says there are no available meeting times when Calendly has no slots', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimes()

  await openManage(page)

  await expect(section(page).getByText('No available meeting times.')).toBeVisible()
})

test('shows only the meeting times section’s error when Calendly fails, and the rest of the screen works', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimesResponse(500, { title: 'Internal Server Error' })

  await openManage(page)

  await expect(section(page).getByText('Available meeting times could not be loaded.')).toBeVisible()
  await expect(page.getByText('Availability could not be loaded.')).toHaveCount(0)
  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')
  await expect(page.getByRole('switch')).toHaveCount(7)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toBeVisible()
})

test('Retry loads the slots once Calendly recovers from a rate limit', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimesResponse(429, { title: 'Too many requests' }, { 'Retry-After': '1' })
  await openManage(page)
  await expect(section(page).getByText('Available meeting times could not be loaded.')).toBeVisible()

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimes('2026-12-21T09:00:00Z')
  await section(page).getByRole('button', { name: 'Retry' }).click()

  await expect(section(page).getByRole('listitem')).toHaveCount(1)
})
