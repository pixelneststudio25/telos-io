import { describe, expect, it } from 'vitest'
import { endpointHost, isAllowedPushEndpoint } from '../supabase/functions/_shared/endpoint'

describe('isAllowedPushEndpoint', () => {
  it('accepts the real push services', () => {
    for (const url of [
      'https://fcm.googleapis.com/fcm/send/abc123',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/QWxs',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
      'https://abc.push.apple.com/3/device/xyz',
    ]) expect(isAllowedPushEndpoint(url), url).toBe(true)
  })
  it('rejects anything else, including look-alikes and internal addresses', () => {
    for (const url of [
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com.evil.example/x',
      'https://evil.example/fcm.googleapis.com',
      'https://notfcm.googleapis.com.attacker.io',
      'https://169.254.169.254/latest/meta-data',
      'https://localhost/x',
      'https://user:pass@fcm.googleapis.com/x',
      'https://fcm.googleapis.com:8443/x',
      'ftp://fcm.googleapis.com/x',
      'not a url',
      '',
    ]) expect(isAllowedPushEndpoint(url), url).toBe(false)
  })
  it('rejects non-strings and very long values', () => {
    expect(isAllowedPushEndpoint(undefined)).toBe(false)
    expect(isAllowedPushEndpoint(42)).toBe(false)
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/' + 'a'.repeat(1000))).toBe(false)
  })
  it('logs only the host', () => {
    expect(endpointHost('https://fcm.googleapis.com/fcm/send/secret-token')).toBe('fcm.googleapis.com')
    expect(endpointHost('nonsense')).toBe('invalid')
  })
})
