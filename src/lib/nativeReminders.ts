import { LocalNotifications } from '@capacitor/local-notifications'
import { App } from '@capacitor/app'
import { buildPushSnapshot } from './push'
import { planReminders } from './nativePlan'
import { readSound, SOUNDS, SOUND_EVENT, type SoundId } from './nativeSound'
import { refreshNativePermission } from './reminders'
import { toKey } from '../domain/dates'
import { isDone } from '../domain/schedule'
import { makeCtx } from '../domain/today'
import type { Store } from '../state/store'

const TEST_ID = 100_000

/** A channel's sound cannot change once made, so each sound has its own channel. */
async function setUp() {
  for (const s of SOUNDS) await LocalNotifications.createChannel({ id: `telos-${s.id}`, name: `Reminders: ${s.label}`, importance: 4, sound: `${s.id}.wav`, vibration: true })
  await LocalNotifications.registerActionTypes({ types: [{ id: 'habit', actions: [{ id: 'done', title: 'Mark done', foreground: true }] }] })
}

const base = (sound: SoundId) => ({ channelId: `telos-${sound}`, sound: `${sound}.wav`, smallIcon: 'ic_stat_telos', iconColor: '#D9A92E' })

export async function sendNativeTest(delayMs = 5000): Promise<boolean> {
  if ((await refreshNativePermission()) !== 'granted') return false
  await setUp()
  await LocalNotifications.schedule({ notifications: [{ ...base(readSound()), id: TEST_ID, title: 'Telos test', body: 'Reminders are working on this phone.', schedule: { at: new Date(Date.now() + delayMs), allowWhileIdle: true } }] })
  return true
}

/** Keeps the phone's alarms matching the habits: after every change, and each time the app comes back. */
export function startNativeReminders(store: Store): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last = ''
  let chain = Promise.resolve()

  const run = async () => {
    if ((await refreshNativePermission()) !== 'granted') { last = ''; return }
    const { data, timer: t } = store.getSnapshot()
    const now = Date.now()
    const snap = buildPushSnapshot(data, t, now)
    const plan = data.settings.remindersOn
      ? planReminders(snap.prefs, now, snap.timerEndsAt ? { endsAt: snap.timerEndsAt, label: snap.timerLabel } : undefined)
      : []
    const sound = readSound()
    const sig = JSON.stringify([plan, sound])
    if (sig === last) return
    await setUp()
    const { notifications: waiting } = await LocalNotifications.getPending()
    if (waiting.length) await LocalNotifications.cancel({ notifications: waiting.map((n) => ({ id: n.id })) })
    if (plan.length) await LocalNotifications.schedule({
      notifications: plan.map((p, i) => ({
        ...base(sound), id: i + 1, title: p.title, body: p.body, schedule: { at: new Date(p.at), allowWhileIdle: true },
        ...(p.canDone ? { actionTypeId: 'habit' } : {}), extra: { habitId: p.habitId, date: toKey(new Date(p.at)) },
      })),
    })
    last = sig
  }
  const schedule = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => { chain = chain.then(run).catch(() => { last = '' }) }, 1000) }

  const unsub = store.subscribe(schedule)
  window.addEventListener(SOUND_EVENT, schedule)
  const resumed = App.addListener('resume', schedule)
  const acted = LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    const { habitId, date } = (notification.extra ?? {}) as { habitId?: string; date?: string }
    if (actionId !== 'done' || !habitId || date !== toKey(new Date())) return
    const { data } = store.getSnapshot()
    const h = data.habits.find((x) => x.id === habitId && !x.archivedAt)
    if (h && h.type === 'done' && !isDone(h, makeCtx(data).log(h.id, date), date)) store.toggleDone(h, date)
  })
  schedule()
  return () => {
    unsub(); window.removeEventListener(SOUND_EVENT, schedule)
    if (timer) clearTimeout(timer)
    void resumed.then((h) => h.remove()); void acted.then((h) => h.remove())
  }
}
