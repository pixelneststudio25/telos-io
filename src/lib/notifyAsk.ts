import { askPermission, deliveryLive, permissionState, type Permission } from './reminders'
import type { Store } from '../state/store'

/** The reminders ask is made once per device. Cleared by Erase (see DEVICE_KEYS in the store). */
export const NOTIFY_ASKED_KEY = 'telos.notifyAsked'

/** With storage unavailable there is no way to remember it was asked, so it counts as asked and never nags. */
export function notifyAsked(): boolean {
  try { return localStorage.getItem(NOTIFY_ASKED_KEY) !== null } catch { return true }
}
export function markNotifyAsked(now = Date.now()): void {
  try { localStorage.setItem(NOTIFY_ASKED_KEY, String(now)) } catch { /* storage unavailable */ }
}

export interface NotifyInput { permission: Permission; configured: boolean; remindersOn: boolean; asked: boolean }

/** Only where delivery is set up, the browser has not been asked yet, Reminders is off, and this flow has not asked before. */
export const canAskNotifications = (i: NotifyInput): boolean => i.configured && i.permission === 'default' && !i.remindersOn && !i.asked

export const currentNotifyInput = (remindersOn: boolean): NotifyInput => ({ permission: permissionState(), configured: deliveryLive(), remindersOn, asked: notifyAsked() })

/** Asks the browser, and switches Reminders on only if the person allows it. Call it straight from a tap: iPhone insists. */
export async function turnOnReminders(store: Store): Promise<Permission> {
  const p = await askPermission()
  if (p === 'granted') await store.updateSettings({ remindersOn: true })
  return p
}

export const reminderToast = (p: Permission): string =>
  p === 'granted' ? 'Reminders on. Choose times in You, then Reminders.' : 'Notifications weren’t allowed. You can change that in your browser settings.'
