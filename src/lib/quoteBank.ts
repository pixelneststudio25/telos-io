import type { Quote } from '../domain/quotes'

/**
 * The quote bank is its own chunk, fetched the first time Today wants a quote (the shell starts the fetch while
 * the splash is showing, so it is normally there before Today draws). It is part of the precache, so it works offline.
 */
let cache: readonly Quote[] | null = null
let pending: Promise<readonly Quote[]> | null = null

/** The bank if it has already loaded, else null. */
export const loadedQuotes = (): readonly Quote[] | null => cache

export function loadQuotes(): Promise<readonly Quote[]> {
  if (cache) return Promise.resolve(cache)
  pending ??= import('../../content/quotes/telos-quotes-final.json')
    .then((m) => (cache = m.default as unknown as Quote[]))
    .catch(() => { pending = null; return [] as readonly Quote[] })
  return pending
}

export const resetQuoteBankForTests = () => { cache = null; pending = null }
