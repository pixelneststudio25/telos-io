import { Icon } from '../icons'

const card = 'rise flex w-64 items-center gap-3 rounded-3xl bg-surface p-3 text-left shadow-[0_14px_32px_-12px_rgb(0_0_0/0.6)]'

/** What the + button offers on Today. */
export function AddMenu({ side, onHabit, onTask, onClose }: { side: 'left' | 'right'; onHabit: () => void; onTask: () => void; onClose: () => void }) {
  const items = [
    { name: 'Habit', hint: 'Something you repeat', icon: 'check' as const, run: onHabit, tone: 'bg-tint' },
    { name: 'Task', hint: 'Something to do by a date', icon: 'calendar' as const, run: onTask, tone: 'bg-[var(--gold)] text-black' },
  ]
  return (
    <>
      <button type="button" aria-label="Close menu" className="task-open fixed inset-0 z-20 bg-black/55 backdrop-blur-sm" onClick={onClose} />
      <div role="group" aria-label="What to add" className={`fixed z-20 grid gap-3 bottom-[calc(var(--bottom-space)+88px)] ${side === 'right' ? 'right-[max(20px,calc(50%-220px))]' : 'left-[max(20px,calc(50%-220px))]'}`}>
        {items.map((x, i) => (
          <button key={x.name} type="button" aria-label={x.name} autoFocus={x.name === 'Task'} className={card} style={{ animationDelay: `${(items.length - 1 - i) * 60}ms` }} onClick={x.run}>
            <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${x.tone}`}><Icon name={x.icon} size={24} /></span>
            <span><span className="block font-semibold">{x.name}</span><span className="block text-[13px] text-muted">{x.hint}</span></span>
          </button>
        ))}
      </div>
    </>
  )
}
