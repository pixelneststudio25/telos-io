// Saves (or removes) one phone's push subscription and its reminder schedule, and sends a test notification on request.
// Called by the app with the public anon key, or with the person's own token when signed in. The table has Row Level Security on and no policies,
// so the anon key cannot read or write it directly: only this function can, using the service role.
// Deploy so it accepts the public key: supabase functions deploy push-sync --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { testPayload } from '../_shared/due.ts'
import { endpointHost, isAllowedPushEndpoint } from '../_shared/endpoint.ts'
import { resolveCaller } from '../_shared/caller.ts'

const MAX_BODY_BYTES = 70_000
const MAX_SUBSCRIPTIONS = 5000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > MAX_BODY_BYTES) return json({ error: 'too_large' }, 413)
  let body: any
  try { body = JSON.parse(await req.text()) } catch { return json({ error: 'json' }, 400) }

  const endpoint = body?.endpoint ?? body?.subscription?.endpoint
  if (!isAllowedPushEndpoint(endpoint)) return json({ error: 'endpoint' }, 400)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  if (body.action === 'remove') {
    const { error } = await db.from('push_subscriptions').delete().eq('endpoint', endpoint)
    if (error) { console.error('push-sync: remove failed', error.code, error.message); return json({ error: 'db', code: error.code ?? null }, 500) }
    return json({ ok: true })
  }

  if (body.action === 'test') {
    const { data: row, error } = await db.from('push_subscriptions').select('endpoint,p256dh,auth').eq('endpoint', endpoint).maybeSingle()
    if (error) { console.error('push-sync: test lookup failed', error.code, error.message); return json({ error: 'db', code: error.code ?? null }, 500) }
    if (!row) return json({ error: 'not_registered' }, 404)
    try {
      webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(testPayload()), { TTL: 120, urgency: 'high' })
      return json({ ok: true })
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; message?: string }
      console.error(`push-sync: test send failed on ${endpointHost(endpoint)} status=${err.statusCode ?? 'none'}`, String(err.body ?? err.message ?? '').slice(0, 200))
      if (err.statusCode === 404 || err.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', endpoint)
      return json({ error: 'send_failed', status: err.statusCode ?? null }, 502)
    }
  }

  const keys = body.subscription?.keys
  if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') return json({ error: 'keys' }, 400)
  if (typeof body.tz !== 'string' || body.tz.length > 64) return json({ error: 'tz' }, 400)
  if (!body.prefs || typeof body.prefs !== 'object' || JSON.stringify(body.prefs).length > 60000) return json({ error: 'prefs' }, 400)
  const timerAt = typeof body.timerEndsAt === 'number' && Number.isFinite(body.timerEndsAt) ? new Date(body.timerEndsAt).toISOString() : null

  // The account comes from the token alone. Signed out is stored as no account, which also unlinks a phone.
  const caller = await resolveCaller(req.headers, async (token) => (await db.auth.getUser(token)).data.user)
  if (caller.kind === 'invalid') return json({ error: 'unauthorized' }, 401)

  // New phones only: refuse once the table is implausibly large, so the free database cannot be filled by abuse.
  const { data: existing, error: lookupError } = await db.from('push_subscriptions').select('endpoint').eq('endpoint', endpoint).maybeSingle()
  if (lookupError) { console.error('push-sync: lookup failed', lookupError.code, lookupError.message); return json({ error: 'db', code: lookupError.code ?? null }, 500) }
  if (!existing) {
    const { count } = await db.from('push_subscriptions').select('endpoint', { count: 'exact', head: true })
    if ((count ?? 0) >= MAX_SUBSCRIPTIONS) return json({ error: 'full' }, 503)
  }

  const { error } = await db.from('push_subscriptions').upsert({
    endpoint, user_id: caller.kind === 'user' ? caller.id : null, p256dh: keys.p256dh, auth: keys.auth, tz: body.tz, prefs: body.prefs,
    timer_ends_at: timerAt, timer_label: timerAt && typeof body.timerLabel === 'string' ? body.timerLabel.slice(0, 80) : null,
    updated_at: new Date().toISOString(),
  })
  if (error) { console.error('push-sync: save failed', error.code, error.message); return json({ error: 'db', code: error.code ?? null }, 500) }
  return json({ ok: true })
})
