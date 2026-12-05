// Saves (or removes) one phone's push subscription and its reminder schedule.
// Called by the app with the public anon key. The table has Row Level Security on and no policies,
// so the anon key cannot read or write it directly: only this function can, using the service role.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  let body: any
  try { body = await req.json() } catch { return json({ error: 'json' }, 400) }

  const endpoint = body?.endpoint ?? body?.subscription?.endpoint
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || endpoint.length > 1000) return json({ error: 'endpoint' }, 400)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  if (body.action === 'remove') {
    const { error } = await db.from('push_subscriptions').delete().eq('endpoint', endpoint)
    return error ? json({ error: 'db' }, 500) : json({ ok: true })
  }

  const keys = body.subscription?.keys
  if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') return json({ error: 'keys' }, 400)
  if (typeof body.tz !== 'string' || body.tz.length > 64) return json({ error: 'tz' }, 400)
  if (!body.prefs || typeof body.prefs !== 'object' || JSON.stringify(body.prefs).length > 60000) return json({ error: 'prefs' }, 400)
  const timerAt = typeof body.timerEndsAt === 'number' && Number.isFinite(body.timerEndsAt) ? new Date(body.timerEndsAt).toISOString() : null

  const { error } = await db.from('push_subscriptions').upsert({
    endpoint, p256dh: keys.p256dh, auth: keys.auth, tz: body.tz, prefs: body.prefs,
    timer_ends_at: timerAt, timer_label: timerAt && typeof body.timerLabel === 'string' ? body.timerLabel.slice(0, 80) : null,
    updated_at: new Date().toISOString(),
  })
  return error ? json({ error: 'db' }, 500) : json({ ok: true })
})
