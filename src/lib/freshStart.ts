import { toKey } from '../domain/dates'
import type { Store } from '../state/store'
import { exclusive, syncOnce, type Remote, type StateStore } from './sync'

/**
 * Fresh start for a signed-in person: finish a sync, reset the account, apply it here, sync again.
 * Throws, with nothing changed on this phone, when the account cannot be reset. Once the account has been reset,
 * any later failure is left to the next sync, which finishes the job from the reset time.
 */
export function freshStartAccount(store: Store, userId: string, remote: Remote, states: StateStore, now = () => new Date().toISOString()): Promise<void> {
  return exclusive(async () => {
    if ((await syncOnce(store, userId, remote, states, now)) !== 'synced') throw new Error('needs-choice')
    await remote.freshStart!()
    await store.freshStart(toKey(new Date(now())))
    try { await syncOnce(store, userId, remote, states, now) } catch (e) { console.warn('sync after fresh start failed', e) }
  })
}
