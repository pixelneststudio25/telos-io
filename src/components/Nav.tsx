import { m } from 'motion/react'
import { useAccount } from '../lib/account'
import { Icon, type IconName } from '../icons'
import { spring } from '../motion/tokens'

export type TabId = 'today' | 'habits' | 'progress' | 'leagues' | 'you'
export const tabs: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'habits', label: 'Habits', icon: 'habits' },
  { id: 'progress', label: 'Progress', icon: 'progress' },
  { id: 'leagues', label: 'Leagues', icon: 'star' },
  { id: 'you', label: 'You', icon: 'you' },
]

/** Docked bar, labeled tabs. The indicator is one shared element that slides between tabs. */
export function Nav({ active, onChange, leagues = false }: { active: TabId; onChange: (t: TabId) => void; leagues?: boolean }) {
  const shown = tabs.filter((t) => t.id !== 'leagues' || leagues || active === 'leagues')
  const photo = useAccount()?.photo
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 transform-gpu bg-surface pb-[var(--safe-b)] shadow-[0_-10px_30px_-18px_rgb(15_27_51/0.3)]">
      <ul className="relative mx-auto grid h-16 max-w-[480px] auto-cols-fr grid-flow-col">
        {shown.map((t) => {
          const on = t.id === active
          return (
            <li key={t.id} className="relative">
              {on && <m.span layoutId="nav-indicator" transition={spring.snappy} className="absolute inset-x-0 top-0 h-[3px] bg-accent" />}
              <button data-tour={`tab-${t.id}`} onClick={() => onChange(t.id)} aria-current={on ? 'page' : undefined}
                className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs leading-4 ${on ? 'font-medium text-accent' : 'text-muted'}`}>
                {t.id === 'you' && photo
                  ? <img src={photo} alt="" className={`size-6 rounded-full ${on ? 'ring-2 ring-accent' : ''}`} />
                  : <Icon name={t.icon} filled={on} />}
                <span>{t.label}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
