import { useEffect, useState } from 'react'

/** Current time in ms, refreshed every `every` ms while `active`, and again when the tab becomes visible. */
export function useNow(every: number, active = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), every)
    const vis = () => { if (document.visibilityState === 'visible') setNow(Date.now()) }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [every, active])
  return now
}

/** Keeps the screen awake while `on` (a running timer). Quietly does nothing where Wake Lock is unsupported. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let live = true
    const grab = () => navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else void l.release() }).catch(() => {})
    void grab()
    const vis = () => { if (document.visibilityState === 'visible') void grab() }
    document.addEventListener('visibilitychange', vis)
    return () => { live = false; document.removeEventListener('visibilitychange', vis); void lock?.release() }
  }, [on])
}
