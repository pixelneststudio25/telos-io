import { m, useReducedMotion } from 'motion/react'
import { spring } from '../motion/tokens'

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/** Numbers roll vertically (tabular digits, so nothing jitters). Screen readers get the plain number. */
export function DigitRoll({ value, className = '' }: { value: number | string; className?: string }) {
  const reduced = useReducedMotion()
  const text = String(value)
  // Keyed from the right, so the units column stays the same element when the number grows.
  const chars = text.split('').reverse()
  return (
    <span className={`inline-flex tabular-nums ${className}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="inline-flex flex-row-reverse">
        {chars.map((c, i) => /\d/.test(c) ? (
          <span key={i} className="inline-block h-[1.15em] overflow-hidden leading-[1.15em]">
            <m.span className="block" initial={false} animate={{ y: `${-Number(c) * 10}%` }} transition={reduced ? { duration: 0 } : spring.snappy}>
              {DIGITS.map((n) => <span key={n} className="block h-[1.15em]">{n}</span>)}
            </m.span>
          </span>
        ) : <span key={i} className="inline-block h-[1.15em] leading-[1.15em]">{c}</span>)}
      </span>
    </span>
  )
}
