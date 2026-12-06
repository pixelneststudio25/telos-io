// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SOUNDS, playSound, resetSoundForTests } from '../src/lib/sound'

function fakeAudio(state = 'running') {
  const started: number[] = []
  const resume = vi.fn(() => Promise.resolve())
  class Ctx {
    state = state
    currentTime = 0
    destination = {}
    resume = resume
    createOscillator() { return { type: '', frequency: { value: 0 }, connect: (n: unknown) => n, start: (t: number) => { started.push(t) }, stop: () => {} } }
    createGain() { return { gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }, connect: (n: unknown) => n } }
  }
  ;(window as unknown as { AudioContext: unknown }).AudioContext = Ctx
  return { started, resume }
}

describe('sound pack', () => {
  beforeEach(() => { resetSoundForTests(); delete (window as unknown as { AudioContext?: unknown }).AudioContext })

  it('stays silent when sound is off', () => {
    const a = fakeAudio()
    expect(playSound(false, 'complete')).toBe(false)
    expect(a.started).toHaveLength(0)
  })

  it('plays every note of each sound when on', () => {
    for (const kind of Object.keys(SOUNDS) as (keyof typeof SOUNDS)[]) {
      resetSoundForTests()
      const a = fakeAudio()
      expect(playSound(true, kind)).toBe(true)
      expect(a.started).toHaveLength(SOUNDS[kind].length)
    }
  })

  it('tries to wake a suspended context', () => {
    const a = fakeAudio('suspended')
    playSound(true, 'timer')
    expect(a.resume).toHaveBeenCalled()
  })

  it('returns false instead of throwing when Web Audio is missing', () => {
    expect(playSound(true, 'milestone')).toBe(false)
  })
})
