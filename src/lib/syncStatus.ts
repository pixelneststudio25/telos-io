import { useSyncExternalStore } from 'react'

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'needs-choice'
let status: SyncStatus = 'idle'
const listeners = new Set<() => void>()
export function setSyncStatus(next: SyncStatus): void { status = next; listeners.forEach((l) => l()) }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
export const useSyncStatus = (): SyncStatus => useSyncExternalStore(subscribe, () => status, () => status)

export const SYNC_TEXT: Record<SyncStatus, string> = {
  idle: 'Sync starts in a moment.',
  syncing: 'Syncing…',
  synced: 'Synced. Changes show up on your other devices when you open Telos there.',
  offline: 'You’re offline. Changes are saved here and will sync later.',
  error: 'Couldn’t sync. Your changes are safe on this phone and Telos will try again.',
  'needs-choice': 'This phone and your account both have data, so nothing has been synced or changed. Choosing how to combine them is coming next.',
}
