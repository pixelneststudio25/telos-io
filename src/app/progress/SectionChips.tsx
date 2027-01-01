import { useEffect, useState } from 'react'

const SECTIONS = [['progress-overview', 'Overview'], ['progress-challenges', 'Challenges'], ['progress-badges', 'Badges'], ['progress-year', 'Year']] as const

/** A pinned row that jumps to a section and follows the scroll. Sections that aren't on screen get no chip. */
export function SectionChips({ onHighlights }: { onHighlights?: () => void }) {
  const [shown, setShown] = useState<string[]>([])
  const [active, setActive] = useState<string>(SECTIONS[0][0])
  useEffect(() => {
    const update = () => {
      const found = SECTIONS.map(([id]) => document.getElementById(id)).filter((el): el is HTMLElement => !!el && el.childElementCount > 0)
      setShown((old) => (old.join() === found.map((el) => el.id).join() ? old : found.map((el) => el.id)))
      setActive(found.filter((el) => el.getBoundingClientRect().top < 180).at(-1)?.id ?? SECTIONS[0][0])
    }
    update()
    const late = setTimeout(update, 600) // sections that load after the first paint
    document.addEventListener('scroll', update, true)
    return () => { clearTimeout(late); document.removeEventListener('scroll', update, true) }
  }, [])
  const jump = (id: string) => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.getElementById(id)?.scrollIntoView?.({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
    setActive(id)
  }
  const chip = (on: boolean) => `min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${on ? 'bg-ink text-on-ink' : 'bg-tint'}`
  return (
    <nav aria-label="Sections" className="sticky top-[calc(var(--safe-t)+46px)] z-10 -mx-5 flex gap-2 overflow-x-auto bg-[var(--bg)] px-5 py-2">
      {SECTIONS.filter(([id]) => shown.includes(id)).map(([id, label]) => <button key={id} type="button" aria-current={active === id ? 'true' : undefined} className={chip(active === id)} onClick={() => jump(id)}>{label}</button>)}
      {onHighlights && <button type="button" aria-label="Open highlights" className={chip(false)} onClick={onHighlights}>Highlights ›</button>}
    </nav>
  )
}
