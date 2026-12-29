import { lazy, Suspense, useState } from 'react'
import { buildFaithHabits } from '../../domain/christian'
import { useToast } from '../../components/Toast'
import { reflectionFor } from '../../domain/reflectMoments'
import { dayPrompt, promptTitle } from '../../domain/reflectPrompts'
import type { Data, DateKey, Reflection } from '../../domain/types'
import type { Store } from '../../state/store'
import { fmtDate, MenuButton, newId, surface } from '../habits/ui'

const ReflectionSheet = lazy(() => import('../reflect/ReflectionSheet').then((m) => ({ default: m.ReflectionSheet })))

export const liveReflections = (data: Data): Reflection[] =>
  data.reflections.filter((r) => !r.deletedAt).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

type Target = { promptId: string; date: DateKey; existing?: Reflection }

export function ReflectionsPage({ store, data, today }: { store: Store; data: Data; today: DateKey }) {
  const toast = useToast()
  const [target, setTarget] = useState<Target | null>(null)
  const list = liveReflections(data)
  const prompt = dayPrompt(today)
  const todays = reflectionFor(list, today, prompt.id)
  const fail = () => toast({ message: 'Couldn’t save. Try again.' })
  const remove = (r: Reflection) => {
    void store.deleteReflection(r.id).catch(fail)
    toast({ message: 'Reflection deleted', action: { label: 'Undo', onClick: () => { void store.updateReflection({ ...r, deletedAt: null, updatedAt: new Date().toISOString() }).catch(fail) } } })
  }
  return (
    <div className="pb-8">
      <section data-testid="reflect-today" className={`${surface} p-5`}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Today’s reflection</p>
        <p className="serif mt-1 text-[22px] leading-7">{prompt.title}</p>
        {todays && <p data-testid="reflect-today-answer" className="mt-2 whitespace-pre-wrap text-[15px] leading-[22px] text-muted">{todays.text}</p>}
        <button type="button" onClick={() => setTarget({ promptId: prompt.id, date: today, existing: todays })} className="mt-4 h-12 w-full btn btn-primary">{todays ? 'Edit' : 'Write'}</button>
      </section>
      {!data.habits.some((h) => h.ritual === 'gratitude' && !h.archivedAt) && <button type="button" className="mt-3 min-h-12 w-full rounded-control bg-tint font-semibold" onClick={() => {
        for (const h of buildFaithHabits(['gratitude'], data.habits, today, newId)) store.addHabit(h)
        toast({ message: 'Gratitude journal added to Today' })
      }}>Add a gratitude journal habit</button>}
      <div data-testid="reflect-list" className="mt-6 space-y-2">
        {list.length === 0
          ? <p className="px-1 text-sm leading-5 text-muted">No reflections yet. A few honest lines now and then show what helps and what gets in the way.</p>
          : list.map((r) => (
            <article key={r.id} data-testid="reflect-item" className={`${surface} p-4`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><p className="text-[13px] font-semibold text-muted">{promptTitle(r.promptId)}</p><time className="text-[13px] text-muted">{fmtDate(r.date)}</time></div>
                <MenuButton size={40} label="Reflection actions" items={[{ label: 'Edit', onSelect: () => setTarget({ promptId: r.promptId, date: r.date, existing: r }) }, { label: 'Delete', danger: true, onSelect: () => remove(r) }]} />
              </div>
              <p className="mt-1 whitespace-pre-wrap text-[15px] leading-[22px]">{r.text}</p>
            </article>
          ))}
      </div>
      <p className="mt-4 px-1 text-xs text-muted">Saved on this device and included in your backup.</p>
      <Suspense fallback={null}>
        {target && <ReflectionSheet open promptId={target.promptId} date={target.date} existing={target.existing} store={store} onClose={() => setTarget(null)} />}
      </Suspense>
    </div>
  )
}
