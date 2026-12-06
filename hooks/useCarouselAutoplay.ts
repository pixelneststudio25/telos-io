import { useEffect, useRef, useState, type RefObject } from 'react'

const START_DELAY_WITH_SPLASH = 2400
const CARD_MS = 6300
const GAP = 12

/**
 * Drives the hero carousel's one-time autoplay (spec 5.4): starts once after mount, advances one card
 * every CARD_MS, loops back to the first card after the last and then stops for good. Any pointer, wheel
 * or keyboard interaction inside the carousel stops it permanently for the session. Never autoplays under
 * reduced motion.
 */
export function useCarouselAutoplay(ref: RefObject<HTMLElement | null>, count: number, reducedMotion: boolean | null) {
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [held, setHeld] = useState(reducedMotion === true || count <= 1)
  const stoppedRef = useRef(reducedMotion === true || count <= 1)

  const stop = () => {
    if (stoppedRef.current) return
    stoppedRef.current = true
    setPlaying(false)
    setHeld(true)
  }

  // Start / cycle once.
  useEffect(() => {
    if (stoppedRef.current || count <= 1) return
    let cancelled = false
    const timeouts: ReturnType<typeof setTimeout>[] = []
    const el = ref.current
    const cardWidth = () => (el?.firstElementChild as HTMLElement | undefined)?.getBoundingClientRect().width ?? 0

    const scrollTo = (i: number) => el?.scrollTo({ left: i * (cardWidth() + GAP), behavior: 'smooth' })

    const t0 = setTimeout(() => {
      if (cancelled || stoppedRef.current) return
      setPlaying(true)
      for (let i = 1; i <= count; i++) {
        const t = setTimeout(() => {
          if (cancelled || stoppedRef.current) return
          const next = i % count
          scrollTo(next)
          setActive(next)
          if (i === count) stop()
        }, i * CARD_MS)
        timeouts.push(t)
      }
    }, START_DELAY_WITH_SPLASH)
    timeouts.push(t0)

    return () => { cancelled = true; timeouts.forEach(clearTimeout) }
    // Guarded against React Strict Mode's double-invoke by `stoppedRef` and `cancelled`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count])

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

  return { active, setActive, playing, held, stopAutoplay: stop }
}
