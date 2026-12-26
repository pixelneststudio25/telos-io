import { expect, test, type Page } from '@playwright/test'
import { skipSetup } from './helpers'

const widths = [320, 375, 414, 768, 1280]
const PAGES = ['Appearance', 'Reward style', 'Week starts on', 'Haptics', 'Add button side', 'Reminders', 'Back up now', 'Restore', 'Export CSV', 'Storage status', 'Seasons', 'Pause', 'How Telos works', 'What’s new']

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

async function openYou(page: Page) {
  await skipSetup(page)
  await page.getByRole('button', { name: 'You' }).first().click()
  await expect(page.getByRole('heading', { level: 2, name: 'Look and feel' })).toBeVisible()
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of widths) {
    test(`You: no horizontal scroll on the hub and every page at ${width}px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 800 })
      await openYou(page)
      expect(await overflow(page)).toBe(0)
      for (const name of PAGES) {
        await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click()
        await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible()
        expect(await overflow(page), `${name} overflows at ${width}`).toBe(0)
        await page.getByRole('button', { name: /back/i }).first().click()
      }
      await page.screenshot({ path: `test-results/pass7-you-${scheme}-${width}.png`, fullPage: true })
    })

    test(`Reminders: every control is at least 48 px tall at ${width}px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 800 })
      await openYou(page)
      await page.getByRole('button', { name: /^Reminders/ }).first().click()
      await expect(page.getByTestId('reminder-status')).toBeVisible()
      const small = await page.evaluate(() => {
        const root = document.getElementById('scroller') ?? document.body
        return [...root.querySelectorAll<HTMLElement>('button, [role="switch"]')]
          .filter((el) => el.offsetParent !== null && !el.closest('[data-testid="edge-swipe"]'))
          .map((el) => ({ label: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30), h: Math.round(el.getBoundingClientRect().height) }))
          .filter((x) => x.h < 48)
      })
      expect(small).toEqual([])
      await page.screenshot({ path: `test-results/pass7-reminders-${scheme}-${width}.png`, fullPage: true })
    })
  }
}

test('Reminders: reduced motion still opens and closes pages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 800 })
  await openYou(page)
  await page.getByRole('button', { name: /^Reminders/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Reminders' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 2, name: 'Look and feel' })).toBeVisible()
})
