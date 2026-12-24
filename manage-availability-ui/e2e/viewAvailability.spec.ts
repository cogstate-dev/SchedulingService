import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  arrangeSchedules,
  arrangeSchedulesResponse,
  dateRule,
  hours,
  officeWeek,
  resetStub,
  schedule,
  utcDate,
  wday,
} from './calendlyStub.ts'

// The Availability screen in view mode through the real UI and the real SchedulingService to a stub Calendly.
// The schedules use UTC so that "today" is the same date for the browser, the service and the test.

test.beforeEach(resetStub)

const UNSUPPORTED = "This schedule uses hours this screen can't show. Manage it in Calendly."

const section = (page: Page, name: string) => page.getByRole('region', { name })
const nav = (page: Page) => page.getByRole('navigation', { name: 'Main' })

/** The first date from tomorrow on that falls Monday to Friday, with its weekday name. */
function upcomingWeekday() {
  for (let days = 1; days <= 7; days++) {
    const date = utcDate(days)
    const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
    if (!['Saturday', 'Sunday'].includes(weekday)) return { date, weekday, days }
  }
  throw new Error('unreachable')
}

test('is the landing page and shows the saved hours and date-specific hours, without the removed sections', async ({ page }) => {
  const special = upcomingWeekday()
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'sunday')),
      wday('sunday', hours('10:00', '12:00')),
      dateRule(special.date, hours('13:00', '15:00')),
    ]),
  )

  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'Availability', level: 1 })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: 'Availability' })).toHaveAttribute('aria-current', 'page')
  await expect(nav(page).getByRole('button')).toHaveText(['Home', 'Availability'])
  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')

  const weekly = section(page, 'Weekly hours').getByRole('listitem')
  await expect(weekly).toHaveCount(7)
  await expect(weekly.nth(0)).toHaveText(/^Monday9:00\sAM\s–\s5:00\sPM$/)
  await expect(weekly.nth(5)).toHaveText('SaturdayUnavailable')
  await expect(weekly.nth(6)).toHaveText(/^Sunday10:00\sAM\s–\s12:00\sPM$/)

  const dateSpecific = section(page, 'Date-Specific Hours').getByRole('listitem')
  await expect(dateSpecific).toHaveCount(1)
  await expect(dateSpecific).toContainText(/1:00\sPM\s–\s3:00\sPM/)
  await expect(dateSpecific).toContainText(
    new RegExp(`Replaces your ${special.weekday} weekly hours \\(9:00\\sAM\\s–\\s5:00\\sPM\\) on this date\\.`),
  )

  await expect(section(page, 'Next 14 days')).toHaveCount(0)
  await expect(section(page, 'Available Meeting Times')).toHaveCount(0)

  // Read-only: nothing to edit or save until Edit availability.
  await expect(page.getByRole('button', { name: 'Edit availability' })).toBeVisible()
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(page.locator('input')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toHaveCount(0)
})

test('shows the empty state, not an error, when the Clinician has nothing set', async ({ page }) => {
  const none = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((d) => wday(d))
  await arrangeSchedules(schedule(true, 'UTC', none))

  await page.goto('/')

  await expect(section(page, 'Weekly hours').getByText('Unavailable')).toHaveCount(7)
  await expect(section(page, 'Date-Specific Hours').getByText('No date-specific hours.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('shows the load error with Retry, and Retry loads once Calendly recovers', async ({ page }) => {
  await arrangeSchedulesResponse(500, { title: 'Internal Server Error' })

  await page.goto('/')

  await expect(page.getByText('Availability could not be loaded.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit availability' })).toHaveCount(0)

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await page.getByRole('button', { name: 'Retry' }).click()

  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')
  await expect(page.getByRole('button', { name: 'Edit availability' })).toBeVisible()
})

test('says an unsupported schedule is managed in Calendly, with no hours sections and no Edit', async ({ page }) => {
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'tuesday')),
      wday('tuesday', hours('09:00', '13:00'), hours('12:00', '17:00')),
    ]),
  )

  await page.goto('/')

  await expect(page.getByText(UNSUPPORTED)).toBeVisible()
  await expect(page.getByText('Availability could not be loaded.')).toHaveCount(0)
  await expect(section(page, 'Weekly hours')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit availability' })).toHaveCount(0)
})

test('shows every time range of a weekday in start-time order, and lists them in the replacement wording', async ({ page }) => {
  const nextMonday = [1, 2, 3, 4, 5, 6, 7]
    .map((days) => utcDate(days))
    .find((date) => new Date(`${date}T00:00:00Z`).getUTCDay() === 1)!
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday')),
      wday('sunday'),
      wday('monday', hours('13:00', '17:00'), hours('09:00', '12:00')),
      wday('tuesday', hours('09:00', '17:00')),
      wday('wednesday', hours('09:00', '17:00')),
      wday('thursday', hours('09:00', '17:00')),
      wday('friday', hours('09:00', '17:00')),
      wday('saturday'),
      dateRule(nextMonday, hours('10:00', '11:00')),
    ]),
  )

  await page.goto('/')

  const monday = section(page, 'Weekly hours').getByRole('listitem').nth(0)
  await expect(monday.locator('.range-list > span')).toHaveText([/^9:00\sAM\s–\s12:00\sPM$/, /^1:00\sPM\s–\s5:00\sPM$/])
  await expect(page.getByRole('button', { name: 'Edit availability' })).toBeVisible()
  await expect(section(page, 'Date-Specific Hours')).toHaveText(
    /Replaces your Monday weekly hours \(9:00\sAM\s–\s12:00\sPM, 1:00\sPM\s–\s5:00\sPM\) on this date\./,
  )
})
