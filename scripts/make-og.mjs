// Renders the social share image (1900 x 1400) from scripts/og/og.html with the app's real fonts.
// Usage: npm run og   (needs `npm ci` first, and Playwright's Chromium, which `npm run e2e` already installs)
import { chromium } from '@playwright/test'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const W = 1900
const H = 1400
const MAX_BYTES = 300_000 // WhatsApp and some other apps skip larger preview images

function fontFace(pkg, family) {
  const dir = join(root, 'node_modules/@fontsource-variable', pkg, 'files')
  const files = readdirSync(dir).filter((f) => /-latin-(opsz|wght)-normal\.woff2$/.test(f))
  const file = files.find((f) => f.includes('-opsz-')) ?? files[0]
  if (!file) throw new Error(`No latin font file found for ${pkg}`)
  const b64 = readFileSync(join(dir, file)).toString('base64')
  return `@font-face { font-family: "${family}"; font-weight: 200 900; font-style: normal; src: url(data:font/woff2;base64,${b64}) format("woff2"); }`
}

const logo = readFileSync(join(root, 'public/logo-mark.svg'), 'utf8').replace('color="#0F1B33"', 'color="#EAEFF7"')
const html = readFileSync(join(root, 'scripts/og/og.html'), 'utf8')
  .replace('/*FONTS*/', `${fontFace('figtree', 'Figtree Variable')}\n${fontFace('newsreader', 'Newsreader Variable')}`)
  .replace('<!--LOGO-->', logo)

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  let quality = 92
  let buf
  do { buf = await page.screenshot({ type: 'jpeg', quality }); quality -= 4 } while (buf.length > MAX_BYTES && quality >= 60)
  const out = join(root, 'public/og-image.jpg')
  writeFileSync(out, buf)
  console.log(`Wrote public/og-image.jpg (${W}x${H}, ${(buf.length / 1024).toFixed(0)} KB, quality ${quality + 4})`)
} finally {
  await browser.close()
}
