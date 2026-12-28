/**
 * Validates the quote bank (content/quotes/telos-quotes-final.json). The tests import this, so a bad
 * quote fails the build. Can also be run by hand: `node scripts/validate-quotes.mjs`.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const MAX_LENGTH = 160
export const KINDS = ['classic', 'proverb', 'original']
export const MOMENTS = ['any', 'morning', 'evening']
export const TONES = ['steady', 'focus', 'start', 'gentle', 'resilience', 'celebrate', 'rest']
export const OCCASIONS = ['perfect', 'return', 'week', 'season']
const CONFIDENCE = ['high', 'medium']
const BANK_PATH = new URL('../content/quotes/telos-quotes-final.json', import.meta.url)

export function loadBank() {
  return JSON.parse(readFileSync(BANK_PATH, 'utf8'))
}

const filled = (v) => typeof v === 'string' && v.trim() !== ''
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const ENDINGS = /[.!?…][”’)]?$/

/** Returns a list of problems; an empty list means the bank is valid. */
export function validateQuotes(bank) {
  if (!Array.isArray(bank)) return ['The bank is not a list.']
  const errors = []
  const ids = new Set()
  const texts = new Set()

  bank.forEach((q, i) => {
    const where = `#${i + 1}${q && q.id ? ` (${q.id})` : ''}`
    const err = (msg) => errors.push(`${where}: ${msg}`)
    if (!q || typeof q !== 'object') return err('is not an object')

    if (!filled(q.id)) err('id is missing')
    else if (ids.has(q.id)) err(`duplicate id ${q.id}`)
    else ids.add(q.id)

    if (!filled(q.text)) err('text is empty')
    else {
      const key = norm(q.text)
      if (texts.has(key)) err('duplicate text')
      else texts.add(key)
      if (q.text.length > MAX_LENGTH) err(`text is ${q.text.length} characters, over ${MAX_LENGTH}`)
      if (!ENDINGS.test(q.text.trim())) err('text should end with . ! ? or …')
      if (/['"]/.test(q.text)) err('text should use curly quotes and apostrophes (’ “ ”), not straight ones')
    }

    if (!Array.isArray(q.tone) || q.tone.length === 0 || !q.tone.every((t) => TONES.includes(t))) err(`tone must be a non-empty list of: ${TONES.join(', ')}`)
    if (!MOMENTS.includes(q.moment)) err(`moment must be one of: ${MOMENTS.join(', ')}`)
    if (q.occasion !== undefined && !OCCASIONS.includes(q.occasion)) err(`occasion must be one of: ${OCCASIONS.join(', ')}`)
    if (!KINDS.includes(q.kind)) err(`kind must be one of: ${KINDS.join(', ')}`)
    if (typeof q.faith !== 'boolean') err('faith must be true or false')
    if (!CONFIDENCE.includes(q.confidence)) err('confidence must be high or medium')

    if (q.kind === 'original') {
      if (q.author || q.source) err('an original line has no author or source')
      if (q.confidence !== 'high') err('an original line is always high confidence')
    } else if (q.kind === 'classic') {
      if (!filled(q.author)) err('a classic needs an author')
      if (!filled(q.source)) err('a classic needs a source')
    } else if (q.kind === 'proverb') {
      if (!(filled(q.author) && /^(?:[\p{L}-]+ )?proverb$/iu.test(q.author.trim()))) err('a proverb is credited as "Proverb" (or a nationality plus "proverb")')
      if (q.source) err('a proverb has no source')
    }
  })
  return errors
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = validateQuotes(loadBank())
  if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
  console.log('Quote bank OK')
}
