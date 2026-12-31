import { addDays, dow, fromKey } from '../domain/dates'
import type { YearStats } from '../domain/progress'
import type { DateKey } from '../domain/types'

export { shareImage, type ShareResult } from './share'

/**
 * Share cards, drawn on a canvas: picture, shade, gold medal, serif headline, Telos logo and address.
 * Always dark with gold, so a card looks the same on every phone. Nothing leaves the device unless the person
 * taps Share, and habit names are left off unless they switch them on.
 */
export type CardFormat = 'story' | 'square'
export const CARD_SIZES = { story: { w: 1080, h: 1920 }, square: { w: 1080, h: 1080 } } as const
export type CardKind = 'first-day' | 'first-week' | 'streak-7' | 'streak-30' | 'streak-100' | 'season' | 'challenge' | 'level' | 'year'

export const CARD_ACCENT: Record<CardKind, string> = {
  'first-day': '#F2B24C', 'first-week': '#6CCB6A', 'streak-7': '#FF8A3D', 'streak-30': '#3EC9B8', 'streak-100': '#A98BFA',
  season: '#E08A5B', challenge: '#FF6F61', level: '#6BC1F2', year: '#7C8CF8',
}
export const cardArt = (kind: CardKind): string => `/cards/card-${kind}.webp`

export interface CardOptions { format?: CardFormat; image?: CanvasImageSource | null }
export interface CardText { headline: string; sub: string; kicker?: string; medal?: string; name?: string }

const BG = '#0B1220'
const CREAM = '#EAEFF7'
const MUTED = '#B4C0D6'
const GOLD = '#D9A92E'
const GOLD_LIGHT = '#E8C25A'
const SERIF = '"Newsreader Variable", Georgia, serif'
const SANS = '"Figtree Variable", system-ui, sans-serif'
const ADDRESS = 'telos.pixelnestdev.com'
/** The T from public/logo-mark.svg, in its own units (the glyph is drawn upside down, as in the file). */
const LOGO_T = 'M603.8 1398H870.2V75.6L1044 30.8V0H430V30.8L603.8 75.6ZM1312.4 1362H161.6L279 1384.8L69.2 972.6L38.6 979.6L102.6 1504.8H121L287.2 1410.8L185.6 1430H1288.4L1186.8 1410.8L1353 1504.8H1371.4L1435.4 979.6L1404.8 972.6L1195 1384.8Z'

/** Shortens text with an ellipsis until it fits the width. */
export function fitText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** Centred text that first shrinks to fit, and only then is shortened, so long names never overflow. */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, o: { serif?: boolean; weight?: number; max?: number } = {}) {
  const { serif = false, weight = 500, max = 920 } = o
  const font = (px: number) => `${weight} ${px}px ${serif ? SERIF : SANS}`
  let px = size
  ctx.font = font(px)
  while (px > size * 0.6 && ctx.measureText(s).width > max) ctx.font = font(--px)
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(fitText(ctx, s, max), x, y)
}

function shade(ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, number][]) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  stops.forEach(([at, alpha]) => g.addColorStop(at, `rgba(6,12,26,${alpha})`))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
}

/** The picture, or a drawn range of hills when it cannot be loaded (first use while offline). */
function backdrop(ctx: CanvasRenderingContext2D, format: CardFormat, accent: string, image?: CanvasImageSource | null, strength = 1) {
  const { w, h } = CARD_SIZES[format]
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  // The square keeps more of the scenery than a plain centre crop would.
  const top = format === 'square' ? -220 : 0
  if (image) {
    ctx.globalAlpha = strength
    ctx.drawImage(image, 0, top, 1080, 1920)
  } else {
    ctx.globalAlpha = 0.16 * strength
    ctx.fillStyle = accent
    ctx.beginPath()
    ctx.moveTo(0, h)
    ;[[0, 0.5], [0.18, 0.36], [0.3, 0.43], [0.54, 0.22], [0.72, 0.41], [0.84, 0.33], [1, 0.46]].forEach(([x, y]) => ctx.lineTo(w * x, h * y))
    ctx.lineTo(w, h)
    ctx.fill()
  }
  ctx.restore()
  shade(ctx, w, h, format === 'square' ? [[0, 0], [0.35, 0.2], [0.65, 0.78], [1, 0.96]] : [[0, 0], [0.35, 0.1], [0.55, 0.7], [1, 0.92]])
}

