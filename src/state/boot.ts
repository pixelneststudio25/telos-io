import { useCallback, useEffect, useState } from 'react'
import { toKey } from '../domain/dates'
import type { Data, TimerState } from '../domain/types'
import { TelosDB, loadAll, requestPersistence, runMigrationIfNeeded } from './db'

export type BootState = { status: 'loading' } | { status: 'ready'; db: TelosDB; data: Data; timer: TimerState | null } | { status: 'error' }

/** Ready only when fonts and saved data are ready. No artificial delay lives here. */
export async function bootApp(): Promise<{ db: TelosDB; data: Data; timer: TimerState | null }> {
  const db = new TelosDB()
  const [data] = await Promise.all([
    (async () => {
      await runMigrationIfNeeded(db, localStorage, toKey(new Date()))
      void requestPersistence()
      const loaded = await loadAll(db)
      // Pass 9: an account that has never had reward markers is marked as having seen what it already holds, before anything draws.
      // Only the first launch after the update needs this, so the rules load on demand and stay out of the first chunk.
      if (loaded.settings.rewards) return loaded
      const { withSeededRewards } = await import('../domain/rewards')
      const seeded = withSeededRewards(loaded, toKey(new Date()))
      if (seeded !== loaded) await db.kv.put({ key: 'settings', value: seeded.settings }).catch(() => {})
      return seeded
    })(),
    document.fonts?.ready ?? Promise.resolve(),
  ])
  const timer = ((await db.kv.get('timer'))?.value as TimerState | undefined) ?? null
  return { db, data, timer }
}

export function useBoot() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<BootState>({ status: 'loading' })
  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    bootApp().then((r) => live && setState({ status: 'ready', ...r })).catch(() => live && setState({ status: 'error' }))
    return () => { live = false }
  }, [attempt])
  const retry = useCallback(() => setAttempt((a) => a + 1), [])
  return { state, retry }
}
