import { SettingsGroup } from '../../components/settings'
import { WHATS_NEW } from './whatsNew'

const HOW: { title: string; body: string }[] = [
  { title: 'Your data is yours', body: 'Everything is saved on this device. Sign in, where offered, to keep your devices in step. Without an account, back up from Your data before you switch phones or clear your browser.' },
  { title: 'The goal line', body: 'A thin line fills as you finish today’s habits and turns gold when the day is complete.' },
  { title: 'Streaks and rest', body: 'Rest days, Skip and Pause hold your place instead of breaking your streak.' },
  { title: 'Seasons', body: 'A Season is a stretch of weeks with a focus and the habits that belong to it. Its dates stay fixed, even when Pause is on.' },
  { title: 'Challenges', body: 'Pick daily habits and keep them going for 7, 30 or 66 days. One miss ends the attempt, unless a Shield covers the day. Skip and Pause freeze the clock.' },
]

export function HowPage() {
  return (
    <div className="pb-8">
      {HOW.map((h) => (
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
