import { useEffect, useSyncExternalStore } from 'react'

/** Which photograph sits behind the top of the screen. An inner screen can claim one while it is open. */
export type Photo = 'today' | 'habits' | 'progress' | 'you' | 'peak' | 'trail' | 'night'

let claims: Photo[] = []
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

export function usePhoto(photo: Photo) {
  useEffect(() => {
    claims = [...claims, photo]; emit()
    return () => { const i = claims.lastIndexOf(photo); claims = claims.filter((_, n) => n !== i); emit() }
  }, [photo])
}
export const useClaimedPhoto = (): Photo | undefined => useSyncExternalStore(subscribe, () => claims[claims.length - 1], () => undefined)
