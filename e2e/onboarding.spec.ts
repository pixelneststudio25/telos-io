import { expect, test, type Page } from '@playwright/test'
import { only } from './helpers'

/**
 * Pass 8 gate (P8.3). Every test starts from a fresh browser profile, so the app is on its first run.
 * Written against the built app (`npm run e2e` builds and previews it). Screenshots go to test-results/.
 */
const widths = [320, 375, 414, 768, 1280]
const WATER = 'Drink a glass of water'

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const settle = (page: Page) => page.waitForTimeout(700) // the sideways slide is 0.32 s plus the starter stagger

async function fresh(page: Page) {
  await page.goto('/')
  await expect(h1(page, 'What are you working toward?')).toBeVisible({ timeout: 10_000 })
  await settle(page)
}

/** Controls under 44 px tall on the current screen. Visible buttons, checkboxes, radios and text fields only. */
const smallTargets = (page: Page) => page.evaluate(() => {
  const root = document.querySelector<HTMLElement>('.fixed.inset-0') ?? document.body
  return [...root.querySelectorAll<HTMLElement>('button, [role="checkbox"], [role="radio"], input')]
    .filter((el) => el.offsetParent !== null && !el.classList.contains('sr-only') && !el.closest('[aria-hidden="true"]'))
    .map((el) => ({ label: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30), h: Math.round(el.getBoundingClientRect().height) }))
    .filter((x) => x.h < 44)
})

async function audit(page: Page, label: string, shot: string) {
  await settle(page)
  expect(await overflow(page), `${label}: horizontal scroll`).toBe(0)
  expect(await smallTargets(page), `${label}: targets under 44 px`).toEqual([])
  await page.screenshot({ path: `test-results/pass8-${shot}.png`, fullPage: true })
}

