import { expect, test } from '@playwright/test'

const widths = [320, 375, 414, 768, 1280]
for (const scheme of ['light', 'dark'] as const) {
  for (const width of widths) {
    test(`no horizontal scroll at ${width}px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')
      const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
      expect(scroll).toBe(client)
      await page.getByRole('button', { name: 'Habits' }).click()
      await expect(page.getByRole('tablist', { name: 'Habits sections' })).toBeVisible()
      const habitsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(habitsOverflow).toBe(0)
      await page.getByRole('tab', { name: 'seasons' }).click()
      await expect(page.locator('#habits-tabpanel-seasons')).toBeVisible()
      const seasonsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(seasonsOverflow).toBe(0)
      await page.screenshot({ path: `test-results/pass5-habits-seasons-${scheme}-${width}.png`, fullPage: true })
    })
  }
}
