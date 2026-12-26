import { usePhoto } from '../../lib/photo'
import { Suspense, lazy, useMemo, useState } from 'react'
import { badgeHighlight, recapHighlight, spotlightHighlight } from '../../domain/highlights'
import { makeCtx } from '../../domain/today'
import { dayPromptId, reflectionFor, weekPromptId } from '../../domain/reflectMoments'
import { promptTitle } from '../../domain/reflectPrompts'
import type { Data, DateKey } from '../../domain/types'
import type { Store } from '../../state/store'
import { SubHeading } from '../challenges/shared'
import { useReflect } from '../reflect/useReflect'
import { NextBadgeCard, RecapSummaryCard, ReflectCard, SpotlightCard } from '../today/HighlightCards'
import type { HighlightKind } from '../today/HighlightSheet'
import { highlightsEmpty, highlightsTitle } from './copy'

const HighlightSheet = lazy(() => import('../today/HighlightSheet').then((m) => ({ default: m.HighlightSheet })))

/**
 * Every highlight that has something to say, with none cut by the Today cap. It builds the same cards by the same rules
 * as Today, except the recap stays here all week and the evening question shows at any hour while it is unanswered.
 */
export function HighlightsPage({ data, today, store, goTo, onBack }: {
  data: Data; today: DateKey; store: Store
  goTo: (t: 'today' | 'habits' | 'progress') => void; onBack: () => void
}) {
  usePhoto('night')
  const ctx = useMemo(() => makeCtx(data), [data])
  const recap = useMemo(() => recapHighlight(data, today, ctx, { always: true }), [data, today, ctx])
  const badge = useMemo(() => badgeHighlight(data, today, ctx), [data, today, ctx])
  const spotlight = useMemo(() => spotlightHighlight(data, today, ctx), [data, today, ctx])
  const dayId = dayPromptId(today)
  const hasHabits = data.habits.some((h) => !h.archivedAt)
  const reflectDue = hasHabits && !reflectionFor(data.reflections, today, dayId)
  const reflect = useReflect(store, data.reflections)
  const [sheet, setSheet] = useState<{ kind: HighlightKind; open: boolean } | null>(null)

  const cards = [
    recap ? <RecapSummaryCard key="r" r={recap} onOpen={() => setSheet({ kind: 'recap', open: true })} /> : null,
    badge ? <NextBadgeCard key="b" b={badge} onOpen={() => setSheet({ kind: 'badge', open: true })} /> : null,
    spotlight ? <SpotlightCard key="p" s={spotlight} onOpen={() => setSheet({ kind: 'spotlight', open: true })} /> : null,
    reflectDue ? <ReflectCard key="f" title={promptTitle(dayId)} onOpen={() => reflect.ask(today, dayId)} /> : null,
  ].filter(Boolean)

  return (
    <div>
      <SubHeading title={highlightsTitle} detail={`${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`} onBack={onBack} />
      {cards.length === 0 ? <p data-testid="highlights-empty" className="rounded-card bg-tint p-5 text-muted">{highlightsEmpty}</p> : (
        <ul data-testid="highlights-list" className="m-0 grid list-none gap-3 p-0">{cards.map((c, i) => <li key={i}>{c}</li>)}</ul>
      )}
      <div aria-hidden="true" className="h-8" />
      {sheet && (
        <Suspense fallback={null}>
          <HighlightSheet open={sheet.open} kind={sheet.kind} yesterday={null} recap={recap} badge={badge} spotlight={spotlight}
            onClose={() => setSheet((s) => (s ? { ...s, open: false } : s))} onOpenDay={() => goTo('today')} onOpenProgress={onBack} onOpenHabits={() => goTo('habits')}
            onReflect={recap ? () => reflect.ask(recap.week.to, weekPromptId(recap.week.from)) : undefined}
            reflected={!!recap && !!reflectionFor(data.reflections, recap.week.to, weekPromptId(recap.week.from))} />
        </Suspense>
      )}
      {reflect.sheet}
    </div>
  )
}
