import { expect, type Page } from '@playwright/test'

/** A fresh profile opens setup first. Gets past it the quickest way, onto an empty Today. */
export async function skipSetup(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('button', { name: 'Start blank' }).click()
  await (await only(page, 'Skip for now')).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Put it in one line' })).toBeVisible()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Start Telos')).click()
  await expect(page.getByText('Start with one habit')).toBeVisible()
  // Setup starts the app tour, whose cards can sit over the controls a layout check needs to tap.
  await page.evaluate(() => localStorage.removeItem('telos.tour'))
  await page.reload()
  await expect(page.getByText('Start with one habit')).toBeVisible()
}

/** The button, once the previous step has finished sliding away (both steps are on the page during the slide). */
export async function only(page: Page, name: string) {
  const button = page.getByRole('button', { name })
  await expect(button).toHaveCount(1)
  return button
}
