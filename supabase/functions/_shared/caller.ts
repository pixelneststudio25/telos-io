// Who is calling. Kept free of Deno imports so the app's tests can run it.

export type GetUser = (token: string) => Promise<{ id: string } | null>

/**
 * The account behind a request, taken only from a verified token and never from the body.
 * `anonymous`: no token, or the public key. `invalid`: a token that does not check out.
 */
export async function resolveCaller(headers: Headers, getUser: GetUser): Promise<{ kind: 'user'; id: string } | { kind: 'anonymous' } | { kind: 'invalid' }> {
  const token = (headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!token || token === headers.get('apikey')) return { kind: 'anonymous' }
  const user = await getUser(token)
  return user ? { kind: 'user', id: user.id } : { kind: 'invalid' }
}

export interface DeleteDeps {
  getUser: GetUser
  /** Deletes the sign-in itself; the database cascades to everything the account owns. */
  deleteUser: (id: string) => Promise<boolean>
  /** Writes the ID to the deletion list and drops entries older than any backup. */
  remember: (id: string) => Promise<void>
}

/** Deletes the caller's own account and no other. The request body is never read. */
export async function deleteOwnAccount(headers: Headers, deps: DeleteDeps): Promise<{ status: number; body: { ok?: true; error?: string } }> {
  const caller = await resolveCaller(headers, deps.getUser)
  if (caller.kind !== 'user') return { status: 401, body: { error: 'unauthorized' } }
  if (!(await deps.deleteUser(caller.id))) return { status: 500, body: { error: 'delete_failed' } }
  try { await deps.remember(caller.id) } catch (e) { console.error('delete-account: deleted, but not added to account_deletions', caller.id, (e as Error).message) }
  return { status: 200, body: { ok: true } }
}
