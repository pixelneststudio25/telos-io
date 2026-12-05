import { useEffect, useMemo, useRef } from 'react'
import { pickInsight, type Insight } from '../../domain/insights'
import type { Data, DateKey } from '../../domain/types'
import { readLastShown, writeLastShown } from '../../lib/insightMemory'

/** Today's insight. Picked once per day and remembered, so Today and Progress agree and it does not flip as you log habits. */
export function useInsight(data: Data, today: DateKey): Insight | null {
  const last = useRef(readLastShown())
  const insight = useMemo(() => pickInsight(data, today, last.current), [data, today])
  useEffect(() => {
    if (!insight || (last.current?.date === today && last.current.insight === insight)) return
    last.current = { date: today, insight }
    writeLastShown(last.current)
  }, [insight, today])
  return insight
}
