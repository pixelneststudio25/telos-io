import type { WeekRollup } from '../../domain/progress'
import { GoalLine } from '../../components/GoalLine'
import type { Settings } from '../../domain/types'
import { recapBest, recapHeadline, recapKicker, recapPerfect, recapSentence } from './insightCopy'

/**
 * Last finished week. Quiet: words only. Balanced: adds the goal line. Full: the line turns gold with one sweep when the week was perfect.
 */
export function RecapCard({ week, reward }: { week: WeekRollup; reward: Settings['reward'] }) {
  const perfect = week.rate === 100
  return (
    <section aria-labelledby="recap-title" data-testid="progress-recap" data-reward={reward} className={`card ${reward === 'full' && perfect ? 'card-reward' : 'card-plain'}`}>
      <h2 id="recap-title" className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{recapKicker(week)}</h2>
      <p className="serif mt-2 text-[28px] leading-[34px]">{recapHeadline(week)}</p>
      <p className="mt-1 text-[15px] leading-6 text-muted">{recapPerfect(week.perfectDays)}{week.bestHabit ? ` · ${recapBest(week.bestHabit.name)}` : ''}</p>
      {reward !== 'quiet' && (
        <div className="mt-4"><GoalLine value={week.eligible ? week.completed / week.eligible : 0} complete={reward === 'full' && perfect} sweep={reward === 'full'} label="Last week" /></div>
      )}
      <p className="mt-4 text-[17px] leading-6">{recapSentence(week)}</p>
    </section>
  )
}
