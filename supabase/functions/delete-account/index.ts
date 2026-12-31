// Deletes the signed-in caller's account. The service role stays on the server.
// Deploy: supabase functions deploy delete-account --no-verify-jwt   (the token is verified here)
import { createClient } from 'npm:@supabase/supabase-js@2'
import { deleteOwnAccount } from '../_shared/caller.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/** Longer than the 8 weeks backups are kept. */
const REMEMBER_DAYS = 63

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const out = await deleteOwnAccount(req.headers, {
    getUser: async (token) => (await db.auth.getUser(token)).data.user,
    deleteUser: async (id) => {
      await db.storage.from('avatars').remove([`${id}/avatar.jpg`])
      const { error } = await db.auth.admin.deleteUser(id)
      if (error) console.error('delete-account: failed', error.status, error.message)
      return !error
    },
    remember: async (id) => {
      const { error } = await db.from('account_deletions').upsert({ user_id: id })
      if (error) throw new Error(error.message)
      await db.from('account_deletions').delete().lt('deleted_at', new Date(Date.now() - REMEMBER_DAYS * 86_400_000).toISOString())
    },
  })
  return json(out.body, out.status)
})
