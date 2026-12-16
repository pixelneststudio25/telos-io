import type { ReactNode } from 'react'
import { Sheet } from '../../components/Sheet'
import type { BadgeHighlight, HabitLine, RecapHighlight, SpotlightHighlight, YesterdayHighlight } from '../../domain/highlights'
import { Icon } from '../../icons'
import { badgeNote, badgeTitle } from '../progress/badgeCopy'
import { recapBest, recapHeadline, recapPerfect, recapRange, recapSentence } from '../progress/insightCopy'
import { badgeProgressLine, closeLabel, openHabits, reflectEdit, reflectWeek, doneHeading, notDoneHeading, nothingLine, nudgeLine, openProgress, spotlightLabel, spotlightLine, spotlightSentence, openYesterday, sheetTitle, strongestLine, weekHabitLine, yesterdaySentence } from './highlightCopy'

export type HighlightKind = 'yesterday' | 'recap' | 'badge' | 'spotlight'

const Heading = ({ children }: { children: ReactNode }) => <h3 className="mb-2 mt-5 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted first:mt-0">{children}</h3>
const List = ({ items, testId }: { items: HabitLine[]; testId: string }) => items.length === 0
  ? <p className="text-[15px] text-muted">{nothingLine}</p>
  : <ul data-testid={testId} className="m-0 list-none p-0">{items.map((h) => <li key={h.id} className="flex min-h-11 items-center border-b border-[var(--hair)] py-2 text-[17px] last:border-b-0">{h.name}</li>)}</ul>
const Footer = ({ label, onClick }: { label: string; onClick: () => void }) =>
  <button type="button" onClick={onClick} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink active:scale-[0.98]">{label}</button>

/** The full list behind a carousel card: which habits were done or not, last week's habits, or the badge's progress. */
export function HighlightSheet({ open, kind, yesterday, recap, badge, spotlight = null, onClose, onOpenDay, onOpenProgress, onOpenHabits, onReflect, reflected }: {
  open: boolean; kind: HighlightKind
  yesterday: YesterdayHighlight | null; recap: RecapHighlight | null; badge: BadgeHighlight | null; spotlight?: SpotlightHighlight | null
  onClose: () => void; onOpenDay: (key: string) => void; onOpenProgress: () => void; onOpenHabits?: () => void
  /** Optional: offered under the recap, never opened by itself. `reflected` says the week already has an answer. */
  onReflect?: () => void; reflected?: boolean
}) {
  const go = (fn: () => void) => () => { onClose(); fn() }
  if (kind === 'yesterday' && yesterday) {
    return (
      <Sheet open={open} onClose={onClose} title={sheetTitle.yesterday} size="auto" footer={<Footer label={openYesterday} onClick={go(() => onOpenDay(yesterday.date))} />}>
        <p className="serif text-[26px] leading-8">{yesterday.done} of {yesterday.total}</p>
        <p className="mt-1 text-[15px] text-muted">{yesterdaySentence(yesterday)}{yesterday.strongest ? ` ${strongestLine(yesterday.strongest)}` : ''}</p>
        <Heading>{doneHeading}</Heading><List items={yesterday.doneHabits} testId="yesterday-done" />
        <Heading>{notDoneHeading}</Heading><List items={yesterday.notDone} testId="yesterday-notdone" />
      </Sheet>
    )
  }
  if (kind === 'recap' && recap) {
    return (
      <Sheet open={open} onClose={onClose} title={sheetTitle.recap} size="auto" footer={<div className="grid gap-2"><Footer label={openProgress} onClick={go(onOpenProgress)} />{onReflect && <button type="button" onClick={go(onReflect)} className="h-12 w-full font-semibold text-accent">{reflected ? reflectEdit : reflectWeek}</button>}</div>}>
        <p className="text-sm text-muted">{recapRange(recap.week)}</p>
        <p className="serif mt-1 text-[26px] leading-8">{recapHeadline(recap.week)}</p>
        <p className="mt-1 text-[15px] text-muted">{recapPerfect(recap.week.perfectDays)}{recap.best ? ` · ${recapBest(recap.best.name)}` : ''}</p>
        <p className="mt-3 text-[17px] leading-6">{recapSentence(recap.week)}</p>
        {recap.nudge && <p className="mt-1 text-[15px] text-muted">{nudgeLine(recap.nudge.name)}</p>}
        <Heading>Habits</Heading>
        <ul data-testid="recap-habits" className="m-0 list-none p-0">
          {recap.habits.map((h) => (
            <li key={h.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-[var(--hair)] py-2 text-[17px] last:border-b-0"><span className="min-w-0">{h.name}</span><span className="shrink-0 text-[15px] text-muted">{weekHabitLine(h.done, h.eligible)}</span></li>
          ))}
        </ul>
      </Sheet>
    )
  }
  if (kind === 'badge' && badge) {
    return (
      <Sheet open={open} onClose={onClose} title={sheetTitle.badge} size="auto" footer={<Footer label={closeLabel} onClick={onClose} />}>
        <p className="serif text-[26px] leading-8">{badgeTitle[badge.id]}</p>
        <p className="mt-1 text-[15px] text-muted">{badgeNote[badge.id]}</p>
        <p className="mt-4 flex items-center gap-2 text-[17px]"><Icon name="check" size={18} />{badgeProgressLine(badge)}</p>
      </Sheet>
    )
  }
  if (kind === 'spotlight' && spotlight) {
    return (
      <Sheet open={open} onClose={onClose} title={sheetTitle.spotlight} size="auto" footer={<Footer label={onOpenHabits ? openHabits : closeLabel} onClick={onOpenHabits ? go(onOpenHabits) : onClose} />}>
        <p className="serif text-[26px] leading-8">{spotlight.name}</p>
        <p className="mt-1 text-[15px] text-muted">{spotlightLabel}</p>
        <p data-testid="spotlight-count" className="mt-3 text-[17px] leading-6">{spotlightLine(spotlight)}. {spotlightSentence(spotlight)}</p>
      </Sheet>
    )
  }
  return null
}
