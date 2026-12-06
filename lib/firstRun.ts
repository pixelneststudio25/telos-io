/**
 * Small per-device first-run moments: the Today hint, the one-time name prompt on You, and how often the
 * intention shows. All in localStorage, all cleared by Erase (see DEVICE_KEYS in the store).
 * Kept tiny and dependency-free because Today imports it on the first load.
 */
export const HINT_KEY = 'telos.firstHint'
export const NAME_PROMPT_KEY = 'telos.namePromptSeen'

/** Shown once, on the first habit, until the first completion or a tap. */
export const FIRST_HINT = 'Tap the circle when it’s done.'

const read = (key: string): string | null => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* storage unavailable: the moment simply does not show */ } }

/** Setup finished on this device: the next Today shows the hint. Not called by Replay setup or a restore. */
export const markHintPending = () => write(HINT_KEY, 'pending')
export const hintPending = () => read(HINT_KEY) === 'pending'
export const dismissHint = () => write(HINT_KEY, 'done')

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
