import { useEffect, useState, useSyncExternalStore } from 'react'

/** One celebration on screen at a time. Each asks for a turn; the rest wait in the order they arrived. */
let queue: symbol[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** True once it is this caller's turn. */
export function useStageTurn(active = true): boolean {
  const [id] = useState(() => Symbol('celebration'))
  useEffect(() => {
    if (!active) return
    queue = [...queue, id]
    emit()
    return () => { queue = queue.filter((q) => q !== id); emit() }
  }, [active, id])
  return useSyncExternalStore(subscribe, () => queue[0] === id)
}

export const useStageBusy = (): boolean => useSyncExternalStore(subscribe, () => queue.length > 0)
