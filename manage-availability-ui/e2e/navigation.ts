import type { Page } from '@playwright/test'

/** Opens the application (which lands on View Availability) and goes to Manage Availability. */
export async function openManage(page: Page) {
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Manage Availability' }).click()
}
