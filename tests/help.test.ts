import { describe, expect, it } from 'vitest'
import { ARTICLES, TOPICS, search } from '../src/app/help/articles'
import { PAGE_TITLES } from '../src/app/you/pages'

describe('help articles', () => {
  it('have unique ids, known topics and real targets', () => {
    expect(new Set(ARTICLES.map((a) => a.id)).size).toBe(ARTICLES.length)
    for (const a of ARTICLES) {
      expect(TOPICS.map(([t]) => t)).toContain(a.topic)
      if (a.target?.page) expect(PAGE_TITLES[a.target.page]).toBeTruthy()
    }
  })
  it('finds reminders by "alarm"', () => {
    expect(search(ARTICLES, 'alarm').map((a) => a.id)).toContain('reminder')
  })
})
