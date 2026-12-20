import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  arrangeAvailableTimes,
  arrangeAvailableTimesResponse,
  arrangeEventType,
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

// View Availability through the real UI and the real SchedulingService to a stub Calendly.
// The schedules use UTC so that "today" is the same date for the browser, the service and the test.

test.beforeEach(resetStub)

const UNSUPPORTED = "This schedule uses hours this screen can't show. Manage it in Calendly."

const section = (page: Page, name: string) => page.getByRole('region', { name })
const meetingTimes = (page: Page) => section(page, 'Available Meeting Times')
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

test('is the landing page and shows hours, date-specific hours, the next 14 days and meeting times', async ({ page }) => {
  const special = upcomingWeekday()
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'sunday')),
      wday('sunday', hours('10:00', '12:00')),
      dateRule(special.date, hours('13:00', '15:00')),
    ]),
  )
  await arrangeEventType(30)
  await arrangeAvailableTimes(`${utcDate(1)}T09:00:00Z`, `${utcDate(1)}T10:00:00Z`)

  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'View Availability', level: 1 })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: 'View Availability' })).toHaveAttribute('aria-current', 'page')
  await expect(nav(page).getByRole('button')).toHaveText(['Home', 'View Availability', 'Manage Availability'])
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

  const next = section(page, 'Next 14 days').getByRole('listitem')
  await expect(next).toHaveCount(14)
  await expect(section(page, 'Next 14 days').getByText('Date-specific', { exact: true })).toHaveCount(1)
  const highlighted = next.nth(special.days)
  await expect(highlighted).toContainText('Date-specific')
  await expect(highlighted).toContainText(/1:00\sPM\s–\s3:00\sPM/)

  await expect(meetingTimes(page).getByRole('listitem')).toHaveText([
    /^9:00\sAM\s–\s9:30\sAM$/,
    /^10:00\sAM\s–\s10:30\sAM$/,
  ])

  // Read-only: nothing to edit or save.
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(page.locator('input')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toHaveCount(0)
})

test('shows the empty state, not an error, when the Clinician has nothing set', async ({ page }) => {
  const none = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((d) => wday(d))
  await arrangeSchedules(schedule(true, 'UTC', none))
  await arrangeEventType(30)
  await arrangeAvailableTimes()

  await page.goto('/')

  await expect(section(page, 'Weekly hours').getByText('Unavailable')).toHaveCount(7)
  await expect(section(page, 'Date-Specific Hours').getByText('No date-specific hours.')).toBeVisible()
  await expect(section(page, 'Next 14 days').getByText('Unavailable')).toHaveCount(14)
  await expect(meetingTimes(page).getByText('No available meeting times.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('shows the load error with Retry, and Retry loads once Calendly recovers', async ({ page }) => {
  await arrangeSchedulesResponse(500, { title: 'Internal Server Error' })

  await page.goto('/')

  await expect(page.getByText('Availability could not be loaded.')).toBeVisible()
  await expect(meetingTimes(page)).toHaveCount(0)

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimes()
  await page.getByRole('button', { name: 'Retry' }).click()

  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')
})

test('isolates a meeting-times error in its own section while the rest of the screen shows', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimesResponse(500, { title: 'Internal Server Error' })

  await page.goto('/')

  await expect(meetingTimes(page).getByText('Available meeting times could not be loaded.')).toBeVisible()
  await expect(meetingTimes(page).getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.getByText('Availability could not be loaded.')).toHaveCount(0)
  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')
  await expect(section(page, 'Weekly hours').getByRole('listitem')).toHaveCount(7)
  await expect(section(page, 'Next 14 days').getByRole('listitem')).toHaveCount(14)
})

test('says an unsupported schedule is managed in Calendly, with no hours sections', async ({ page }) => {
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'tuesday')),
      wday('tuesday', hours('09:00', '12:00'), hours('13:00', '17:00')),
    ]),
  )
  await arrangeEventType(30)
  await arrangeAvailableTimes(`${utcDate(1)}T09:00:00Z`)

  await page.goto('/')

  await expect(page.getByText(UNSUPPORTED)).toBeVisible()
  await expect(page.getByText('Availability could not be loaded.')).toHaveCount(0)
  await expect(section(page, 'Weekly hours')).toHaveCount(0)
  await expect(section(page, 'Next 14 days')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit availability' })).toBeVisible()
  // The meeting times come from Calendly's own slots, so they still show.
  await expect(meetingTimes(page).getByRole('listitem')).toHaveText([/^9:00\sAM\s–\s9:30\sAM$/])
})

test('moves between View Availability and Manage Availability, keeping Manage editable', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeEventType(30)
  await arrangeAvailableTimes()
  await page.goto('/')
  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')

  await page.getByRole('button', { name: 'Edit availability' }).click()
  await expect(page.getByRole('heading', { name: 'Manage Availability', level: 1 })).toBeVisible()
  await expect(nav(page).getByRole('button', { name: 'Manage Availability' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('switch')).toHaveCount(7)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toBeVisible()

  await page.getByRole('main').getByRole('button', { name: 'View availability' }).click()
  await expect(page.getByRole('heading', { name: 'View Availability', level: 1 })).toBeVisible()
  await expect(section(page, 'Weekly hours')).toBeVisible()

  await nav(page).getByRole('button', { name: 'Manage Availability' }).click()
  await nav(page).getByRole('button', { name: 'View Availability' }).click()
  await expect(page.getByRole('heading', { name: 'View Availability', level: 1 })).toBeVisible()
})