function brand(ctx: CanvasRenderingContext2D, format: CardFormat) {
  const y = format === 'story' ? 1700 : 975
  if (typeof Path2D !== 'undefined') {
    const s = 0.036
    ctx.save()
    ctx.translate(448, y - 40)
    ctx.save()
    ctx.translate(-38.6 * s, 1504.8 * s)
    ctx.scale(s, -s)
    ctx.fillStyle = CREAM
    ctx.fill(new Path2D(LOGO_T))
    ctx.restore()
    ctx.fillStyle = GOLD
    ctx.fillRect(0, 1640 * s, 1396.8 * s, 76 * s)
    ctx.restore()
  }
  text(ctx, 'Telos', 575, y + 18, 52, CREAM, { weight: 600 })
  text(ctx, ADDRESS, 540, y + (format === 'story' ? 90 : 68), 30, MUTED)
}

/** A line drawing for the medals that carry no number. Coordinates are around the medal's centre. */
const EMBLEMS: Partial<Record<CardKind, number[][][]>> = {
  'first-day': [[[-75, 5], [-22, 58], [80, -52]]],
  'first-week': [[[-90, 5], [-48, 47], [30, -37]], [[-10, 30], [8, 47], [90, -37]]],
  season: [[[0, 90], [0, -10]], [[0, 20], [-65, 0], [-80, -55], [-20, -45], [0, 20]], [[0, -10], [20, -75], [80, -80], [65, -20], [0, -10]]],
  challenge: [[[-50, 90], [-50, -85], [70, -55], [20, -20], [70, 15], [-50, 15]]],
}

function medal(ctx: CanvasRenderingContext2D, kind: CardKind, cy: number, label?: string) {
  const cx = 540
  const r = 190
  const gold = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  gold.addColorStop(0, '#F6DC8A')
  gold.addColorStop(0.5, GOLD)
  gold.addColorStop(1, '#A87C14')
  const circle = (radius: number) => { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2) }
  circle(r)
  ctx.fillStyle = 'rgba(8,14,30,0.82)'
  ctx.fill()
  ctx.strokeStyle = gold
  ctx.lineWidth = 18
  ctx.stroke()
  circle(r - 26)
  ctx.strokeStyle = CARD_ACCENT[kind]
  ctx.lineWidth = 4
  ctx.stroke()
  if (label) {
    text(ctx, label, cx, cy + 58, 170, GOLD_LIGHT, { serif: true, max: 270 })
    return
  }
  ctx.strokeStyle = gold
  ctx.lineWidth = 18
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const line of EMBLEMS[kind] ?? []) {
    ctx.beginPath()
    line.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x, cy + y) : ctx.moveTo(cx + x, cy + y)))
    ctx.stroke()
  }
}

/** The shared layout for every milestone. Medal and words sit where both formats keep them. */
export function drawCard(ctx: CanvasRenderingContext2D, kind: CardKind, words: CardText, o: CardOptions = {}) {
  const format = o.format ?? 'story'
  const dy = format === 'story' ? 0 : -420
  backdrop(ctx, format, CARD_ACCENT[kind], o.image)
  medal(ctx, kind, 850 + dy, words.medal)
  if (words.name) text(ctx, words.name, 540, 610 + dy, 48, CREAM, { weight: 600 })
  if (words.kicker) text(ctx, words.kicker.toUpperCase(), 540, 1125 + dy, 34, CARD_ACCENT[kind], { weight: 700 })
  text(ctx, words.headline, 540, 1220 + dy, 92, CREAM, { serif: true })
  text(ctx, words.sub, 540, 1295 + dy, 40, MUTED, { weight: 400 })
  brand(ctx, format)
}

