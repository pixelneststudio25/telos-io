import { m, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

const SECTIONS = [['progress-overview', 'Overview'], ['progress-challenges', 'Challenges'], ['progress-badges', 'Badges'], ['progress-year', 'Year']] as const

/** One slim tab row. Clear over the mountain at rest; frosted like the title bar once pinned under it. */
export function SectionChips({ onHighlights }: { onHighlights?: () => void }) {
  const row = useRef<HTMLElement>(null)
  const [shown, setShown] = useState<string[]>([])
  const [active, setActive] = useState<string>(SECTIONS[0][0])
  const [pinned, setPinned] = useState(false)
  const reduced = useReducedMotion()
  useEffect(() => {
    const update = () => {
      const nav = row.current
      if (!nav) return
      const found = SECTIONS.map(([id]) => document.getElementById(id)).filter((el): el is HTMLElement => !!el && el.childElementCount > 0)
      setShown((old) => (old.join() === found.map((el) => el.id).join() ? old : found.map((el) => el.id)))
      const scroller = document.getElementById('scroller')
      // The scroller already starts below the status bar, so 46px is the title bar alone.
      setPinned(!!scroller && scroller.scrollTop > 0 && nav.getBoundingClientRect().top - scroller.getBoundingClientRect().top <= 47)
      // A section counts once its top is just under the row, which is where a tap puts it.
      const line = nav.getBoundingClientRect().bottom + 32
      const end = !!scroller && scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
      setActive((end ? found.at(-1) : found.filter((el) => el.getBoundingClientRect().top <= line).at(-1))?.id ?? SECTIONS[0][0])
    }
    update()
    const late = setTimeout(update, 600)
    document.addEventListener('scroll', update, true)
    return () => { clearTimeout(late); document.removeEventListener('scroll', update, true) }
  }, [])
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  const tab = 'relative min-h-11 whitespace-nowrap px-0.5 text-[13px] font-semibold'
  return (
    <nav ref={row} aria-label="Sections" data-pinned={pinned || undefined} className={`section-chips sticky top-[46px] z-10 -mx-5 flex items-center justify-between border-b px-3 transition-colors duration-300 ${pinned ? 'border-[var(--line)] bg-[color-mix(in_srgb,var(--bg)_78%,transparent)] backdrop-blur-[14px]' : 'border-transparent'}`}>
      {SECTIONS.filter(([id]) => shown.includes(id)).map(([id, label]) => (
        <button key={id} type="button" aria-current={active === id ? 'true' : undefined} className={`${tab} ${active === id ? '' : 'text-muted'}`} onClick={() => jump(id)}>
          {label}
          {active === id && <m.span layoutId={reduced ? undefined : 'section-line'} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--gold)]" />}
        </button>
      ))}
      {onHighlights && <button type="button" aria-label="Open highlights" className={`${tab} text-muted`} onClick={onHighlights}>Highlights ↗</button>}
    </nav>
  )
}
