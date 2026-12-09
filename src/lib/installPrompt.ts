import type { InstallMode } from './install'
import { canAskNotifications, type NotifyInput } from './notifyAsk'

export interface InstallOfferInput {
  mode: InstallMode
  /** The 30-day "Not now" is still running (or storage is unavailable, which counts as dismissed). */
  dismissed: boolean
  /** Something else has already interrupted this session. */
  sessionBusy: boolean
  /** A sheet that must not be stacked on is open right now (a challenge closeout, Add habit, setup replay). */
  blocked: boolean
}

/**
 * Whether to offer installing Telos right after a completion: where the browser has made an install offer
 * ('prompt'), and on iPhone and iPad ('ios'), where the sheet is the Add to Home Screen guide. Never when already installed.
 */
export const shouldOfferInstall = (i: InstallOfferInput): boolean =>
  (i.mode === 'prompt' || i.mode === 'ios') && !i.dismissed && !i.sessionBusy && !i.blocked

export type PromptChoice = 'install' | 'notify' | null

/**
 * The one thing that may interrupt after a completion. Install comes first. Once Telos runs as an installed app,
 * the reminders ask takes its place. Nothing else, and nothing when the session has already been interrupted.
 */
export function choosePrompt(i: InstallOfferInput & { standalone: boolean; notify: NotifyInput }): PromptChoice {
  if (i.sessionBusy || i.blocked) return null
  if (shouldOfferInstall(i)) return 'install'
  if (i.standalone && canAskNotifications(i.notify)) return 'notify'
  return null
}

/** How long to wait after a completion, so the offer never covers the "done · Undo" toast. */
export const INSTALL_OFFER_DELAY_MS = 1500
