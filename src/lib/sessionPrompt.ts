/**
 * One interruption per session. The first moment that wants the person's attention (the install offer today,
 * the app tour and the notification ask later) claims the session; everything after it waits for the next visit.
 * A session is one page load, so this lives in memory and needs no storage.
 */
let claimed = false

/** True when nothing has interrupted this session yet. Does not claim it. */
export const sessionPromptFree = (): boolean => !claimed

/** Claims the session. Returns false when something else already did. */
export function claimSessionPrompt(): boolean {
  if (claimed) return false
  claimed = true
  return true
}

/** Test helper: start a fresh session. */
export const resetSessionPromptForTests = () => { claimed = false }
