import { supabase } from './authClient'

export interface Profile { user_id: string; handle: string; handle_set_at: string; photo_path: string | null }

export const cleanHandle = (raw: string) => raw.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20)
export const validHandle = (h: string) => /^[a-z0-9_]{3,20}$/.test(h)
export const suggestHandle = (name: string) => cleanHandle(name.trim().replace(/\s+/g, '_'))

async function myId() {
  const id = (await supabase().auth.getSession()).data.session?.user.id
  if (!id) throw new Error('signed out')
  return id
}

/** Profiles of these people, with a short-lived link for each uploaded picture. */
export async function profilesOf(ids: string[]): Promise<Record<string, Profile & { photo: string | null }>> {
  if (!ids.length) return {}
  const { data, error } = await supabase().from('profiles').select('*').in('user_id', ids)
  if (error) throw error
  const rows = data as Profile[]
  const paths = rows.flatMap((r) => (r.photo_path ? [r.photo_path] : []))
  const links = paths.length ? (await supabase().storage.from('avatars').createSignedUrls(paths, 3600)).data ?? [] : []
  return Object.fromEntries(rows.map((r) => [r.user_id, { ...r, photo: links.find((l) => l.path === r.photo_path)?.signedUrl ?? null }]))
}
export async function myProfile(): Promise<(Profile & { photo: string | null }) | null> {
  const id = await myId()
  return (await profilesOf([id]))[id] ?? null
}
export async function setHandle(wanted: string) {
  const { error } = await supabase().rpc('set_handle', { wanted })
  if (error) throw error
}

/** A square 512 px JPEG cut from the middle of the chosen picture. */
async function square(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 512, 512)
  image.close()
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no picture'))), 'image/jpeg', 0.85))
}
async function setPath(id: string, photo_path: string | null) {
  const { error } = await supabase().from('profiles').update({ photo_path, updated_at: new Date().toISOString() }).eq('user_id', id)
  if (error) throw error
}
export async function uploadPhoto(file: File) {
  const id = await myId()
  const path = `${id}/avatar.jpg`
  const { error } = await supabase().storage.from('avatars').upload(path, await square(file), { upsert: true, contentType: 'image/jpeg' })
  if (error) throw error
  await setPath(id, path)
}
export async function removePhoto() {
  const id = await myId()
  await setPath(id, null)
  const { error } = await supabase().storage.from('avatars').remove([`${id}/avatar.jpg`])
  if (error) throw error
}
