import { useEffect, useRef, useState, type RefObject } from 'react'

const START_DELAY_WITH_SPLASH = 2400
const CARD_MS = 6300
const GAP = 12

/**
 * Drives the hero carousel's one-time autoplay (spec 5.4): starts once after mount, advances one card
 * every CARD_MS, loops back to the first card after the last and then stops for good. Any pointer, wheel
 * or keyboard interaction inside the carousel stops it permanently for the session. Never autoplays under
 * reduced motion, or when `options.allowed` is false.
 */
export interface CarouselAutoplayOptions {
  /** Tour only this many cards (then return to the first and stop). Default: every card. */
  max?: number
  /** False means never play, such as when it already played today. Default: true. */
  allowed?: boolean
  /** Called once, when the tour actually begins. */
  onStart?: () => void
}

export function useCarouselAutoplay(ref: RefObject<HTMLElement | null>, count: number, reducedMotion: boolean | null, options?: CarouselAutoplayOptions) {
  const max = options?.max
  const allowed = options?.allowed !== false
  const optsRef = useRef(options)
  optsRef.current = options
  const off = reducedMotion === true || !allowed
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(false)
  // A single card never stops the hook for good: the other cards may arrive a moment after the first render.
  const [held, setHeld] = useState(off)
  const stoppedRef = useRef(off)

  const stop = () => {
    if (stoppedRef.current) return
    stoppedRef.current = true
    setPlaying(false)
    setHeld(true)
  }

  // Start / cycle once.
  useEffect(() => {
    if (stoppedRef.current || count <= 1) return
    const n = Math.max(1, Math.min(max ?? count, count))
    let cancelled = false
    const timeouts: ReturnType<typeof setTimeout>[] = []
    const el = ref.current
    const cardWidth = () => (el?.firstElementChild as HTMLElement | undefined)?.getBoundingClientRect().width ?? 0

    const scrollTo = (i: number) => el?.scrollTo({ left: i * (cardWidth() + GAP), behavior: 'smooth' })

    const t0 = setTimeout(() => {
      if (cancelled || stoppedRef.current) return
      setPlaying(true)
      optsRef.current?.onStart?.()
      for (let i = 1; i <= n; i++) {
        const t = setTimeout(() => {
          if (cancelled || stoppedRef.current) return
          const next = i % n
          scrollTo(next)
          setActive(next)
          if (i === n) stop()
        }, i * CARD_MS)
        timeouts.push(t)
      }
    }, START_DELAY_WITH_SPLASH)
    timeouts.push(t0)

    return () => { cancelled = true; timeouts.forEach(clearTimeout) }
    // Guarded against React Strict Mode's double-invoke by `stoppedRef` and `cancelled`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, max])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onInteract = () => stop()
    el.addEventListener('pointerdown', onInteract, { passive: true })
    el.addEventListener('wheel', onInteract, { passive: true })
    el.addEventListener('keydown', onInteract)
    return () => {
      el.removeEventListener('pointerdown', onInteract)
      el.removeEventListener('wheel', onInteract)
      el.removeEventListener('keydown', onInteract)
    }
  }, [ref])

  return { active, setActive, playing, held: held || count <= 1, stopAutoplay: stop }
}
