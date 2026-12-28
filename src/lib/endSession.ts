import { setSignedOutNotice, SYNC_KEY } from './account'
import { signOut } from './authClient'
import { postToServer } from './push'
import type { Store } from '../state/store'

export const SIGNED_OUT_TEXT = {
  gone: 'This account was deleted, so you’ve been signed out. Your habits are still on this device. Reminders here were turned off.',
  ended: 'Your sign-in ended, so you’ve been signed out. Your habits are still on this device. Reminders here were turned off.',
}

/** This device's push address, without asking for permission or creating one. */
async function pushEndpoint(): Promise<string | undefined> {
  try { return (await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription())?.endpoint } catch { return undefined }
}

/**
 * Signs this device out for good: the account was deleted or its session is over. Habits stay.
 * Reminders are turned off first, so nothing about them is sent up again after the account is gone.
 */
export async function leaveAccount(store: Store, deleted: boolean): Promise<void> {
  await store.updateSettings({ remindersOn: false })
  if (deleted) { try { localStorage.removeItem(SYNC_KEY) } catch { /* storage unavailable */ } }
  await signOut()
  const endpoint = await pushEndpoint()
  if (endpoint) void postToServer({ action: 'remove', endpoint })
}

export async function signedOutByServer(store: Store, why: 'gone' | 'ended'): Promise<void> {
  await leaveAccount(store, why === 'gone')
  setSignedOutNotice(SIGNED_OUT_TEXT[why])
}
