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
import { openEdit } from './editMode.ts'

// Edit, Save and Cancel on the Availability screen through the real UI and the real SchedulingService to a stub Calendly.
// The schedules use UTC so that "today" is the same date for the browser, the service and the test.

test.beforeEach(resetStub)

const SAVED = 'Availability saved.'
const WORKING_SAVED = 'Working hours saved.'
const DATE_SAVED = 'Date-specific hours saved.'
const SAVE_FAILED = 'Availability could not be saved. Please try again.'

const save = (page: Page) => page.getByRole('button', { name: 'Save Availability' }).click()
const section = (page: Page, name: string) => page.getByRole('region', { name })
const weeklyRows = (page: Page) => section(page, 'Weekly hours').getByRole('listitem')

/** The first date from tomorrow on that falls Monday to Friday, with its weekday name. */
function upcomingWeekday() {
  for (let days = 1; days <= 14; days++) {
    const date = utcDate(days)
    const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
    if (!['Saturday', 'Sunday'].includes(weekday)) return { date, weekday, days }
  }
  throw new Error('unreachable')
}

test('saves a Weekly Hours change to the default schedule, returns to view mode, and a reload shows it', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openEdit(page)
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

  // Back in view mode, showing the saved hours.
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit availability' })).toBeVisible()
  await expect(weeklyRows(page).nth(0)).toHaveText(/^Monday9:00\sAM\s–\s6:30\sPM$/)
  await expect(weeklyRows(page).nth(1)).toHaveText('TuesdayUnavailable')
  await expect(weeklyRows(page).nth(5)).toHaveText(/^Saturday10:00\sAM\s–\s12:00\sPM$/)

  // Calendly now holds what was saved; a reload shows the same hours.
  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await page.goto('/')
  await expect(weeklyRows(page).nth(0)).toHaveText(/^Monday9:00\sAM\s–\s6:30\sPM$/)
  await expect(weeklyRows(page).nth(1)).toHaveText('TuesdayUnavailable')
  await expect(weeklyRows(page).nth(5)).toHaveText(/^Saturday10:00\sAM\s–\s12:00\sPM$/)
})

