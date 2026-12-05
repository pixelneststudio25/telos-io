// Runs every minute from pg_cron. Finds what is due in each person's own time zone and sends it.
// Deployed with --no-verify-jwt and guarded by the x-cron-secret header instead.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { dueNotifications, localNow, timerPayload, type Payload, type PushPrefs } from '../_shared/due.ts'

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET') || !Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 })
  webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const nowMs = Date.now()
  const { data: rows, error } = await db.from('push_subscriptions').select('*')
  if (error) return new Response('db', { status: 500 })

  let sent = 0, dropped = 0
  for (const row of rows ?? []) {
    const prefs = row.prefs as PushPrefs
    const payloads: Payload[] = dueNotifications(prefs, localNow(row.tz, nowMs))
    // A finished timer is something the person started, so quiet hours do not hold it back. Anything older than 30 minutes is stale.
    const endsAt = row.timer_ends_at ? Date.parse(row.timer_ends_at) : NaN
    if (!Number.isNaN(endsAt) && endsAt <= nowMs) {
      if (nowMs - endsAt < 30 * 60_000) payloads.push(timerPayload(row.timer_label))
      await db.from('push_subscriptions').update({ timer_ends_at: null, timer_label: null }).eq('endpoint', row.endpoint)
    }
    for (const p of payloads) {
      try {
        await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify(p), { TTL: 600, urgency: 'normal' })
        sent++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) { await db.from('push_subscriptions').delete().eq('endpoint', row.endpoint); dropped++; break }
      }
    }
  }
  return new Response(JSON.stringify({ sent, dropped }), { headers: { 'Content-Type': 'application/json' } })
})
