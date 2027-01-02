import { Icon } from '../../icons'
import { addDays } from '../../domain/dates'
import { isOverdue, upcoming, type ScheduledTask } from '../../domain/taskSchedule'
import type { DateKey } from '../../domain/types'
import { openLeagues } from '../../lib/invite'
import { localDay } from '../../lib/leagues'
import { dayLabel } from './Calendar'
import { useLeagueGlance } from './useLeagueGlance'
import { NEW_TASK, OPEN_UPCOMING } from './NextUp'
import { clock } from './TaskSheets'

const tile = 'rise flex min-h-[76px] min-w-0 flex-1 flex-col justify-center rounded-[18px] bg-surface px-4 py-2 text-left'

/** What the tasks tile says, and where a tap leads. */
export function taskGlance(tasks: readonly ScheduledTask[], today: DateKey) {
  const open = upcoming(tasks)
  const overdue = open.filter((t) => isOverdue(t, today)).length
  const due = open.filter((t) => t.date === today)
  const left = overdue + due.length
  if (left) return { big: `${left} left`, small: overdue ? `${overdue} overdue` : due[0].time ? `Next ${clock(due[0].time)}` : 'Due today', go: 'card' as const }
  if (tasks.some((t) => t.date === today)) return { big: 'All done', small: 'for today', go: 'card' as const }
  const next = open.find((t) => t.date > today && t.date <= addDays(today, 7))
  if (next) return { big: 'Free today', small: `Next ${dayLabel(next.date)}`, go: 'upcoming' as const }
  return { big: 'Add one', small: 'Nothing due', go: 'add' as const }
}

const toCard = () => {
  const el = document.querySelector('[data-testid="overdue-card"]') ?? document.querySelector('[data-testid="plan-card"]')
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
}

/** Tasks and league at a glance, above the habits, so neither is lost under a long list. */
export function Glance({ tasks, today, showLeague }: { tasks: readonly ScheduledTask[]; today: DateKey; showLeague: boolean }) {
  const league = useLeagueGlance()
  const t = taskGlance(tasks, today)
  const days = league ? Math.round((Date.parse(league.end) - Date.parse(localDay())) / 864e5) : 0
  const openTasks = () => {
    if (t.go === 'card') toCard()
    else window.dispatchEvent(new Event(t.go === 'add' ? NEW_TASK : OPEN_UPCOMING))
  }
  return (
    <div className="mt-4 flex gap-3">
      <button type="button" data-testid="glance-tasks" className={tile} onClick={openTasks}>
        <span className="flex items-center gap-1.5 text-[12px] text-muted"><Icon name="calendar" size={14} />Tasks</span>
        <span className="serif truncate text-[22px] leading-7">{t.big}</span>
        <span className="truncate text-[12px] text-muted">{t.small}</span>
      </button>
      {showLeague && league && (
        <button type="button" data-testid="glance-league" className={tile} onClick={openLeagues}>
          <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted"><Icon name="star" size={14} /><span className="truncate">{league.name}</span></span>
          <span className="serif truncate text-[22px] leading-7">{league.rank ? <><span className="text-[var(--gold)]">#{league.rank}</span> · {league.score}%</> : `${league.score}%`}</span>
          <span className="truncate text-[12px] text-muted">{!league.rank ? 'Waiting for friends' : days === 1 ? 'Last day' : `${days} days left`}{league.more ? ` · ${league.more} more` : ''}</span>
        </button>
      )}
    </div>
  )
}
