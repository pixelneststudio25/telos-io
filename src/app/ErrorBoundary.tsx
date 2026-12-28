import { Component, type ReactNode } from 'react'
import type { TelosDB } from '../state/db'

/** Reads the saved data straight from the database and downloads it, without needing the app to render. */
export async function exportFromDb(db?: TelosDB, now = new Date()): Promise<boolean> {
  try {
    // Loaded on demand so the crash screen adds nothing to the first load.
    const [{ TelosDB: DB, loadAll }, { serializeBackup }, { downloadText }] = await Promise.all([import('../state/db'), import('../state/backup'), import('../lib/download')])
    db = db ?? new DB()
    const data = await loadAll(db)
    await downloadText(`telos-backup-${now.toISOString().slice(0, 10)}.json`, serializeBackup(data, now), 'application/json')
    return true
  } catch { return false }
}

export function CrashScreen({ onReload }: { onReload: () => void }) {
  return <div role="alert" className="fixed inset-0 z-[90] grid place-items-center bg-[var(--bg)] p-6 text-ink">
    <div className="w-full max-w-[420px] text-center">
      <h1 className="serif text-[28px] leading-8">Something went wrong</h1>
      <p className="mt-3 text-muted">Your habits are still saved on this phone. Reload to try again, or save a copy first.</p>
      <button type="button" onClick={onReload} className="mt-6 h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Reload Telos</button>
      <SaveCopy />
    </div>
  </div>
}

function SaveCopy() {
  return <button type="button" className="mt-3 h-14 w-full rounded-control bg-tint font-semibold" onClick={(e) => {
    const b = e.currentTarget
    void exportFromDb().then((ok) => { b.textContent = ok ? 'Copy saved' : 'Couldn’t read your data' })
  }}>Save a copy of my data</button>
}

/** Catches render errors anywhere below it. Shows a calm recovery screen instead of a white page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <CrashScreen onReload={() => location.reload()} /> : this.props.children }
}
