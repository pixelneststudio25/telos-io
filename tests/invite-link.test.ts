import { beforeEach, describe, expect, it } from 'vitest'
import { readInvite, receiveInvite } from '../src/lib/invite'

describe('invite links handed to the app', () => {
  beforeEach(() => localStorage.clear())
  it('keeps the code from a league link', () => {
    expect(receiveInvite('https://telos.pixelnestdev.com/join/GQ34DFUR/3')).toBe(true)
    expect(readInvite()).toBe('GQ34DFUR')
  })
  it('ignores other sites and bad codes', () => {
    expect(receiveInvite('https://example.com/join/GQ34DFUR')).toBe(false)
    expect(receiveInvite('https://telos.pixelnestdev.com/join/nope')).toBe(false)
    expect(readInvite()).toBeNull()
  })
})
