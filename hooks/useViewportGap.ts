import { useEffect } from 'react'

/**
 * Some Android phones report a layout height shorter than the visible screen after scrolling or after the keyboard
 * closes, which leaves fixed bars floating above the real bottom edge. This measures that gap (visible height minus
 * layout height) and publishes it as --vp-gap so the bottom bar and Add button can drop back to the true edge.
 * It ignores small differences and anything while the keyboard is open.
 */
export function useViewportGap() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const layout = root.clientHeight
        const visible = vv.height + vv.offsetTop
        const raw = visible - layout
        const keyboard = window.screen.height - visible > 160 && raw < 0
        const gap = !keyboard && vv.scale <= 1.01 && raw > 6 && raw < 140 ? Math.round(raw) : 0
        root.style.setProperty('--vp-gap', `${gap}px`)
      })
    }
    measure()
    vv.addEventListener('resize', measure)
    vv.addEventListener('scroll', measure)
    window.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('orientationchange', measure)
    return () => {
      cancelAnimationFrame(frame)
      vv.removeEventListener('resize', measure)
      vv.removeEventListener('scroll', measure)
      window.removeEventListener('scroll', measure)
      window.removeEventListener('orientationchange', measure)
      root.style.removeProperty('--vp-gap')
    }
  }, [])
}
