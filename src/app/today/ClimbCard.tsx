import { DigitRoll } from '../../components/DigitRoll'
import path from '../../assets/summit-path.webp'
import sunrise from '../../assets/sunrise.webp'
import type { DayView } from '../../domain/today'
import { sentence } from './Cards'

/** The trail in the photograph, lower slope (above the card’s words) to summit, in the image's own pixels (736 x 560). */
const TRAIL: [number, number][] = [[305, 402], [340, 376], [356, 354], [382, 330], [346, 320], [330, 303], [316, 285], [326, 262], [322, 244], [330, 205], [334, 150], [328, 95], [322, 34]]

/** The point a given fraction of the way along the trail. */
export function trailPoint(ratio: number): [number, number] {
  const lengths = TRAIL.slice(1).map(([x, y], i) => Math.hypot(x - TRAIL[i][0], y - TRAIL[i][1]))
  let left = Math.min(1, Math.max(0, ratio)) * lengths.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i]) {
      const t = lengths[i] ? left / lengths[i] : 0
      return [TRAIL[i][0] + (TRAIL[i + 1][0] - TRAIL[i][0]) * t, TRAIL[i][1] + (TRAIL[i + 1][1] - TRAIL[i][1]) * t]
    }
    left -= lengths[i]
  }
  return TRAIL[TRAIL.length - 1]
}

/** Today's card: a mountain trail with a marker that climbs as habits are finished. The words are real text. */
export function ClimbCard({ view, label, streak, isToday, isFuture, hour = 0, level = 0, allPaused = false }: {
  view: DayView; label: string; streak: number; isToday: boolean; isFuture: boolean; hour?: number; level?: number; allPaused?: boolean
}) {
  const ratio = isFuture || view.total === 0 ? 0 : view.done / view.total
  const summit = !isFuture && view.total > 0 && view.done === view.total
  const [x, y] = trailPoint(ratio)
  // A morning with nothing ticked yet greets with a sunrise; the trail takes over at the first tick.
  const morning = isToday && hour < 12 && view.done === 0 && view.total > 0 && !view.paused && !allPaused
  return (
    <article data-state={view.paused ? 'resting' : allPaused ? 'paused' : view.total === 0 ? 'empty' : summit ? 'summit' : 'climbing'}
      className={`relative flex aspect-[736/560] h-full min-h-[220px] w-full flex-col overflow-hidden rounded-card bg-[#1d241c] p-4 text-white ${summit ? 'ring-2 ring-inset ring-[var(--gold)]' : ''}`}>
      <svg aria-hidden="true" viewBox="0 0 736 560" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <image href={morning ? sunrise : path} width="736" height="560" />
        {!morning && <g className="transition-transform duration-700 ease-out" style={{ transform: `translate(${x}px, ${y}px)` }}>
          <circle r="24" fill={summit ? 'var(--gold)' : '#3FC1B4'} opacity="0.35" />
          <circle r="13" fill={summit ? 'var(--gold)' : '#3FC1B4'} stroke="#fff" strokeWidth="5" />
        </g>}
      </svg>
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(5_10_18/0.55),transparent_38%,transparent_55%,rgb(5_10_18/0.82))]" />
      <div role="progressbar" aria-label="Today’s progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="sr-only" />
      <div className="relative flex items-start justify-between gap-3 [text-shadow:0_1px_8px_rgb(0_0_0/0.6)]">
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="serif flex items-baseline gap-2 text-[34px] leading-[38px]">
            <DigitRoll value={isFuture ? 0 : view.done} />
            <span className="text-[18px]">of {view.total}</span>
          </p>
        </div>
        {level > 0 && <p className="rounded-full bg-black/45 px-3 py-1 text-[13px] font-semibold [text-shadow:none]">Level {level}</p>}
      </div>
      <div className="relative mt-auto [text-shadow:0_1px_8px_rgb(0_0_0/0.8)]">
        <p className="text-[15px] font-medium leading-[22px]">{allPaused ? 'Welcome back. Your habits are paused.' : sentence(view, isToday, isFuture)}</p>
        {isToday && streak >= 2 && (
          <p className="text-[13px]">{streak}-day streak{hour >= 18 && view.total - view.done > 0 && ` · finish ${view.total - view.done} more to keep it`}</p>
        )}
      </div>
    </article>
  )
}
