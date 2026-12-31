import { supabase as getClient } from './authClient'

export interface League { id: string; owner_id: string | null; name: string; code: string; weeks: number; min_active: number; starts_on: string; ended_on: string | null; theme: number; max_members: number }
export interface Member { user_id: string; display_name: string; avatar_url?: string | null; joined_on?: string; streak?: number }
export interface Preview { id: string; name: string; weeks: number; min_active: number; starts_on: string; members: number; status: 'open' | 'member' | 'ended' | 'closed' | 'full'; theme: number; max_members: number; inviter?: string | null }

export const lastDay = (l: { starts_on: string; weeks: number }) => new Date(Date.parse(`${l.starts_on}T12:00Z`) + (l.weeks * 7 - 1) * 864e5).toISOString().slice(0, 10)
export const localDay = (d = new Date()) => d.toLocaleDateString('en-CA')

function ok<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error
  return data
}
async function me() {
  const { data } = await getClient().auth.getSession()
  const user = data.session?.user
  if (!user) throw new Error('signed out')
  const photo = user.user_metadata?.avatar_url as string | undefined
  return { id: user.id, avatar: photo?.startsWith('https://') && photo.length <= 500 ? photo : null }
}

export const myLeagues = async () => ok(await getClient().from('leagues').select('*').order('created_at', { ascending: false })) as League[]
export const members = async (league: string) => ok(await getClient().from('league_members').select('user_id, display_name, avatar_url, joined_on, streak').eq('league_id', league)) as Member[]
export const myId = async () => (await me()).id

export async function createLeague(v: { name: string; weeks: number; minActive: number; startsOn: string; displayName: string; theme: number; maxMembers: number }) {
  const { avatar } = await me()
  const made = ok(await getClient().rpc('create_league', { name: v.name, weeks: v.weeks, min_active: v.minActive, starts_on: v.startsOn, display_name: v.displayName.slice(0, 40), avatar_url: avatar, today: localDay(), theme: v.theme, max_members: v.maxMembers })) as { id: string }[]
  return made[0].id
}
export const preview = async (code: string) => (ok(await getClient().rpc('league_preview', { invite: code, today: localDay() })) as Preview[])[0] ?? null
export async function join(code: string, displayName: string) {
  const { avatar } = await me()
  return ok(await getClient().rpc('join_league', { invite: code, display_name: displayName.slice(0, 40), avatar_url: avatar, today: localDay() })) as string
}
export const newCode = async (league: string) => ok(await getClient().rpc('new_league_code', { league })) as string
export const endLeague = async (league: string) => { ok(await getClient().rpc('end_league', { league, today: localDay() })) }
/** Leave, or (for the creator) remove someone. */
export const removeMember = async (league: string, user: string) => { ok(await getClient().from('league_members').delete().eq('league_id', league).eq('user_id', user)) }
export const setLimit = async (league: string, top: number) => { ok(await getClient().rpc('set_member_limit', { league, top })) }
export const rename = async (league: string, name: string) => { ok(await getClient().rpc('rename_league', { league, new_name: name })) }
export const handOver = async (league: string, user: string) => { ok(await getClient().rpc('hand_over_league', { league, new_owner: user })) }

export interface Result { league_id: string; user_id: string; league_name: string; theme: number; display_name: string; rank: number; score: number; completed: number; players: number; place: number | null; improved: boolean; iron: boolean; finalized_at: string }
/** Freezes any of my leagues that are over, then returns every result I may see. */
export async function results(): Promise<Result[]> {
  ok(await getClient().rpc('finalize_my_leagues'))
  return ok(await getClient().from('league_results').select('*').order('finalized_at', { ascending: false }).order('rank')) as Result[]
}
export const awardsOf = (r: Result) => [r.place === 1 ? 'Champion' : r.place === 2 ? 'Second place' : r.place === 3 ? 'Third place' : null, r.improved ? 'Most improved' : null, r.iron ? 'Iron streak' : null].filter((a): a is string => !!a)

export interface Rematch { code: string; name: string; by_name: string }
export const rematches = async () => ((await getClient().rpc('my_rematches', { today: localDay() })).data ?? []) as Rematch[]
export const linkRematch = async (previous: string, league: string) => { await getClient().rpc('link_rematch', { previous, league }) }
