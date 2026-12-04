/** Android vibrates; iPhone has no web vibration API (a Safari workaround is tested in a later pass). */
export function haptic(enabled: boolean, kind: 'tick' | 'success' = 'tick') {
  if (!enabled || typeof navigator === 'undefined' || !navigator.vibrate) return
  try { navigator.vibrate(kind === 'tick' ? 8 : [12, 40, 18]) } catch { /* unsupported */ }
}
