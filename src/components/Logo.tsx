import { useId } from 'react'
import { m, useReducedMotion } from 'motion/react'

const T = "M603.7991333007812 1397.9998779296875H870.2028198242188V75.60028076171875L1044.0025024414062 30.80010986328125V0H429.99945068359375V30.80010986328125L603.7991333007812 75.60028076171875ZM1312.401611328125 1361.99951171875H161.600341796875L279.0006103515625 1384.7997436523438L69.19989013671875 972.5990600585938L38.59979248046875 979.5990600585938L102.599853515625 1504.8001098632812H120.9998779296875L287.2010498046875 1410.7998046875L185.600341796875 1430H1288.401611328125L1186.8009033203125 1410.7998046875L1353.0020751953125 1504.8001098632812H1371.402099609375L1435.4021606445312 979.5990600585938L1404.8020629882812 972.5990600585938L1195.0013427734375 1384.7997436523438Z"

/** The Telos mark: Newsreader T with its gold goal line, flush with the T's width. Color follows currentColor. */
export function Logo({ height = 40, title, drawLine = false }: { height?: number; title?: string; drawLine?: boolean }) {
  const id = useId()
  const reduced = useReducedMotion()
  return (
    <svg height={height} viewBox="38.6 0 1396.8 1716" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={id} x1="0" x2="1"><stop offset="0" stopColor="#E8C25A" /><stop offset="1" stopColor="#C99A22" /></linearGradient>
      </defs>
      <path fill="currentColor" transform="translate(0 1504.8) scale(1 -1)" d={T} />
      <m.rect x="38.6" y="1640" width="1396.8" height="76" rx="38" fill={`url(#${id})`}
        style={{ transformBox: 'fill-box', transformOrigin: 'left center' }}
        initial={drawLine ? { scaleX: reduced ? 1 : 0, opacity: reduced ? 0 : 1 } : false}
        animate={{ scaleX: 1, opacity: 1 }} transition={{ duration: reduced ? 0.15 : 0.7, delay: reduced ? 0 : 0.35, ease: [0.2, 0.8, 0.2, 1] }} />
    </svg>
  )
}
