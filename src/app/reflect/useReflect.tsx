import { lazy, Suspense, useCallback, useRef, useState, type ReactNode } from 'react'
import { reflectionFor } from '../../domain/reflectMoments'
import type { DateKey, Reflection } from '../../domain/types'
import type { Store } from '../../state/store'

const ReflectionSheet = lazy(() => import('./ReflectionSheet').then((m) => ({ default: m.ReflectionSheet })))

/**
 * Owns one lazy ReflectionSheet for a screen. `ask(date, promptId)` opens it for that moment, with the person's
 * existing answer filled in if there is one. The existing answer is read once, when asked, so saving does not reshuffle the sheet.
 */
export function useReflect(store: Store, reflections: Reflection[]): { ask: (date: DateKey, promptId: string) => void; sheet: ReactNode; open: boolean } {
  const latest = useRef(reflections); latest.current = reflections
  const [target, setTarget] = useState<{ date: DateKey; promptId: string; existing?: Reflection } | null>(null)
  const ask = useCallback((date: DateKey, promptId: string) => setTarget({ date, promptId, existing: reflectionFor(latest.current, date, promptId) }), [])
  const sheet = target
    ? <Suspense fallback={null}><ReflectionSheet open promptId={target.promptId} date={target.date} existing={target.existing} store={store} onClose={() => setTarget(null)} /></Suspense>
    : null
  return { ask, sheet, open: !!target }
}
