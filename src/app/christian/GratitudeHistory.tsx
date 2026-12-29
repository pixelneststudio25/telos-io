import { useState } from 'react'
import type { Reflection } from '../../domain/types'
import { fmtDate, surface } from '../habits/ui'

export function GratitudeHistory({ reflections }: { reflections: Reflection[] }) {
  const [all, setAll] = useState(false)
  const list = reflections.filter((r) => r.promptId === 'gratitude' && !r.deletedAt).sort((a, b) => b.date.localeCompare(a.date))
  if (!list.length) return null
  return (
    <section data-testid="gratitude-history" className={`${surface} my-4 p-5`}>
      <h2 className="serif text-[22px] leading-7">Grateful for</h2>
      {list.slice(0, all ? undefined : 3).map((r) => (
        <div key={r.id} className="mt-3">
          <time className="text-[13px] font-semibold text-muted">{fmtDate(r.date)}</time>
          <p className="mt-1 whitespace-pre-wrap text-[15px] leading-[22px]">{r.text}</p>
        </div>
      ))}
      {list.length > 3 && <button type="button" className="mt-2 min-h-11 font-semibold text-accent" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${list.length}`}</button>}
    </section>
  )
}
