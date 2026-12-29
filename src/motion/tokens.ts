import type { Variants } from 'motion/react'
export { useReducedMotion } from 'motion/react'

/** Section 4 of the plan. Vertical = arrives or layers. Sideways = sequence, peers, depth. Only transform and opacity. */
export const duration = { feedback: 0.15, move: 0.3, sheet: 0.4, reward: 0.7 } as const
export const ease = { out: [0.2, 0.8, 0.2, 1], in: [0.4, 0, 1, 1] } as const
export const spring = {
  snappy: { type: 'spring', stiffness: 520, damping: 40 },
  soft: { type: 'spring', stiffness: 300, damping: 26 },
  sheet: { type: 'spring', stiffness: 520, damping: 42, mass: 0.8 },
} as const
export const stagger = { rise: 0.05, step: 0.04 } as const

/** Cards that rise from below and stack into place. Reduced motion becomes a plain fade. */
export const stackParent = (reduced: boolean | null): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: reduced ? 0 : stagger.rise } },
})
export const riseItem = (reduced: boolean | null): Variants =>
  reduced
    ? { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: duration.feedback } } }
    : { hidden: { opacity: 0, y: 16, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1, transition: spring.soft } }

/** Steps and peers slide sideways. dir 1 = forward. */
export const slideStep = (reduced: boolean | null): Variants =>
  reduced
    ? { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        enter: (dir: 1 | -1) => ({ x: `${100 * dir}%`, opacity: 1 }),
        center: { x: 0, opacity: 1, transition: { duration: 0.24, ease: ease.out } },
        exit: (dir: 1 | -1) => ({ x: `${-24 * dir}%`, opacity: 0, transition: { duration: 0.24, ease: ease.out } }),
      }

/** Changing day: the list slides sideways in the direction of time. dir 1 = later. */
export const daySlide = (reduced: boolean | null): Variants =>
  reduced
    ? { enter: { opacity: 0 }, center: { opacity: 1, transition: { duration: duration.feedback } }, exit: { opacity: 0, transition: { duration: duration.feedback } } }
    : {
        enter: (dir: 1 | -1) => ({ x: 48 * dir, opacity: 0 }),
        center: { x: 0, opacity: 1, transition: { duration: 0.28, ease: ease.out } },
        exit: (dir: 1 | -1) => ({ x: -48 * dir, opacity: 0, transition: { duration: 0.2, ease: ease.out } }),
      }
