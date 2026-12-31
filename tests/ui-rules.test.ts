import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []))
/** See docs/UI-RULES.md. Comments are stripped first, so they may name what is banned. */
const banned: [string, RegExp][] = [
  ['native select', /<select[\s>]/],
  ['native date or time input', /type=["'](date|time|datetime-local|month|week)["']/],
  ['browser dialog', /window\.(confirm|alert|prompt)\(|(^|[^.\w])(confirm|alert)\(\s*['"`]/m],
  ['tap again to confirm', /tap again/i],
  ['copy confirmed by inline text instead of a toast', /set\w+\(['"`][^'"`]*copied/i],
]

describe('UI rules', () => {
  it('keeps the focus ring rules that stop rectangles on fields', () => {
    const css = readFileSync('src/styles/app.css', 'utf8')
    expect(css).toContain('textarea:focus-visible { outline: none; }')
    expect(css).toContain('[class*="rounded"]:has(> input')
  })
  it('no per-field focus outline or ring classes', () => {
    const hits = files('src').filter((f) => /<(input|textarea)\b[^\n]*focus(-visible)?:(outline|ring)-(?!none)/.test(readFileSync(f, 'utf8')))
    expect(hits).toEqual([])
  })
  it.each(banned)('no %s', (_name, pattern) => {
    const hits = files('src').filter((f) => pattern.test(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')))
    expect(hits).toEqual([])
  })
})
