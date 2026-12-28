/** The reminder sound is a choice about this phone, so it stays on it. */
export const SOUNDS = [{ id: 'summit', label: 'Summit chime' }, { id: 'bell', label: 'Temple bell' }, { id: 'drop', label: 'Water drop' }] as const
export type SoundId = (typeof SOUNDS)[number]['id']
const KEY = 'telos.reminderSound'
export const SOUND_EVENT = 'telos:reminder-sound'

export function readSound(): SoundId {
  try { const v = localStorage.getItem(KEY); return SOUNDS.find((s) => s.id === v)?.id ?? 'summit' } catch { return 'summit' }
}
export function writeSound(id: SoundId) {
  try { localStorage.setItem(KEY, id) } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(SOUND_EVENT))
}
