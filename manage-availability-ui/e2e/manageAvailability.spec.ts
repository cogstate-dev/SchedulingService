import { expect, test } from '@playwright/test'
import {
  arrangeSchedules,
  arrangeSchedulesResponse,
  dateRule,
  hours,
  officeWeek,
  resetStub,
  schedule,
  wday,
} from './calendlyStub.ts'
import { openEdit } from './editMode.ts'

// The real UI, the real SchedulingService and a stub Calendly HTTP server; each test arranges what Calendly says.

test.beforeEach(resetStub)

const UNSUPPORTED = "This schedule uses hours this screen can't show. Manage it in Calendly."

test('shows the real availability from the default Calendly Schedule in edit mode', async ({ page }) => {
  await arrangeSchedules(
    schedule(false, 'UTC', [wday('monday', hours('01:00', '02:00'))]),
    schedule(true, 'America/Chicago', [
      ...officeWeek().map((r) => (r.type === 'wday' && r.wday === 'sunday' ? wday('sunday', hours('10:00', '12:00')) : r)),
      dateRule('2026-12-24', hours('10:00', '12:00')),
    ]),
  )

  await openEdit(page)

  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: America/Chicago')
  const days = page.getByRole('switch')
  await expect(days).toHaveCount(7)
  await expect(days.nth(0)).toHaveAccessibleName('Monday')
  await expect(days.nth(6)).toHaveAccessibleName('Sunday')
  await expect(page.getByRole('switch', { name: 'Monday' })).toBeChecked()
  await expect(page.getByLabel('Monday start time')).toHaveValue('09:00')
  await expect(page.getByLabel('Monday end time')).toHaveValue('17:00')
  await expect(page.getByRole('switch', { name: 'Saturday' })).not.toBeChecked()
  await expect(page.getByRole('switch', { name: 'Sunday' })).toBeChecked()
  await expect(page.getByLabel('Sunday start time')).toHaveValue('10:00')
  await expect(page.getByLabel('Date for date 2026-12-24')).toHaveValue('2026-12-24')
  await expect(page.getByLabel('Start time for date 2026-12-24')).toHaveValue('10:00')
  await expect(page.getByLabel('End time for date 2026-12-24')).toHaveValue('12:00')
})

test('says a schedule with overlapping weekday intervals is managed in Calendly and shows no form and no Edit', async ({ page }) => {
  await arrangeSchedules(
    schedule(true, 'America/Chicago', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'tuesday')),
      wday('tuesday', hours('09:00', '13:00'), hours('12:00', '17:00')),
    ]),
  )

  await page.goto('/')

  await expect(page.getByText(UNSUPPORTED)).toBeVisible()
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit availability' })).toHaveCount(0)
})

test('treats a date rule with no intervals as unsupported', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', [...officeWeek(), dateRule('2026-12-25')]))

  await page.goto('/')

  await expect(page.getByText(UNSUPPORTED)).toBeVisible()
})

test('shows the load error when the Clinician has no default schedule', async ({ page }) => {
  await arrangeSchedules(schedule(false, 'UTC', officeWeek()))

  await page.goto('/')

  await expect(page.getByText('Availability could not be loaded.')).toBeVisible()
  await expect(page.getByText(UNSUPPORTED)).toHaveCount(0)
})

test('shows the load error when Calendly fails', async ({ page }) => {
  await arrangeSchedulesResponse(500, { title: 'Internal Server Error' })

  await page.goto('/')

  await expect(page.getByText('Availability could not be loaded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
})

test('shows the load error when Calendly rate-limits, and Retry loads once Calendly recovers', async ({ page }) => {
  await arrangeSchedulesResponse(429, { title: 'Too many requests' }, { 'Retry-After': '1' })

  await page.goto('/')
  await expect(page.getByText('Availability could not be loaded.')).toBeVisible()

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await page.getByRole('button', { name: 'Retry' }).click()

  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')
})

test('treats a date rule with two intervals as unsupported', async ({ page }) => {
  await arrangeSchedules(
    schedule(true, 'UTC', [...officeWeek(), dateRule('2026-12-25', hours('09:00', '10:00'), hours('11:00', '12:00'))]),
  )

  await page.goto('/')

  await expect(page.getByText(UNSUPPORTED)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit availability' })).toHaveCount(0)
})
