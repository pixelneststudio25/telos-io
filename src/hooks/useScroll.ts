import { useEffect, useState } from 'react'

/** The app scrolls inside #scroller, so the bottom bar never moves. Falls back to the window where there is no shell (tests). */
const scroller = () => (typeof document === 'undefined' ? null : document.getElementById('scroller'))
const scrollY = () => scroller()?.scrollTop ?? window.scrollY
const target = (): HTMLElement | Window => scroller() ?? window

/** 'down' once the page has scrolled down past `after` px by more than `delta`, 'up' as soon as it scrolls back. */
export function useScrollDirection(after = 80, delta = 8): 'up' | 'down' {
  const [dir, setDir] = useState<'up' | 'down'>('up')
  useEffect(() => {
    let last = scrollY()
    const on = () => {
      const y = scrollY()
      if (Math.abs(y - last) < delta) return
      setDir(y > last && y > after ? 'down' : 'up')
      last = y
    }
    const t = target()
    t.addEventListener('scroll', on, { passive: true })
    return () => t.removeEventListener('scroll', on)
  }, [after, delta])
  return dir
}

/** True once the page has scrolled past `threshold` px. Drives the collapsing large title. */
export function useScrolled(threshold = 48): boolean {
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && scrollY() > threshold)
  useEffect(() => {
    const on = () => setScrolled(scrollY() > threshold)
    on()
    const t = target()
    t.addEventListener('scroll', on, { passive: true })
    return () => t.removeEventListener('scroll', on)
  }, [threshold])
  return scrolled
}