/** Splits text into lines that fit the width, using the current font. */
export function wrapText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, s: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxWidth) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** A quote over the occasion's picture. The words shrink until they fit between the top and the logo. */
export function drawQuoteCard(ctx: CanvasRenderingContext2D, kind: CardKind, quote: { text: string; by: string | null; name?: string }, o: CardOptions = {}) {
  const format = o.format ?? 'story'
  const story = format === 'story'
  backdrop(ctx, format, CARD_ACCENT[kind], o.image)
  ctx.fillStyle = 'rgba(6,12,26,0.45)'
  ctx.fillRect(0, 0, CARD_SIZES[format].w, CARD_SIZES[format].h)
  const room = story ? 800 : 560
  let px = 76
  let lines: string[] = []
  for (; px >= 36; px -= 4) {
    ctx.font = `500 ${px}px ${SERIF}`
    lines = wrapText(ctx, quote.text, 880)
    if (lines.length * px * 1.35 <= room) break
  }
  const step = px * 1.35
  const middle = story ? 960 : 470
  const first = middle - (lines.length * step) / 2 + px
  lines.forEach((line, i) => text(ctx, line, 540, first + i * step, px, CREAM, { serif: true }))
  const end = first + (lines.length - 1) * step
  if (quote.by) text(ctx, quote.by, 540, end + 80, 38, GOLD_LIGHT, { weight: 600 })
  if (quote.name) text(ctx, quote.name, 540, story ? 300 : 90, 44, CREAM, { weight: 600 })
  brand(ctx, format)
}

export const streakKind = (days: number): CardKind => (days >= 100 ? 'streak-100' : days >= 30 ? 'streak-30' : 'streak-7')

export function drawMilestoneCard(ctx: CanvasRenderingContext2D, milestone: number, message: string, newBest = false, o: CardOptions = {}, who: { name?: string; habit?: string } = {}) {
  drawCard(ctx, streakKind(milestone), { medal: String(milestone), headline: `${milestone}-day streak`, sub: message, kicker: who.habit ?? (newBest ? 'A new best streak' : undefined), name: who.name }, o)
}

/** Where a date sits in the year grid: a column (week) and a row (weekday, in the person's week order). */
export function gridSpot(jan1: DateKey, key: DateKey, weekStart: 0 | 1): { col: number; row: number } {
  const offset = (dow(jan1) - weekStart + 7) % 7
  const days = Math.round((fromKey(key).getTime() - fromKey(jan1).getTime()) / 86_400_000)
  return { col: Math.floor((days + offset) / 7), row: (days + offset) % 7 }
}

export function drawYearCard(ctx: CanvasRenderingContext2D, s: YearStats, opts: { showName: boolean; weekStart: 0 | 1; today: DateKey; name?: string } & CardOptions) {
  const format = opts.format ?? 'story'
  const story = format === 'story'
  backdrop(ctx, format, CARD_ACCENT.year, opts.image, 0.55)
  const y = story
    ? { title: 230, year: 400, count: 720, label: 800, stat: 1030, statLabel: 1085, top: 1190, grid: 1340 }
    : { title: 80, year: 205, count: 420, label: 480, stat: 630, statLabel: 675, top: 745, grid: 790 }
  text(ctx, opts.name ? `${opts.name} · TELOS YEAR` : 'TELOS YEAR', 540, y.title, 36, CARD_ACCENT.year, { weight: 700 })
  text(ctx, String(s.year), 540, y.year, story ? 170 : 130, GOLD_LIGHT, { serif: true })
  text(ctx, String(s.completed), 540, y.count, story ? 250 : 180, CREAM, { serif: true })
  text(ctx, s.completed === 1 ? 'habit completed' : 'habits completed', 540, y.label, 42, MUTED)

  const stats: [number, string][] = [[s.bestStreak, 'best streak'], [s.perfectDays, 'perfect days'], [s.activeDays, 'active days']]
  stats.forEach(([n, label], i) => {
    const x = 220 + i * 320
    text(ctx, String(n), x, y.stat, story ? 100 : 76, CREAM, { serif: true, max: 280 })
    text(ctx, label, x, y.statLabel, 30, MUTED)
  })

  if (opts.showName && s.topHabit) text(ctx, `Most done: ${s.topHabit.name}`, 540, y.top, 38, CREAM)

  // The year as a grid of days, one column per week.
  const jan1 = `${s.year}-01-01`
  const left = 80
  const pitch = (1080 - left * 2) / 53
  const size = pitch - 3
  for (let i = 0; i < 366; i++) {
    const key = addDays(jan1, i)
    if (key.slice(0, 4) !== String(s.year) || key > opts.today) continue
    const level = s.levels[key] ?? 0
    const { col, row } = gridSpot(jan1, key, opts.weekStart)
    ctx.fillStyle = level === 2 ? GOLD : level === 1 ? '#5BA8CF' : 'rgba(255,255,255,0.12)'
    ctx.fillRect(left + col * pitch, y.grid + row * pitch, size, size)
  }
  brand(ctx, format)
}

