import { useEffect, useState } from 'react'

export type LoadingPhase = 'idle' | 'hidden' | 'skeleton' | 'message' | 'retry'

/**
 * The plan's timing rules: under 150 ms show nothing, 150 ms to 1 s a skeleton,
 * past 1 s add a plain message, past 5 s add a Retry button.
 */
export function useLoadingPhase(loading: boolean): LoadingPhase {
  const [phase, setPhase] = useState<LoadingPhase>(loading ? 'hidden' : 'idle')
  useEffect(() => {
    if (!loading) { setPhase('idle'); return }
    setPhase('hidden')
    const t = [setTimeout(() => setPhase('skeleton'), 150), setTimeout(() => setPhase('message'), 1000), setTimeout(() => setPhase('retry'), 5000)]
    return () => t.forEach(clearTimeout)
  }, [loading])
  return phase
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  return online
}
