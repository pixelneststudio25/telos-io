import { addDays, dow, fromKey } from '../domain/dates'
import type { YearStats } from '../domain/progress'
import type { DateKey } from '../domain/types'
import { downloadBlob } from './download'

/**
 * Share cards, drawn on a canvas. Branded (always dark with gold), so a card looks the same on every phone.
 * Nothing leaves the device unless the person taps Share, and habit names are left off unless they switch them on.
 */
export const YEAR_SIZE = { w: 1080, h: 1350 } as const
export const MILESTONE_SIZE = { w: 1080, h: 1080 } as const
export const BADGE_SIZE = { w: 1080, h: 1080 } as const

const BG = '#0B1220'
const CREAM = '#EAEFF7'
const MUTED = '#93A0B8'
const GOLD = '#D9A92E'
const ACCENT = '#5BA8CF'
const SERIF = '"Newsreader Variable", Georgia, serif'
const SANS = '"Figtree Variable", system-ui, sans-serif'

/** Shortens text with an ellipsis until it fits the width. */
export function fitText(ctx: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

function backdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, w, h)
  const g = ctx.createRadialGradient(w / 2, 0, 20, w / 2, 0, w)
  g.addColorStop(0, 'rgba(217,169,46,0.22)')
  g.addColorStop(1, 'rgba(217,169,46,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // A faint teal range along the foot of every card: the climb.
  ctx.fillStyle = 'rgba(69,196,179,0.14)'
  ctx.beginPath()
  ctx.moveTo(0, h)
  ;[[0, 0.86], [0.18, 0.78], [0.3, 0.83], [0.54, 0.68], [0.72, 0.82], [0.84, 0.76], [1, 0.85]].forEach(([x, y]) => ctx.lineTo(w * x, h * y))
  ctx.lineTo(w, h)
  ctx.closePath()
  ctx.fill()
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center') {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(s, x, y)
}

const brand = (ctx: CanvasRenderingContext2D, w: number, y: number) => text(ctx, 'Telos', w / 2, y, `600 40px ${SANS}`, MUTED)

export function drawMilestoneCard(ctx: CanvasRenderingContext2D, milestone: number, message: string, newBest = false) {
  const { w, h } = MILESTONE_SIZE
  backdrop(ctx, w, h)
  ctx.strokeStyle = GOLD
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.arc(w / 2, 470, 300, 0, Math.PI * 2)
  ctx.stroke()
  text(ctx, String(milestone), w / 2, 560, `500 300px ${SERIF}`, GOLD)
  text(ctx, 'day streak', w / 2, 860, `600 64px ${SANS}`, CREAM)
  text(ctx, fitText(ctx, newBest ? 'A new best streak' : message, 900), w / 2, 940, `400 40px ${SANS}`, MUTED)
  brand(ctx, w, 1020)
}

/** A new-badge card: the badge's name in gold inside a ring, with what it means underneath. */
export function drawBadgeCard(ctx: CanvasRenderingContext2D, title: string, note: string) {
  const { w, h } = BADGE_SIZE
  backdrop(ctx, w, h)
  ctx.strokeStyle = GOLD
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.arc(w / 2, 470, 300, 0, Math.PI * 2)
  ctx.stroke()
  text(ctx, 'New badge', w / 2, 330, `600 44px ${SANS}`, MUTED)
  const size = title.length <= 14 ? 110 : 76
  ctx.font = `500 ${size}px ${SERIF}`
  text(ctx, fitText(ctx, title, 520), w / 2, 500, `500 ${size}px ${SERIF}`, GOLD)
  ctx.font = `400 44px ${SANS}`
  text(ctx, fitText(ctx, note, 900), w / 2, 860, `400 44px ${SANS}`, CREAM)
  brand(ctx, w, 1020)
}

/** Where a date sits in the year grid: a column (week) and a row (weekday, in the person's week order). */
export function gridSpot(jan1: DateKey, key: DateKey, weekStart: 0 | 1): { col: number; row: number } {
  const offset = (dow(jan1) - weekStart + 7) % 7
  const days = Math.round((fromKey(key).getTime() - fromKey(jan1).getTime()) / 86_400_000)
  return { col: Math.floor((days + offset) / 7), row: (days + offset) % 7 }
}

export function drawYearCard(ctx: CanvasRenderingContext2D, s: YearStats, opts: { showName: boolean; weekStart: 0 | 1; today: DateKey }) {
  const { w, h } = YEAR_SIZE
  backdrop(ctx, w, h)
  text(ctx, 'TELOS YEAR', w / 2, 130, `600 36px ${SANS}`, MUTED)
  text(ctx, String(s.year), w / 2, 290, `500 160px ${SERIF}`, GOLD)
  text(ctx, String(s.completed), w / 2, 530, `500 220px ${SERIF}`, CREAM)
  text(ctx, s.completed === 1 ? 'habit completed' : 'habits completed', w / 2, 595, `500 42px ${SANS}`, MUTED)

  const stats: [number, string][] = [[s.bestStreak, 'best streak'], [s.perfectDays, 'perfect days'], [s.activeDays, 'active days']]
  stats.forEach(([n, label], i) => {
    const x = 180 + i * 360
    text(ctx, String(n), x, 790, `500 100px ${SERIF}`, CREAM)
    text(ctx, label, x, 840, `500 30px ${SANS}`, MUTED)
  })

  if (opts.showName && s.topHabit) text(ctx, fitText(ctx, `Most done: ${s.topHabit.name}`, 900), w / 2, 940, `500 38px ${SANS}`, CREAM)

  // The year as a grid of days, one column per week.
  const jan1 = `${s.year}-01-01`
  const left = 80
  const pitch = (w - left * 2) / 53
  const size = pitch - 3
  const top = 1020
  for (let i = 0; i < 366; i++) {
    const key = addDays(jan1, i)
    if (key.slice(0, 4) !== String(s.year) || key > opts.today) continue
    const level = s.levels[key] ?? 0
    const { col, row } = gridSpot(jan1, key, opts.weekStart)
    ctx.fillStyle = level === 2 ? GOLD : level === 1 ? ACCENT : 'rgba(255,255,255,0.09)'
    ctx.fillRect(left + col * pitch, top + row * pitch, size, size)
  }
  brand(ctx, w, 1270)
}

/** Draws a card onto a fresh canvas and returns a PNG. Null when the browser has no canvas. */
export async function renderCardBlob(size: { w: number; h: number }, draw: (ctx: CanvasRenderingContext2D) => void): Promise<Blob | null> {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = size.w
  canvas.height = size.h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  try { await document.fonts?.load(`500 100px ${SERIF}`) } catch { /* the fallback serif is fine */ }
  draw(ctx)
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}

export type ShareResult = 'shared' | 'saved' | 'cancelled' | 'failed'

/** Opens the phone's share sheet with the image. Where that is unavailable, saves the image instead. */
export async function shareImage(blob: Blob, filename: string, message: string): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  try {
    const file = new File([blob], filename, { type: 'image/png' })
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], text: message })
      return 'shared'
    }
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') return 'cancelled'
  }
  try { downloadBlob(filename, blob); return 'saved' } catch { return 'failed' }
}