/** The card's picture. Null when it cannot be fetched in time; the drawn hills stand in. */
export function loadArt(kind: CardKind, timeoutMs = 8000, src = cardArt(kind)): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') return resolve(null)
    const img = new Image()
    const done = (value: HTMLImageElement | null) => { clearTimeout(timer); resolve(value) }
    const timer = setTimeout(() => done(null), timeoutMs)
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.crossOrigin = 'anonymous'
    img.src = src
  })
}

/** Draws a card onto a fresh canvas and returns a PNG. Null when the browser has no canvas. */
export async function renderCardBlob(kind: CardKind, draw: (ctx: CanvasRenderingContext2D, o: Required<CardOptions>) => void, format: CardFormat = 'story', art?: string): Promise<Blob | null> {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = CARD_SIZES[format].w
  canvas.height = CARD_SIZES[format].h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  try { await Promise.all([document.fonts?.load(`500 100px ${SERIF}`), document.fonts?.load(`600 40px ${SANS}`)]) } catch { /* fallback fonts are fine */ }
  draw(ctx, { format, image: await loadArt(kind, 8000, art) })
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}

export interface WinnerWords { place?: number; others?: string; title: string; name: string; score: string; league?: string }

/** The league winner card: navy and gold, theme art, laurel around the portrait. */
export function drawWinnerCard(ctx: CanvasRenderingContext2D, words: WinnerWords, photo: CanvasImageSource & { width: number; height: number } | null, o: CardOptions = {}) {
  const format = o.format ?? 'story'
  const story = format === 'story'
  backdrop(ctx, format, GOLD, o.image, 0.45)
  const cy = story ? 780 : 420
  const r = story ? 210 : 160
  const metal = words.place === 2 ? '#c3ccda' : words.place === 3 ? '#c78d5c' : GOLD_LIGHT
  ctx.fillStyle = metal
  // Laurel: leaves up both sides, open at the top
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
    const a = Math.PI / 2 + side * (0.25 + i * 0.27)
    ctx.save()
    ctx.translate(540 + Math.cos(a) * (r + 48), cy + Math.sin(a) * (r + 48))
    ctx.rotate(a + side * 1.1)
    ctx.beginPath()
    ctx.ellipse(0, 0, 40, 15, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // Portrait, cropped to a circle; the initial stands in without a picture
  ctx.save()
  ctx.beginPath()
  ctx.arc(540, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = '#132042'
  ctx.fill()
  ctx.clip()
  if (photo) {
    const side = Math.min(photo.width, photo.height)
    ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, 540 - r, cy - r, r * 2, r * 2)
  } else text(ctx, words.name.slice(0, 1).toUpperCase(), 540, cy + r * 0.35, r, GOLD_LIGHT, { serif: true })
  ctx.restore()
  ctx.strokeStyle = metal
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.arc(540, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  const y = cy + r + (story ? 200 : 130)
  text(ctx, words.title.toUpperCase(), 540, y, 40, metal, { weight: 700 })
  text(ctx, words.name, 540, y + 100, story ? 96 : 76, CREAM, { serif: true })
  text(ctx, words.score, 540, y + 170, 40, MUTED, { weight: 400 })
  if (words.league) text(ctx, words.league, 540, story ? y + 245 : 80, 40, CREAM, { weight: 600 })
  if (words.others) text(ctx, words.others, 540, y + (story ? 320 : 225), 34, MUTED, { weight: 400 })
  brand(ctx, format)
}
