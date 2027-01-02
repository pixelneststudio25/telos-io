// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { GROUPS, TEMPLATES } from '../src/app/templates/data'

describe('habit templates', () => {
  it('have unique ids, a known group and three habits on by default', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length)
    for (const t of TEMPLATES) {
      expect(GROUPS).toContain(t.group)
      expect(t.habits.filter((h) => h.on), t.name).toHaveLength(3)
    }
  })
  it('give every habit a name, days and what its type needs', () => {
    for (const h of TEMPLATES.flatMap((t) => t.habits)) {
      expect(h.name && h.days.length).toBeTruthy()
      if (h.type === 'timer') expect(h.minutes).toBeGreaterThan(0)
      if (h.type === 'count') expect(h.goal).toBeGreaterThan(0)
      if (h.type === 'checklist') expect(h.items!.length).toBeGreaterThan(0)
    }
  })
})
