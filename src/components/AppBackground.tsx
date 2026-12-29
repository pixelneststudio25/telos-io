import { useEffect, useRef } from 'react'
import { useClaimedPhoto, type Photo } from '../lib/photo'
import todayPhoto from '../assets/bg-today.webp'
import habitsPhoto from '../assets/bg-habits.webp'
import progressPhoto from '../assets/bg-progress.webp'
import youPhoto from '../assets/bg-you.webp'
import peakPhoto from '../assets/bg-peak.webp'
import trailPhoto from '../assets/bg-trail.webp'
import nightPhoto from '../assets/bg-night.webp'
import { getBackground, type BackgroundContext } from '../lib/backgrounds'
import { useBackgrounds } from '../lib/backgroundPref'

const PHOTOS: Record<Photo, string> = { today: todayPhoto, habits: habitsPhoto, progress: progressPhoto, you: youPhoto, peak: peakPhoto, trail: trailPhoto, night: nightPhoto }

/**
 * The fixed, decorative layer behind the app. Two layers crossfade: a change only ever writes to the hidden one,
 * so quick successive changes stay clean. Theme changes need no work here, since the gradients read CSS variables.
 */
export function AppBackground({ ctx }: { ctx: BackgroundContext }) {
  const enabled = useBackgrounds()
  const a = useRef<HTMLDivElement>(null)
  const b = useRef<HTMLDivElement>(null)
  const next = getBackground(ctx)
  const claimed = useClaimedPhoto()
  const photo: Photo = claimed ?? (ctx.tab === 'habits' && ctx.habitsView === 'seasons' ? 'peak' : ctx.tab)
  // Decode the other pictures early, so a tab switch never waits for one.
  useEffect(() => {
    const t = setTimeout(() => Object.values(PHOTOS).forEach((src) => { const img = new Image(); img.src = src; void img.decode?.().catch(() => {}) }), 1500)
    return () => clearTimeout(t)
  }, [])
  const first = useRef(next) // painted on the first render, so there is no fade-in on launch
  const state = useRef<{ shown: 0 | 1 | null; value: string }>({ shown: 0, value: next })

  useEffect(() => {
    const layers = [a.current, b.current]
    if (!layers[0] || !layers[1]) return
    if (!enabled) {
      layers[0].classList.remove('is-on'); layers[1].classList.remove('is-on')
      state.current = { shown: null, value: '' } // switching back on forces a fresh write
      return
    }
    const s = state.current
    if (s.value === next) return
    const hidden: 0 | 1 = s.shown === 0 ? 1 : 0
    const target = layers[hidden]
    const old = s.shown === null ? null : layers[s.shown]
    if (!target) return
    target.style.background = next
    target.classList.add('is-on')
    old?.classList.remove('is-on')
    state.current = { shown: hidden, value: next }
  }, [enabled, next])

  return (
    <div className="bg" aria-hidden="true" data-testid="app-background">
      <div ref={a} className="bg-layer is-on" style={{ background: first.current }} />
      <div ref={b} className="bg-layer" />
      <div key={photo} className="bg-photo" data-photo={photo} style={{ backgroundImage: `linear-gradient(var(--veil), var(--veil)), url(${PHOTOS[photo]})`, ['--photo' as string]: `url(${PHOTOS[photo]})` }} />
    </div>
  )
}
