import { useCallback, useEffect, useState } from 'react'
import { toKey } from '../domain/dates'
import type { Data } from '../domain/types'
import { TelosDB, loadAll, requestPersistence, runMigrationIfNeeded } from './db'

export type BootState = { status: 'loading' } | { status: 'ready'; db: TelosDB; data: Data } | { status: 'error' }

/** Ready only when fonts and saved data are ready. No artificial delay lives here. */
export async function bootApp(): Promise<{ db: TelosDB; data: Data }> {
  const db = new TelosDB()
  const [data] = await Promise.all([
    (async () => {
      await runMigrationIfNeeded(db, localStorage, toKey(new Date()))
      void requestPersistence()
      return loadAll(db)
    })(),
    document.fonts?.ready ?? Promise.resolve(),
  ])
  return { db, data }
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
