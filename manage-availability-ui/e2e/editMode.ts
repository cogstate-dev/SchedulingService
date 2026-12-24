import type { Page } from '@playwright/test'

/** Opens the application (it lands on the Availability screen) and turns on edit mode. */
export async function openEdit(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Edit availability' }).click()
}
