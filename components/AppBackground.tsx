import { useEffect, useRef } from 'react'
import { getBackground, type BackgroundContext } from '../lib/backgrounds'
import { useBackgrounds } from '../lib/backgroundPref'

/**
 * The fixed, decorative layer behind the app. Two layers crossfade: a change only ever writes to the hidden one,
 * so quick successive changes stay clean. Theme changes need no work here, since the gradients read CSS variables.
 */
export function AppBackground({ ctx }: { ctx: BackgroundContext }) {
  const enabled = useBackgrounds()
  const a = useRef<HTMLDivElement>(null)
  const b = useRef<HTMLDivElement>(null)
  const next = getBackground(ctx)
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
    </div>
  )
}
