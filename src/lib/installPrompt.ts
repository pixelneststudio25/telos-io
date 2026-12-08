import type { InstallMode } from './install'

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
 * Whether to offer installing Telos right after a completion. Only where the browser has made an install offer
 * ('prompt'): iPhone has no install dialog and gets its own guide in a later batch. Never when already installed.
 */
export const shouldOfferInstall = (i: InstallOfferInput): boolean =>
  i.mode === 'prompt' && !i.dismissed && !i.sessionBusy && !i.blocked

/** How long to wait after a completion, so the offer never covers the "done · Undo" toast. */
export const INSTALL_OFFER_DELAY_MS = 1500
