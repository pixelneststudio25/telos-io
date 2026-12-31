import { useCallback, useEffect, useRef, useState } from 'react'

/** Shortest time a spinner stays up, so a quick job does not just flicker. */
const MIN_MS = 500

/**
 * Busy state for a button that does real work. A second tap while it runs is ignored.
 * The action starts inside the tap itself, which permission and install prompts need.
 */
export function useBusy(minMs = MIN_MS) {
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  // The minimum-time wait can outlive the page that started it, so check before updating.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const run = useCallback(async (action: () => unknown) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    const started = Date.now()
    try { await action() } finally {
      const left = minMs - (Date.now() - started)
      if (left > 0) await new Promise((done) => setTimeout(done, left))
      running.current = false
      if (mounted.current) setBusy(false)
    }
  }, [minMs])
  return [busy, run] as const
}

/** A button's label while it works: a small ring in the text colour, then the words. */
export function BusyLabel({ busy, working, children }: { busy: boolean; working: string; children: string }) {
  if (!busy) return <>{children}</>
  return (
    <span className="inline-flex items-center justify-center gap-2">
      <span aria-hidden="true" data-testid="busy-spinner" className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-pulse" />
      {working}
    </span>
  )
}
