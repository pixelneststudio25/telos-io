import { useSyncExternalStore } from 'react'
import type { Data } from '../domain/types'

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
  'needs-choice': 'This phone and your account both have data, so nothing has been synced or changed. Choose below what to keep.',
}

export type MergeChoice = 'combine' | 'account' | 'phone'
export interface SideCount { habits: number; days: number }
export interface Conflict { phone: SideCount; account: SideCount; matches: string[]; /** For the backup file when the phone's data replaces it. */ accountData: Data }

let conflict: Conflict | null = null
let chooser: ((choice: MergeChoice) => void) | undefined
export function setConflict(next: Conflict | null): void { conflict = next; listeners.forEach((l) => l()) }
export const useConflict = (): Conflict | null => useSyncExternalStore(subscribe, () => conflict, () => conflict)
export function setChooser(next: typeof chooser): void { chooser = next }
export function chooseMerge(choice: MergeChoice): void { chooser?.(choice) }