for (const scheme of ['light', 'dark'] as const) {
  for (const width of widths) {
    test(`Setup: every step fits and every target is 44 px or more at ${width}px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 800 })
      await fresh(page)
      const tag = `${scheme}-${width}`
      await audit(page, 'Welcome', `welcome-${tag}`)
      await page.getByRole('button', { name: 'Get started' }).click()
      await expect(h1(page, 'What do you want to work on?')).toBeVisible()
      await page.getByRole('checkbox', { name: /^Body/ }).click()
      await page.getByRole('checkbox', { name: /^Mind/ }).click()
      await audit(page, 'Areas', `areas-${tag}`)
      await (await only(page, 'Continue')).click()
      await expect(h1(page, 'Pick a few to begin')).toBeVisible()
      await page.getByRole('checkbox', { name: WATER }).click()
      await page.getByRole('tab', { name: 'Mind' }).click()
      await page.getByRole('checkbox', { name: 'Take three slow breaths' }).click()
      await audit(page, 'Starters (with When? chips)', `starters-${tag}`)
      await (await only(page, 'Continue')).click()
      await expect(h1(page, 'What should we call you?')).toBeVisible()
      await page.getByLabel('Your name').fill('Ada Obi')
      await expect(page.getByTestId('greeting-preview')).toContainText('Ada')
      await audit(page, 'Name', `name-${tag}`)
      await (await only(page, 'Continue')).click()
      await expect(h1(page, 'Put it in one line')).toBeVisible()
      await audit(page, 'Intention', `intention-${tag}`)
      await (await only(page, 'Continue')).click()
      await expect(h1(page, 'You’re set, Ada')).toBeVisible()
      await audit(page, 'You’re set', `ready-${tag}`)
      await page.getByRole('button', { name: 'Start Telos' }).click()
      await expect(page.getByRole('checkbox', { name: `Mark ${WATER} done` })).toBeVisible()
      await expect(page.getByTestId('tour-card')).toBeVisible()
      await settle(page)
      expect(await overflow(page), 'First Today: horizontal scroll').toBe(0)
      await page.screenshot({ path: `test-results/pass8-today-${tag}.png`, fullPage: true })
    })
  }
}

test('Setup: the Name step stays usable at 320 px with the keyboard open', async ({ page }) => {
  // A short viewport stands in for the on-screen keyboard. The real keyboard is on the device checklist.
  await page.setViewportSize({ width: 320, height: 380 })
  await fresh(page)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('button', { name: 'Start blank' }).click()
  await expect(h1(page, 'What should we call you?')).toBeVisible()
  const input = page.getByLabel('Your name')
  await input.focus()
  await expect(input).toBeInViewport()
  await expect(await only(page, 'Continue')).toBeInViewport()
  await input.fill('Ada')
  await (await only(page, 'Continue')).click()
  await expect(h1(page, 'Put it in one line')).toBeVisible()
  await page.getByLabel('Your intention').focus()
  await expect(page.getByLabel('Your intention')).toBeInViewport()
  await expect(await only(page, 'Continue')).toBeInViewport()
})

test('Setup: reduced motion still completes the whole flow', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('checkbox', { name: /^Body/ }).click()
  await (await only(page, 'Continue')).click()
  await page.getByRole('checkbox', { name: WATER }).click()
  await (await only(page, 'Continue')).click()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Start Telos')).click()
  await expect(page.getByRole('checkbox', { name: `Mark ${WATER} done` })).toBeVisible()
})

test('Setup: can be done by keyboard alone, and focus moves to each step title', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
  const focusIsTitle = (name: string) => expect.poll(() => page.evaluate(() => document.activeElement?.tagName === 'H1' ? document.activeElement.textContent : null)).toBe(name)
  await page.getByRole('button', { name: 'Get started' }).focus()
  await page.keyboard.press('Enter')
  await focusIsTitle('What do you want to work on?')
  await page.getByRole('checkbox', { name: /^Body/ }).focus()
  await page.keyboard.press('Space')
  await (await only(page, 'Continue')).focus()
  await page.keyboard.press('Enter')
  await focusIsTitle('Pick a few to begin')
  await page.getByRole('checkbox', { name: WATER }).focus()
  await page.keyboard.press('Space')
  await (await only(page, 'Continue')).focus()
  await page.keyboard.press('Enter')
  await focusIsTitle('What should we call you?')
  await page.getByLabel('Your name').focus()
  await page.keyboard.type('Ada')
  await page.keyboard.press('Enter')
  await focusIsTitle('Put it in one line')
  await page.getByLabel('Your intention').focus()
  await page.keyboard.press('Enter')
  await focusIsTitle('You’re set, Ada')
  await (await only(page, 'Start Telos')).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('checkbox', { name: `Mark ${WATER} done` })).toBeVisible()
})

test('Skip path: everything skipped lands on the empty Today, then one name prompt on You', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('button', { name: 'Start blank' }).click()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Start Telos')).click()
  await expect(page.getByText('Start with one habit')).toBeVisible()
  await expect(page.getByTestId('tour-card')).toHaveCount(0)
  await page.getByRole('button', { name: 'You' }).first().click()
  await expect(page.getByTestId('name-prompt')).toBeVisible()
  await page.getByRole('button', { name: 'Today' }).first().click()
  await page.getByRole('button', { name: 'You' }).first().click()
  await expect(page.getByTestId('name-prompt')).toHaveCount(0)
})

test('Back path: Back and the phone’s Back button go one step back and keep the picks', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('checkbox', { name: /^Body/ }).click()
  await (await only(page, 'Continue')).click()
  await page.getByRole('checkbox', { name: WATER }).click()
  await (await only(page, 'Back')).click()
  await expect(h1(page, 'What do you want to work on?')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^Body/ })).toHaveAttribute('aria-checked', 'true')
  await (await only(page, 'Continue')).click()
  await expect(page.getByRole('checkbox', { name: WATER })).toHaveAttribute('aria-checked', 'true')
  await page.goBack()
  await expect(h1(page, 'What do you want to work on?')).toBeVisible()
  await (await only(page, 'Back')).click()
  await expect(h1(page, 'What are you working toward?')).toBeVisible()
})

test('Draft survives a reload and resumes the same step with the same picks', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('checkbox', { name: /^Body/ }).click()
  await (await only(page, 'Continue')).click()
  await page.getByRole('checkbox', { name: WATER }).click()
  await page.reload()
  await expect(h1(page, 'Pick a few to begin')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('checkbox', { name: WATER })).toHaveAttribute('aria-checked', 'true')
})

test('Offline: setup completes with the network cut mid-session', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await fresh(page)
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Get started' }).click()
  await page.getByRole('checkbox', { name: /^Body/ }).click()
  await (await only(page, 'Continue')).click()
  await page.getByRole('checkbox', { name: WATER }).click()
  await (await only(page, 'Continue')).click()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Skip for now')).click()
  await (await only(page, 'Start Telos')).click()
  await expect(page.getByRole('checkbox', { name: `Mark ${WATER} done` })).toBeVisible()
})

// Pass 10: the service worker keeps the app, so a cold start with no network still opens setup.
test('Offline: a cold start with no network still opens setup', async ({ page, context }) => {
  await page.goto('/')
  await expect(h1(page, 'What are you working toward?')).toBeVisible({ timeout: 10_000 })
  // Wait until the worker is controlling the page, which means everything is saved.
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await expect(h1(page, 'What are you working toward?')).toBeVisible({ timeout: 10_000 })
})

test('The 60-second test: fresh profile to first completed habit', async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 800 })
  let taps = 0
  const tap = async (target: ReturnType<Page['getByRole']>) => { taps++; await target.click() }
  const start = Date.now()
  await page.goto('/')
  await expect(h1(page, 'What are you working toward?')).toBeVisible({ timeout: 10_000 })
  await tap(page.getByRole('button', { name: 'Get started' }))
  await tap(page.getByRole('checkbox', { name: /^Body/ }))
  await tap(await only(page, 'Continue'))
  await tap(page.getByRole('checkbox', { name: WATER }))
  await tap(await only(page, 'Continue'))
  await tap(await only(page, 'Skip for now'))
  await tap(await only(page, 'Skip for now'))
  await tap(await only(page, 'Start Telos'))
  await expect(page.getByTestId('tour-card')).toBeVisible()
  await tap(page.getByRole('checkbox', { name: `Mark ${WATER} done` }))
  await expect(page.getByText(`${WATER} done`)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tap the circle' })).toHaveCount(0)
  const scriptedMs = Date.now() - start
  // User time modelled as 3 s per tap plus 8 s of reading across the flow. The budget is 60 s.
  const modelledSeconds = taps * 3 + 8
  info.annotations.push({ type: 'taps', description: String(taps) }, { type: 'scripted-ms', description: String(scriptedMs) }, { type: 'modelled-user-seconds', description: String(modelledSeconds) })
  expect(taps).toBeLessThanOrEqual(9)
  expect(modelledSeconds).toBeLessThanOrEqual(60)
  expect(scriptedMs).toBeLessThan(20_000)
})
