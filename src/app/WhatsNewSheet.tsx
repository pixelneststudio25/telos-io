import peak from '../assets/bg-peak.webp'
import { Sheet } from '../components/Sheet'
import { Icon } from '../icons'
import type { WhatsNewEntry } from './you/whatsNew'

export function WhatsNewSheet({ entry, open, onClose, onSeeAll }: { entry: WhatsNewEntry; open: boolean; onClose: () => void; onSeeAll: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="What’s new" size="auto"
      footer={<div className="grid gap-1">
        <button type="button" onClick={onClose} className="h-14 w-full rounded-control font-semibold text-[var(--on-gold)] shadow-[0_10px_24px_-12px_var(--gold-to)]" style={{ background: 'linear-gradient(90deg, var(--gold-from), var(--gold-to))' }}>Got it</button>
        <button type="button" onClick={onSeeAll} className="h-12 w-full rounded-control text-sm font-semibold text-muted">See all updates</button>
      </div>}>
      <div data-testid="whats-new" className="pb-3">
        <div className="relative h-36 overflow-hidden rounded-card bg-cover bg-center" style={{ backgroundImage: `url(${peak})` }}>
          <div className="absolute inset-0 bg-gradient-to-t from-[rgb(6_11_24/0.85)] to-transparent" />
          <p className="serif absolute inset-x-4 bottom-3 text-[28px] leading-8 text-white">{entry.title}</p>
        </div>
        <ul className="mt-4 grid gap-3">
          {entry.popup?.slice(0, 3).map((p) => (
            <li key={p.text} className="flex items-center gap-3">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-[color-mix(in_srgb,var(--gold)_18%,transparent)]"><Icon name={p.icon} size={20} /></span>
              <span className="text-[15px] leading-6">{p.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}
