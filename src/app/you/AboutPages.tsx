import { useAccount } from '../../lib/account'
import { SettingsGroup } from '../../components/settings'
import { WHATS_NEW } from './whatsNew'

const DATA_LOCAL = { title: 'Your data stays on this phone', body: 'Without signing in, everything is saved on this device only, so back it up from the Data section before you switch phones or clear your browser.' }
const DATA_SYNCED = { title: 'Your data is synced', body: 'It is saved on this device and in your account, so your other devices can show it. A backup from the Data section is still a copy that’s yours to keep.' }
const HOW: { title: string; body: string }[] = [
  { title: 'The goal line', body: 'A thin line fills as you finish today’s habits and turns gold when the day is complete.' },
  { title: 'Streaks and rest', body: 'Rest days, Skip and Pause hold your place instead of breaking your streak.' },
  { title: 'Seasons', body: 'A Season is a stretch of weeks with a focus and the habits that belong to it. Its dates stay fixed, even when Pause is on.' },
  { title: 'Challenges', body: 'Pick daily habits and keep them going for 7, 30 or 66 days. One miss ends the attempt, unless a Shield covers the day. Skip and Pause freeze the clock.' },
]

export function HowPage() {
  const signedIn = !!useAccount()
  return (
    <div className="pb-8">
      {[signedIn ? DATA_SYNCED : DATA_LOCAL, ...HOW].map((h) => (
        <section key={h.title} className="mb-3 rounded-card bg-surface p-5">
          <h2 className="serif text-[19px] leading-6">{h.title}</h2>
          <p className="mt-1.5 text-[15px] leading-6 text-muted">{h.body}</p>
        </section>
      ))}
    </div>
  )
}

export function WhatsNewPage() {
  return (
    <div className="pb-8">
      {WHATS_NEW.map((e) => (
        <SettingsGroup key={e.title} title={e.date}>
          <div className="p-4">
            <h2 className="serif text-[19px] leading-6">{e.title}</h2>
            <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-[15px] leading-6 text-muted">{e.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        </SettingsGroup>
      ))}
    </div>
  )
}