test('saves Date-Specific Hours as date rules; view mode shows them replacing only that date, also after a reload', async ({ page }) => {
  const special = upcomingWeekday()
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openEdit(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  await page.getByRole('button', { name: 'Add date-specific hours' }).click()
  await page.getByLabel('Date for new date').fill(special.date)
  await page.getByLabel(`Start time for date ${special.date}`).fill('10:00')
  await page.getByLabel(`End time for date ${special.date}`).fill('12:15')
  await save(page)
  await expect(page.getByText(DATE_SAVED)).toBeVisible()

  const [update] = await receivedUpdates()
  expect(update?.body.rules).toHaveLength(8)
  expect(update?.body.rules.slice(0, 7).every((r) => r.type === 'wday' && !('date' in r))).toBe(true)
  expect(update?.body.rules[7]).toEqual(dateRule(special.date, hours('10:00', '12:15')))

  const expectView = async () => {
    const dateSpecific = section(page, 'Date-Specific Hours').getByRole('listitem')
    await expect(dateSpecific).toHaveCount(1)
    await expect(dateSpecific).toContainText(/10:00\sAM\s–\s12:15\sPM/)
    await expect(dateSpecific).toContainText(
      new RegExp(`Replaces your ${special.weekday} weekly hours \\(9:00\\sAM\\s–\\s5:00\\sPM\\) on this date\\.`),
    )
    // The weekly pattern is unchanged: that weekday still shows its normal hours.
    await expect(weeklyRows(page)).toHaveCount(7)
    await expect(weeklyRows(page).filter({ hasText: special.weekday })).toHaveText(/9:00\sAM\s–\s5:00\sPM$/)
    await expect(weeklyRows(page).nth(5)).toHaveText('SaturdayUnavailable')
    await expect(weeklyRows(page).nth(6)).toHaveText('SundayUnavailable')
  }
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expectView()

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await page.goto('/')
  await expectView()
})

test('Cancel discards unsaved edits and shows the original hours, without sending a save', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openEdit(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  await page.getByLabel('Monday end time').fill('18:30')
  await page.getByRole('switch', { name: 'Saturday' }).check()
  await page.getByRole('button', { name: 'Add date-specific hours' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()

  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toHaveCount(0)
  await expect(weeklyRows(page).nth(0)).toHaveText(/^Monday9:00\sAM\s–\s5:00\sPM$/)
  await expect(weeklyRows(page).nth(5)).toHaveText('SaturdayUnavailable')
  await expect(section(page, 'Date-Specific Hours').getByText('No date-specific hours.')).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
  expect(await receivedUpdates()).toHaveLength(0)
})

test('drops a past Date-Specific Hours entry before writing, without an error', async ({ page }) => {
  const future = utcDate(10)
  await arrangeSchedules(
    schedule(true, 'UTC', [...officeWeek(), dateRule('2020-01-01', hours('09:00', '10:00')), dateRule(future, hours('13:00', '14:00'))]),
  )
  await arrangeUpdateResponse(200)
  await openEdit(page)
  await expect(page.getByLabel('Date for date 2020-01-01')).toBeVisible()

  await save(page)

  await expect(page.getByText(SAVED)).toBeVisible()
  await expect(page.getByText(SAVE_FAILED)).toHaveCount(0)
  const [update] = await receivedUpdates()
  const dates = update?.body.rules.filter((r) => r.type === 'date')
  expect(dates).toEqual([dateRule(future, hours('13:00', '14:00'))])
})

test('shows the save-failure state and stays in edit mode when Calendly rejects the save', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(400, { title: 'Invalid Argument', message: 'The hours are not valid.' })
  await openEdit(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  await page.getByLabel('Monday end time').fill('18:30')
  await save(page)

  await expect(page.getByText(SAVE_FAILED)).toBeVisible()
  await expect(page.getByText(SAVED)).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveCount(0)
  // Still in edit mode with the edit intact.
  await expect(page.getByRole('button', { name: 'Save Availability' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible()
  await expect(page.getByLabel('Monday end time')).toHaveValue('18:30')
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
    await openEdit(page)
    await expect(page.getByTestId('time-zone')).toBeVisible()

    await save(page)

    await expect(page.getByText(SAVE_FAILED)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save Availability' })).toBeVisible()
  })
}

test('never overwrites a schedule that became unsupported after it was loaded', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openEdit(page)
  await expect(page.getByTestId('time-zone')).toBeVisible()

  // Someone adds an overlapping interval to Monday in Calendly while the form is open.
  await resetStub()
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'monday')),
      wday('monday', hours('09:00', '13:00'), hours('12:00', '17:00')),
    ]),
  )
  await arrangeUpdateResponse(200)
  await save(page)

  await expect(page.getByText(SAVE_FAILED)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save Availability' })).toBeVisible()
  expect(await receivedUpdates()).toHaveLength(0)
})

test('offers no way to edit or save a schedule that is unsupported when loaded', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', [...officeWeek(), dateRule('2026-12-25')]))
  await arrangeUpdateResponse(200)

  await page.goto('/')

  await expect(page.getByText("This schedule uses hours this screen can't show. Manage it in Calendly.")).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit availability' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save Availability' })).toHaveCount(0)
  expect(await receivedUpdates()).toHaveLength(0)
})

test('shows two ranges on Monday, saves a changed range with both intervals, and a reload shows both', async ({ page }) => {
  const monday = [wday('monday', hours('09:00', '12:00'), hours('13:00', '17:00'))]
  const week = (rules: ReturnType<typeof wday>[]) => [
    ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'monday')),
    ...rules,
  ]
  await arrangeSchedules(schedule(true, 'UTC', week(monday)))
  await arrangeUpdateResponse(200)

  await page.goto('/')
  await expect(weeklyRows(page).nth(0).locator('.range-list > span')).toHaveText([
    /^9:00\sAM\s–\s12:00\sPM$/,
    /^1:00\sPM\s–\s5:00\sPM$/,
  ])

  await page.getByRole('button', { name: 'Edit availability' }).click()
  await expect(page.getByLabel('Monday range 1 start time')).toHaveValue('09:00')
  await expect(page.getByLabel('Monday range 2 end time')).toHaveValue('17:00')
  await page.getByLabel('Monday range 2 end time').fill('17:30')
  await save(page)
  await expect(page.getByText(WORKING_SAVED)).toBeVisible()

  const [update, ...others] = await receivedUpdates()
  expect(others).toHaveLength(0)
  const savedMonday = update?.body.rules.find((r) => r.type === 'wday' && r.wday === 'monday')
  expect(savedMonday).toEqual(wday('monday', hours('09:00', '12:00'), hours('13:00', '17:30')))
  await expect(page.getByRole('switch')).toHaveCount(0)
  await expect(weeklyRows(page).nth(0).locator('.range-list > span')).toHaveText([
    /^9:00\sAM\s–\s12:00\sPM$/,
    /^1:00\sPM\s–\s5:30\sPM$/,
  ])

  // Calendly now holds what was saved; a reload shows both ranges.
  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await page.goto('/')
  await expect(weeklyRows(page).nth(0).locator('.range-list > span')).toHaveText([
    /^9:00\sAM\s–\s12:00\sPM$/,
    /^1:00\sPM\s–\s5:30\sPM$/,
  ])
})

