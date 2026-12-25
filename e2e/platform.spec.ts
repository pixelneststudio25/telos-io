import { expect, test } from '@playwright/test'

test('The manifest is linked and installable', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBe('/manifest.webmanifest')
  const res = await request.get(href!)
  expect(res.ok()).toBe(true)
  const m = await res.json()
  expect(m.display).toBe('standalone')
  expect(m.shortcuts.map((s: { url: string }) => s.url)).toEqual(['/?add=1', '/?next=1'])
  for (const icon of m.icons) expect((await request.get(icon.src)).ok()).toBe(true)
})

test('The service worker takes control and saves the app', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const names = await page.evaluate(() => caches.keys())
  expect(names.some((n) => n.startsWith('telos-shell-'))).toBe(true)
})

test('Shortcut addresses open the saved app offline', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  for (const path of ['/?add=1', '/?next=1']) {
    await page.goto(path)
    await expect(page.locator('#root')).not.toBeEmpty({ timeout: 10_000 })
  }
})
