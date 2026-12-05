import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * The thin dashed line drawn around the active hero card over 6s, then held as a quiet complete outline.
 * Geometry is read with a ResizeObserver and kept in plain numbers (no SVG calc()) for Safari.
 */
export function CountdownBorder({ cardRef, active, playing, held, complete, reducedMotion }: {
  cardRef: RefObject<HTMLElement | null>
  active: boolean
  /** True while this card's 6s draw should be running (the carousel autoplay is on this card). */
  playing: boolean
  /** True once autoplay has finished or reduced motion applies: show the quiet complete outline instead. */
  held: boolean
  /** All of today's habits are done: the border sweeps gold once. */
  complete: boolean
  reducedMotion: boolean | null
}) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  const rectRef = useRef<SVGRectElement>(null)

  useEffect(() => {
    const el = cardRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => {
      const box = entry.contentRect
      setSize({ w: box.width, h: box.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [cardRef])

  useEffect(() => {
    const rect = rectRef.current
    if (!rect || !active) return
    if (complete) {
      rect.getAnimations().forEach((a) => a.cancel())
      rect.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1200, easing: 'ease-out', fill: 'forwards' })
      return
    }
    if (reducedMotion || held || !playing) return
    rect.getAnimations().forEach((a) => a.cancel())
    rect.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 6000, easing: 'linear', fill: 'forwards' })
  }, [active, playing, held, complete, reducedMotion])

  if (!active || size.w === 0) return null
  const quiet = held || reducedMotion
  return (
    <svg className="pointer-events-none absolute inset-0 dark:[filter:drop-shadow(0_0_3px_var(--accent))]" aria-hidden="true" style={{ overflow: 'visible' }}>
      <rect
        ref={rectRef}
        x={0.75} y={0.75} width={Math.max(0, size.w - 1.5)} height={Math.max(0, size.h - 1.5)} rx={23.25}
        pathLength={1}
        fill="none"
        stroke={complete ? 'var(--gold)' : 'var(--accent)'}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeDasharray="1 2"
        strokeDashoffset={quiet && !complete ? 0 : 1}
        opacity={complete ? 0.9 : quiet ? 0.35 : 0.55}
      />
    </svg>
  )
}
