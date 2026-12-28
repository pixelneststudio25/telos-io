import type { Habit } from '../domain/types'
import { isNative } from './native'

/** True when this build has the Supabase and VAPID settings that push delivery needs. Otherwise the page says so plainly. */
export const deliveryLive = (): boolean => isNative() || Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY && import.meta.env.VITE_VAPID_PUBLIC_KEY)

export type Permission = 'unsupported' | 'default' | 'granted' | 'denied'

let nativePermission: Permission = 'default'
/** Android is asked through the plugin, so the answer is kept here for screens that need it at once. */
export async function refreshNativePermission(): Promise<Permission> {
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const { display } = await LocalNotifications.checkPermissions()
    nativePermission = display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default'
  } catch { nativePermission = 'unsupported' }
  return nativePermission
}

export function permissionState(): Permission {
  if (isNative()) return nativePermission
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

/** Ask the browser once. Resolves to the new state; never throws. */
export async function askPermission(): Promise<Permission> {
  if (isNative()) {
    try { await (await import('@capacitor/local-notifications')).LocalNotifications.requestPermissions() } catch { /* refused */ }
    return refreshNativePermission()
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  try { await Notification.requestPermission() } catch { /* some browsers only support the callback form */ }
  return permissionState()
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

export interface Clock12 { hour: number; minute: number; meridiem: 'AM' | 'PM' }

/** "20:30" to 8, 30, PM. Anything unreadable falls back to the given default. */
export function splitClock(value: string | undefined, fallback = '09:00'): Clock12 {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value ?? '') ?? /^(\d{1,2}):(\d{2})$/.exec(fallback)!
  const h = Math.min(23, Number(m[1])), min = Math.min(59, Number(m[2]))
  return { hour: h % 12 || 12, minute: min, meridiem: h < 12 ? 'AM' : 'PM' }
}

export function joinClock(hour: number, minute: number, meridiem: 'AM' | 'PM'): string {
  const h = (hour % 12) + (meridiem === 'PM' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function clock12(value: string | undefined): string {
  if (!value) return ''
  const c = splitClock(value)
  return `${c.hour}:${String(c.minute).padStart(2, '0')} ${c.meridiem}`
}

/** Wheels move in 5-minute steps, so a stored 20:32 shows as 20:30 when opened. */
export const snapMinute = (m: number): number => (Math.round(m / 5) * 5) % 60

/** The time a habit's reminder starts at when it is switched on. */
export function defaultReminder(h: Pick<Habit, 'timeOfDay'>): string {
  return { morning: '08:00', afternoon: '13:00', evening: '20:00', anytime: '09:00' }[h.timeOfDay]
}

/** True when the clock time falls inside quiet hours, including a window that crosses midnight. */
export function isQuiet(time: string, quiet?: { from: string; to: string }): boolean {
  if (!quiet || quiet.from === quiet.to) return false
  return quiet.from < quiet.to ? time >= quiet.from && time < quiet.to : time >= quiet.from || time < quiet.to
}

export const DEFAULT_QUIET = { from: '22:00', to: '07:00' } as const
