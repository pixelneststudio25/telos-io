import { WHATS_NEW, type WhatsNewEntry } from '../app/you/whatsNew'

/** Per device: the newest pop-up release this person has seen (or never needed to). */
const KEY = 'telos.whatsnew.seen'
const newest = (): WhatsNewEntry | undefined => WHATS_NEW.find((e) => e.popup?.length)

/** The release to announce, or null. If storage can't be read, stay quiet rather than repeat on every open. */
export function pendingNews(): WhatsNewEntry | null {
  const entry = newest()
  if (!entry) return null
  try { return localStorage.getItem(KEY) === entry.id ? null : entry } catch { return null }
}

export function markNewsSeen(): void {
  const entry = newest()
  if (!entry) return
  try { localStorage.setItem(KEY, entry.id) } catch { /* storage unavailable */ }
}
