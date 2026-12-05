import type { Insight } from '../../domain/insights'
import { insightKicker, insightText } from './insightCopy'

/** One quiet sentence. Same card on Progress and in the Today carousel. */
export function InsightCard({ insight, fill = false }: { insight: Insight; fill?: boolean }) {
  return (
    <article data-testid="insight-card" data-insight={insight.id} className={`flex flex-col rounded-card p-5 ${fill ? 'h-full min-h-[132px]' : ''}`}
      style={{ background: 'color-mix(in srgb, var(--accent) 7%, var(--surface))' }}>
      <p className="text-sm text-muted">{insightKicker}</p>
      <p className="serif mt-1 text-[21px] leading-[28px]">{insightText(insight)}</p>
    </article>
  )
}
