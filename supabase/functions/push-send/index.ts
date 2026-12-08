// Runs every minute from pg_cron. Finds what fell due in each person's own time zone since the last run and sends it.
// Deployed with --no-verify-jwt and guarded by the x-cron-secret header instead.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { dueInWindow, timerPayload, type Payload, type PushPrefs } from '../_shared/due.ts'
import { endpointHost } from '../_shared/endpoint.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('forbidden', { status: 403 })

  const missing = ['VAPID_SUBJECT', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !Deno.env.get(k))
  if (missing.length) { console.error('push-send: missing secrets', missing.join(',')); return json({ error: 'config', missing }, 500) }
  try {
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
  } catch (e) {
    console.error('push-send: invalid VAPID details', (e as Error).message)
    return json({ error: 'vapid' }, 500)
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const nowMs = Date.now()
  const { data: rows, error } = await db.from('push_subscriptions').select('*')
  if (error) {
    // 42501 means the table has no GRANT for service_role. See supabase/README.md.
    console.error('push-send: could not read push_subscriptions', error.code, error.message)
    return json({ error: 'db', code: error.code ?? null }, 500)
  }

  let sent = 0, dropped = 0, failed = 0
  for (const row of rows ?? []) {
    const host = endpointHost(row.endpoint)
    const lastRun = row.last_run_at ? Date.parse(row.last_run_at) : NaN
    const fromMs = Number.isNaN(lastRun) ? nowMs - 60_000 : lastRun
    const payloads: Payload[] = dueInWindow(row.prefs as PushPrefs, row.tz, fromMs, nowMs)

    // A finished timer is something the person started, so quiet hours do not hold it back. Anything older than 30 minutes is stale.
    const endsAt = row.timer_ends_at ? Date.parse(row.timer_ends_at) : NaN
    const update: Record<string, unknown> = { last_run_at: new Date(nowMs).toISOString() }
    if (!Number.isNaN(endsAt) && endsAt <= nowMs) {
      if (nowMs - endsAt < 30 * 60_000) payloads.push(timerPayload(row.timer_label))
      update.timer_ends_at = null
      update.timer_label = null
    }

    let gone = false
    for (const p of payloads) {
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(p), { TTL: 600, urgency: 'normal' })
        sent++
      } catch (e) {
        const err = e as { statusCode?: number; body?: string; message?: string }
        if (err.statusCode === 404 || err.statusCode === 410) {
          await db.from('push_subscriptions').delete().eq('endpoint', row.endpoint)
          dropped++; gone = true
          console.warn(`push-send: dropped expired subscription on ${host} (${err.statusCode})`)
          break
        }
        failed++
        console.error(`push-send: send failed on ${host} status=${err.statusCode ?? 'none'} kind=${p.kind}`, String(err.body ?? err.message ?? '').slice(0, 200))
      }
    }
    if (!gone) {
      const { error: upError } = await db.from('push_subscriptions').update(update).eq('endpoint', row.endpoint)
      if (upError) console.error('push-send: could not save run time', upError.code, upError.message)
    }
  }
  return json({ sent, dropped, failed, checked: rows?.length ?? 0 })
})
