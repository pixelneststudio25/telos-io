// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { markNewsSeen, pendingNews } from '../src/lib/whatsNewSeen'
import { WHATS_NEW } from '../src/app/you/whatsNew'

describe('What’s new seen state', () => {
  beforeEach(() => localStorage.clear())
  it('announces the newest pop-up release once', () => {
    expect(pendingNews()?.id).toBe(WHATS_NEW.find((e) => e.popup)!.id)
    markNewsSeen()
    expect(pendingNews()).toBeNull()
  })
  it('keeps ids unique and pop-ups to three lines', () => {
    expect(new Set(WHATS_NEW.map((e) => e.id)).size).toBe(WHATS_NEW.length)
    expect(WHATS_NEW.every((e) => (e.popup?.length ?? 0) <= 3)).toBe(true)
  })
})
