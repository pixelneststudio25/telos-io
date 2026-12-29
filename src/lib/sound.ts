/**
 * Synthesized sounds (Web Audio, no asset files). Off by default; the caller passes `settings.sound`.
 * Three sounds: a soft completion, a rising milestone and a double timer chime. Bright but never harsh (peak gain 0.3).
 * Browsers only let audio start after a tap, so a play that happens before one is silently skipped.
 * Dependency-free so it adds almost nothing to the first load.
 */
export type SoundKind = 'complete' | 'milestone' | 'timer' | 'cinematic'

interface Note { f: number; at: number; dur: number; gain?: number }

/** Frequencies in Hz, start offset and length in seconds. */
export const SOUNDS: Record<SoundKind, Note[]> = {
  complete: [{ f: 659.25, at: 0, dur: 0.14 }, { f: 880, at: 0.07, dur: 0.16 }, { f: 1318.51, at: 0.14, dur: 0.3 }],
  milestone: [{ f: 523.25, at: 0, dur: 0.18 }, { f: 659.25, at: 0.12, dur: 0.18 }, { f: 783.99, at: 0.24, dur: 0.18 }, { f: 1046.5, at: 0.36, dur: 0.45, gain: 0.1 }],
  cinematic: [{ f: 261.63, at: 0, dur: 1.2, gain: 0.08 }, { f: 523.25, at: 0.3, dur: 0.3 }, { f: 659.25, at: 0.55, dur: 0.3 }, { f: 783.99, at: 0.8, dur: 0.3 }, { f: 1046.5, at: 1.1, dur: 0.9, gain: 0.1 }],
  timer: [{ f: 880, at: 0, dur: 0.2 }, { f: 880, at: 0.32, dur: 0.2 }],
}

type Ctor = typeof AudioContext
let ctx: AudioContext | null = null

function context(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor }
  const C = w.AudioContext ?? w.webkitAudioContext
  if (!C) return null
  try { ctx = ctx ?? new C() } catch { return null }
  return ctx
}

/** Plays one sound. Returns true if it was scheduled. Never throws. */
export function playSound(enabled: boolean, kind: SoundKind): boolean {
  if (!enabled) return false
  const c = context()
  if (!c) return false
  try {
    if (c.state === 'suspended') void c.resume().catch(() => { /* needs a tap first */ })
    const t0 = c.currentTime + 0.01
    for (const n of SOUNDS[kind]) {
      const osc = c.createOscillator()
      const amp = c.createGain()
      const peak = (n.gain ?? 0.12) * 2.5
      osc.type = 'triangle'
      osc.frequency.value = n.f
      amp.gain.setValueAtTime(0.0001, t0 + n.at)
      amp.gain.exponentialRampToValueAtTime(peak, t0 + n.at + 0.015)
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.dur)
      osc.connect(amp).connect(c.destination)
      osc.start(t0 + n.at)
      osc.stop(t0 + n.at + n.dur + 0.05)
    }
    return true
  } catch { return false }
}

export function resetSoundForTests() { ctx = null }