test('flags an overlapping range and blocks Save until it is fixed; touching ranges save', async ({ page }) => {
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'monday')),
      wday('monday', hours('09:00', '12:00'), hours('13:00', '17:00')),
    ]),
  )
  await arrangeUpdateResponse(200)
  await openEdit(page)

  await page.getByLabel('Monday range 2 start time').fill('11:30')

  await expect(page.getByText(/^Overlaps the .* range\.$/)).toHaveCount(2)
  await expect(page.getByLabel('Monday range 2 start time')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByRole('button', { name: 'Save Availability' })).toBeDisabled()
  expect(await receivedUpdates()).toHaveLength(0)

  await page.getByLabel('Monday range 2 start time').fill('12:00')
  await expect(page.getByText(/Overlaps/)).toHaveCount(0)
  await save(page)
  await expect(page.getByText(WORKING_SAVED)).toBeVisible()
  const [update] = await receivedUpdates()
  expect(update?.body.rules.find((r) => r.type === 'wday' && r.wday === 'monday')).toEqual(
    wday('monday', hours('09:00', '12:00'), hours('12:00', '17:00')),
  )
})

const mondayRule = (rules: Array<{ type: string; wday?: string }>) =>
  rules.find((r) => r.type === 'wday' && r.wday === 'monday')

test('adds a second range to a weekday and saves it; the PATCH carries both intervals and a reload shows both', async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await arrangeUpdateResponse(200)
  await openEdit(page)

  await page.getByRole('button', { name: 'Add time range to Monday' }).click()
  await expect(page.getByLabel('Monday range 2 start time')).toHaveValue('18:00')
  await expect(page.getByLabel('Monday range 2 end time')).toHaveValue('19:00')
  await save(page)
  await expect(page.getByText(WORKING_SAVED)).toBeVisible()

  const [update, ...others] = await receivedUpdates()
  expect(others).toHaveLength(0)
  expect(mondayRule(update!.body.rules)).toEqual(wday('monday', hours('09:00', '17:00'), hours('18:00', '19:00')))
  await expect(page.getByRole('switch')).toHaveCount(0)
  const expectBoth = () =>
    expect(weeklyRows(page).nth(0).locator('.range-list > span')).toHaveText([
      /^9:00\sAM\s–\s5:00\sPM$/,
      /^6:00\sPM\s–\s7:00\sPM$/,
    ])
  await expectBoth()

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await page.goto('/')
  await expectBoth()
})

test('removes one of two ranges and saves it; the PATCH carries one interval and a reload shows one', async ({ page }) => {
  await arrangeSchedules(
    schedule(true, 'UTC', [
      ...officeWeek().filter((r) => !(r.type === 'wday' && r.wday === 'monday')),
      wday('monday', hours('09:00', '12:00'), hours('13:00', '17:00')),
    ]),
  )
  await arrangeUpdateResponse(200)
  await openEdit(page)

  await page.getByRole('button', { name: 'Remove Monday range 1' }).click()
  // The remaining range is the day's only one: no remove control, plain names.
  await expect(page.getByRole('button', { name: /^Remove Monday/ })).toHaveCount(0)
  await expect(page.getByLabel('Monday start time')).toHaveValue('13:00')
  await save(page)
  await expect(page.getByText(WORKING_SAVED)).toBeVisible()

  const [update, ...others] = await receivedUpdates()
  expect(others).toHaveLength(0)
  expect(mondayRule(update!.body.rules)).toEqual(wday('monday', hours('13:00', '17:00')))
  await expect(weeklyRows(page).nth(0)).toHaveText(/^Monday1:00\sPM\s–\s5:00\sPM$/)

  await resetStub()
  await arrangeSchedules(schedule(true, 'UTC', update!.body.rules))
  await page.goto('/')
  await expect(weeklyRows(page).nth(0)).toHaveText(/^Monday1:00\sPM\s–\s5:00\sPM$/)
})

test("offers no remove control for a day's last range, and none on disabled days", async ({ page }) => {
  await arrangeSchedules(schedule(true, 'UTC', officeWeek()))
  await openEdit(page)

  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add time range to Monday' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add time range to Saturday' })).toHaveCount(0)
})
