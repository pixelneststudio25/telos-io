import { useEffect, useState } from 'react'

/** 'down' once the page has scrolled down past `after` px by more than `delta`, 'up' as soon as it scrolls back. */
export function useScrollDirection(after = 80, delta = 8): 'up' | 'down' {
  const [dir, setDir] = useState<'up' | 'down'>('up')
  useEffect(() => {
    let last = window.scrollY
    const on = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < delta) return
      setDir(y > last && y > after ? 'down' : 'up')
      last = y
    }
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [after, delta])
  return dir
}

/** True once the page has scrolled past `threshold` px. Drives the collapsing large title. */
export function useScrolled(threshold = 48): boolean {
  const [scrolled, setScrolled] = useState(() => typeof window !== 'undefined' && window.scrollY > threshold)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [threshold])
  return scrolled
}
