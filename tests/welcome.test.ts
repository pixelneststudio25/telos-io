import { describe, expect, it } from 'vitest'
import { wantsWelcome } from '../src/lib/welcome'

const home = { pathname: '/', search: '', hash: '' }

describe('landing page', () => {
  it('shows only to a plain first visit in a browser', () => {
    expect(wantsWelcome(home, false)).toBe(true)
    expect(wantsWelcome(home, true)).toBe(false)
    expect(wantsWelcome({ ...home, search: '?start=1' }, false)).toBe(false)
    expect(wantsWelcome({ ...home, hash: '#access_token=x' }, false)).toBe(false)
    expect(wantsWelcome({ ...home, pathname: '/you' }, false)).toBe(false)
  })
})
