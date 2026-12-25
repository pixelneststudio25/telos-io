import { expect, test, type Page } from '@playwright/test'
import { skipSetup } from './helpers'

/**
 * Pass 6 layout checks. The production preview starts empty, so each test boots the app once (creating the
 * database), writes a realistic set of habits, logs, a challenge and history straight into IndexedDB, then reloads.
 */
const widths = [320, 375, 414, 768, 1280]

async function seed(page: Page, opts: { activeChallenge: boolean }) {
  await skipSetup(page)
  await page.evaluate(async ({ activeChallenge }) => {
    const pad = (n: number) => String(n).padStart(2, '0')
    const key = (offset: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
    const base = { type: 'done', days: [0, 1, 2, 3, 4, 5, 6], daysMode: 'set', goal: 1, minutes: 10, items: [], timeOfDay: 'anytime', allowedMisses: 0, trackStreak: true, createdAt: key(60) }
    const habits = [
      { ...base, id: 'h1', name: 'Read for twenty minutes', icon: 'book', hue: 200, order: 0 },
      { ...base, id: 'h2', name: 'Morning walk', icon: 'walking', hue: 140, order: 1 },
      { ...base, id: 'h3', name: 'Stretch', icon: 'stretch', hue: 30, order: 2 },
      { ...base, id: 'w1', name: 'Long run', icon: 'running', hue: 10, order: 3, weeklyTarget: 2 },
    ]
    const logs: object[] = []
    for (let off = 1; off <= 55; off++) for (const [i, h] of habits.slice(0, 3).entries()) if (off <= 9 || (off + i) % 6 !== 0) logs.push({ habitId: h.id, date: key(off), done: true })
    const challenges: object[] = [{ id: 'old', name: 'Seven days', length: 7, habitIds: ['h1'], startsAt: key(40), completedAt: key(34), closeoutSeenAt: key(34) }]
    if (activeChallenge) challenges.push({ id: 'now', name: 'Thirty days of showing up', length: 30, habitIds: ['h1', 'h2'], startsAt: key(4) })
    const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open('telos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
    const put = (store: string, rows: object[]) => new Promise<void>((res, rej) => { const tx = db.transaction(store, 'readwrite'); const s = tx.objectStore(store); s.clear(); rows.forEach((row) => s.put(row)); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error) })
    // Without badge markers the app marks everything seeded as already seen, so no ceremony covers the screen.
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('kv', 'readwrite'); const kv = tx.objectStore('kv'); const get = kv.get('settings')
      get.onsuccess = () => { const row = get.result; delete row.value.rewards; kv.put(row) }
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error)
    })
    await put('habits', habits); await put('logs', logs); await put('challenges', challenges)
    db.close()
  }, opts)
  await page.reload()
  await page.waitForLoadState('networkidle')
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
const open = (page: Page, tab: string) => page.getByRole('button', { name: tab, exact: true }).click()

for (const scheme of ['light', 'dark'] as const) {
  for (const width of widths) {
    test(`Progress and challenges fit at ${width}px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 800 })
      await seed(page, { activeChallenge: true })

      // Today carousel with the challenge card.
      await expect(page.getByTestId('challenge-today-card')).toBeVisible()
      expect(await overflow(page)).toBe(0)

      await open(page, 'Progress')
      await expect(page.getByRole('tab', { name: 'Week' })).toBeVisible()
      await expect(page.getByTestId('challenge-section')).toBeVisible()
      await expect(page.getByTestId('progress-badges')).toBeVisible()
      expect(await overflow(page)).toBe(0)
      await page.screenshot({ path: `test-results/pass6-progress-${scheme}-${width}.png`, fullPage: true })

      // Detail, then history.
      await page.getByTestId('challenge-card').click()
      await expect(page.getByTestId('challenge-hero')).toBeVisible()
      expect(await overflow(page)).toBe(0)
      await page.screenshot({ path: `test-results/pass6-challenge-${scheme}-${width}.png`, fullPage: true })
      await page.getByRole('button', { name: 'Back' }).click()
      await page.getByRole('button', { name: 'Challenge history' }).click()
      await expect(page.getByRole('heading', { name: 'Challenge history' })).toBeVisible()
      expect(await overflow(page)).toBe(0)
    })

    test(`Start sheet fits at ${width}px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.setViewportSize({ width, height: 800 })
      await seed(page, { activeChallenge: false })
      await open(page, 'Progress')
      await page.getByRole('button', { name: 'Start a challenge' }).click()
      await expect(page.getByRole('dialog', { name: 'Start a challenge' })).toBeVisible()
      expect(await overflow(page)).toBe(0)
      await page.screenshot({ path: `test-results/pass6-start-${scheme}-${width}.png` })
    })
  }
}

test('touch targets on the Challenges block are at least 48px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await seed(page, { activeChallenge: false })
  await open(page, 'Progress')
  const buttons = page.getByTestId('challenge-section').getByRole('button')
  const count = await buttons.count()
  expect(count).toBeGreaterThan(0)
  for (let i = 0; i < count; i++) {
    // Layout height, so a card still scaling in does not read a fraction short.
    expect(await buttons.nth(i).evaluate((el: HTMLElement) => el.offsetHeight)).toBeGreaterThanOrEqual(48)
  }
})

test('reduced motion: Progress and the challenge detail still render and fit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 800 })
  await seed(page, { activeChallenge: true })
  await open(page, 'Progress')
  await page.getByTestId('challenge-card').click()
  await expect(page.getByTestId('challenge-hero')).toBeVisible()
  expect(await overflow(page)).toBe(0)
})
