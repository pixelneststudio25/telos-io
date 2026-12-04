import type { DayView } from '../domain/today'
import type { HeaderProgress } from '../components/ScreenHeader'

/** Header goal line for a day: nothing scheduled or a future day shows an empty line, a finished day turns gold. */
export function headerProgress(view: DayView, future = false): HeaderProgress {
  if (future || view.total === 0) return { value: 0 }
  return { value: view.done / view.total, complete: view.done === view.total }
}

/** "2 of 5 done", "Nothing scheduled", "5 planned": the live half of every header subline. `suffix` adds " today" where the date is not shown. */
export function doneLabel(view: DayView, future = false, suffix = ''): string {
  if (view.paused) return 'Paused'
  if (view.total === 0) return `Nothing scheduled${suffix}`
  if (future) return `${view.total} planned`
  return `${view.done === view.total ? 'All done' : `${view.done} of ${view.total} done`}${suffix}`
}
