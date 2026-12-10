/**
 * Small per-device first-run moments: the one-time name prompt on You, and how often the intention shows.
 * (The first-Today hint became step one of the app tour, see lib/tour.ts.) All in localStorage, all cleared by Erase (see DEVICE_KEYS in the store).
 * Kept tiny and dependency-free because Today imports it on the first load.
 */
/** The old first-Today hint's key. No longer written; Erase still clears it from devices that have it. */
export const LEGACY_HINT_KEY = 'telos.firstHint'
export const NAME_PROMPT_KEY = 'telos.namePromptSeen'

const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* storage unavailable: the moment simply does not show */ } }

/** The soft "add your name" prompt on You: only when there is no name, and only until it has been shown once. */
export function shouldShowNamePrompt(name: string): boolean {
  if (name.trim()) return false
  // With storage unavailable there is no way to remember it was shown, so it is not shown at all.
  try { return localStorage.getItem(NAME_PROMPT_KEY) === null } catch { return false }
}
export const markNamePromptSeen = () => write(NAME_PROMPT_KEY, '1')

/** The intention appears on one day in three ("now and then"), the same days all day, with no state to keep. */
export function showIntentionOn(dayKey: string): boolean {
  const [y, m, d] = dayKey.split('-').map(Number)
  if (!y || !m || !d) return false
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) % 3 === 0
}
