// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { captureInvite, inviteLink, isCode, readInvite } from '../src/lib/invite'

describe('league invite links', () => {
  beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '/') })
  it('keeps the code and cleans the address', () => {
    history.replaceState(null, '', '/?join=abcdefgh')
    captureInvite()
    expect(readInvite()).toBe('ABCDEFGH')
    expect(location.search).toBe('')
  })
  it('ignores a bad code', () => {
    history.replaceState(null, '', '/?join=<x>')
    captureInvite()
    expect(readInvite()).toBeNull()
  })
  it('builds links on the Telos address', () => {
    expect(inviteLink('ABCDEFGH')).toBe('https://telos.pixelnestdev.com/?join=ABCDEFGH')
    expect(isCode('ABCDEFG1')).toBe(false)
  })
})
