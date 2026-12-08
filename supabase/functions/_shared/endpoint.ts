// Which push-service addresses Telos will ever send to. No Deno or browser APIs, so Vitest tests this same file.
// A phone supplies its own endpoint, so without this check anyone could make the server call any web address.

const EXACT = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'])
const SUFFIXES = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com']

export function isAllowedPushEndpoint(raw: unknown): boolean {
  if (typeof raw !== 'string' || raw.length > 1000) return false
  let url: URL
  try { url = new URL(raw) } catch { return false }
  if (url.protocol !== 'https:' || url.username || url.password) return false
  if (url.port && url.port !== '443') return false
  const host = url.hostname.toLowerCase()
  return EXACT.has(host) || SUFFIXES.some((s) => host.endsWith(s))
}

/** Just the host, for logs. Never log the full address: it is a secret that lets anyone push to that phone. */
export function endpointHost(raw: string): string {
  try { return new URL(raw).hostname } catch { return 'invalid' }
}
