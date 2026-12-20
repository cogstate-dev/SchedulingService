import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  arrangeSchedules,
  arrangeUpdateResponse,
  dateRule,
  hours,
  officeWeek,
  receivedUpdates,
  resetStub,
  schedule,
  utcDate,
  wday,
} from './calendlyStub.ts'
import { openManage } from './navigation.ts'

// Save Availability through the real UI and the real SchedulingService to a stub Calendly.
// The schedules use UTC so that "today" is the same date for the browser, the service and the test.

test.beforeEach(resetStub)

const SAVED = 'Availability saved.'
const WORKING_SAVED = 'Working hours saved.'
const DATE_SAVED = 'Date-specific hours saved.'
const SAVE_FAILED = 'Availability could not be saved. Please try again.'

const save = (page: Page) => page.getByRole('button', { name: 'Save Availability' }).click()

test('saves a Weekly Hours change to the default schedule, and a reload shows it', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openManage(page)
  await expect(page.getByTestId('time-zone')).toHaveText('Time zone: UTC')

  await page.getByLabel('Monday end time').fill('18:30')
  await page.getByRole('switch', { name: 'Tuesday' }).uncheck()
  await page.getByRole('switch', { name: 'Saturday' }).check()
  await page.getByLabel('Saturday start time').fill('10:00')
  await page.getByLabel('Saturday end time').fill('12:00')
  await save(page)
  await expect(page.getByText(WORKING_SAVED)).toBeVisible()

  const [update, ...others] = await receivedUpdates()
  expect(others).toHaveLength(0)
  expect(update?.path).toBe('/user_availability_schedules/E2E')
  expect(update?.body.timezone).toBe('UTC')
  expect(update?.body.rules).toEqual([
    wday('sunday'),
    wday('monday', hours('09:00', '18:30')),
    wday('tuesday'),
    wday('wednesday', hours('09:00', '17:00')),
    wday('thursday', hours('09:00', '17:00')),
    wday('friday', hours('09:00', '17:00')),
    wday('saturday', hours('10:00', '12:00')),
  ])

  // Calendly now holds what was saved; a reload shows it.
  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await openManage(page)
  await expect(page.getByLabel('Monday end time')).toHaveValue('18:30')
  await expect(page.getByRole('switch', { name: 'Tuesday' })).not.toBeChecked()
  await expect(page.getByRole('switch', { name: 'Saturday' })).toBeChecked()
  await expect(page.getByLabel('Saturday start time')).toHaveValue('10:00')
})

test('saves Date-Specific Hours as date rules, and a reload shows them', async ({ page }) => {
  const date = utcDate(10)
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openManage(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  await page.getByRole('button', { name: 'Add date-specific hours' }).click()
  await page.getByLabel('Date for new date').fill(date)
  await page.getByLabel(`Start time for date ${date}`).fill('10:00')
  await page.getByLabel(`End time for date ${date}`).fill('12:15')
  await save(page)
  await expect(page.getByText(DATE_SAVED)).toBeVisible()

  const [update] = await receivedUpdates()
  expect(update?.body.rules).toHaveLength(8)
  expect(update?.body.rules.slice(0, 7).every((r) => r.type === 'wday' && !('date' in r))).toBe(true)
  expect(update?.body.rules[7]).toEqual(dateRule(date, hours('10:00', '12:15')))

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await openManage(page)
  await expect(page.getByLabel(`Date for date ${date}`)).toHaveValue(date)
  await expect(page.getByLabel(`Start time for date ${date}`)).toHaveValue('10:00')
  await expect(page.getByLabel(`End time for date ${date}`)).toHaveValue('12:15')

  // View Availability shows only that date overridden; every other day keeps its Weekly Hours.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'View Availability' }).click()
  const next = page.getByRole('region', { name: 'Next 14 days' })
  await expect(next.getByRole('listitem')).toHaveCount(14)
  await expect(next.getByText('Date-specific', { exact: true })).toHaveCount(1)
  const overridden = next.getByRole('listitem').nth(10)
  await expect(overridden).toContainText('Date-specific')
  await expect(overridden).toContainText(/10:00\sAM\s–\s12:15\sPM/)
})

test('drops a past Date-Specific Hours entry before writing, without an error', async ({ page }) => {
  const future = utcDate(10)
  await arrangeSchedules(
    schedule(true, 'UTC', [...officeWeek(), dateRule('2020-01-01', hours('09:00', '10:00')), dateRule(future, hours('13:00', '14:00'))]),
  )
  await arrangeUpdateResponse(200)
  await openManage(page)
  await expect(page.getByLabel('Date for date 2020-01-01')).toBeVisible()

  await save(page)

  await expect(page.getByText(SAVED)).toBeVisible()
  await expect(page.getByText(SAVE_FAILED)).toHaveCount(0)
  const [update] = await receivedUpdates()
  const dates = update?.body.rules.filter((r) => r.type === 'date')
  expect(dates).toEqual([dateRule(future, hours('13:00', '14:00'))])
})

test('shows the save-failure state when Calendly rejects the save', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(400, { title: 'Invalid Argument', message: 'The hours are not valid.' })
  await openManage(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  await save(page)

  await expect(page.getByText(SAVE_FAILED)).toBeVisible()
  await expect(page.getByText(SAVED)).toHaveCount(0)
  expect(await receivedUpdates()).toHaveLength(1)
})

for (const [status, name] of [
  [500, 'fails'],
  [403, 'refuses the token'],
  [429, 'rate-limits'],
] as const) {
  test(`shows the save-failure state when Calendly ${name} the save`, async ({ page }) => {
    await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
    await arrangeUpdateResponse(status, { title: 'nope' })
    await openManage(page)
    await expect(page.getByTestId('time-zone')).toBeVisible()

    await save(page)

    await expect(page.getByText(SAVE_FAILED)).toBeVisible()
  })
}

test('never overwrites a schedule that became unsupported after it was loaded', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openManage(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  // Someone adds a second interval to Monday in Calendly while the form is open.
  await resetStub()
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'monday')),
      wday('monday', hours('09:00', '12:00'), hours('13:00', '17:00')),
    ]),
  )
  await arrangeUpdateResponse(200)
  await save(page)

  await expect(page.getByText(SAVE_FAILED)).toBeVisible()
  expect(await receivedUpdates()).toHaveLength(0)
})

test('offers no way to save a schedule that is unsupported when loaded', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', [...officeWeek(), dateRule('2026-12-25')]))
  await arrangeUpdateResponse(200)

  await openManage(page)

  await expect(page.getByText("This schedule uses hours this screen can't show. Manage it in Calendly.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save Availability' })).toHaveCount(0)
  expect(await receivedUpdates()).toHaveLength(0)
})
