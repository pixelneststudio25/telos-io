import { checkAccount, requestAccountDeletion } from './authClient'
import { leaveAccount } from './endSession'
import { exclusive } from './sync'
import type { Store } from '../state/store'

export type DeleteResult = 'deleted' | 'offline' | 'failed'

/** Waits for any sync in progress and holds the next one back until this device has signed out. */
export function deleteAccount(store: Store, remove = requestAccountDeletion, check = checkAccount): Promise<DeleteResult> {
  return exclusive(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline'
    let done = false
    try { done = await remove() } catch { /* checked below */ }
    // The answer can be lost on a poor connection after the account has already gone.
    if (!done) done = await check().then((s) => s === 'gone', () => false)
    if (!done) return 'failed'
    await leaveAccount(store, true)
    return 'deleted'
  })
}
