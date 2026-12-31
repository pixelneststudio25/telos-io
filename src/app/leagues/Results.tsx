import { useState } from 'react'
import { CardPreview } from '../../components/CardPreview'
import { SettingsGroup, SettingsRow } from '../../components/settings'
import { awardsOf, type Result } from '../../lib/leagues'
import { drawWinnerCard, loadArt } from '../../lib/shareCard'
import peak from '../../assets/bg-peak.webp'
import trail from '../../assets/bg-trail.webp'
import night from '../../assets/bg-night.webp'
import dawn from '../../assets/bg-today.webp'
import ascent from '../../assets/bg-progress.webp'
import { Avatar } from './ProfileEditor'

const ART = [peak, trail, night, dawn, ascent]
type Faces = Record<string, { handle: string; photo: string | null }>

/** Frozen final standings, the winners, and my own card. */
export function Results({ results, faces, uid, onAgain }: { results: Result[]; faces: Faces; uid: string; onAgain: () => void }) {
  const [card, setCard] = useState<{ photo: HTMLImageElement | null } | null>(null)
  const [open, setOpen] = useState(false)
  const [withOthers, setWithOthers] = useState(false)
  const mine = results.find((r) => r.user_id === uid)
  const awards = mine ? awardsOf(mine) : []
  const winners = results.filter((r) => r.place === 1)
  const podium = results.filter((r) => r.user_id !== uid && (r.place ?? 9) <= 3 && awardsOf(r).length).slice(0, 3)
  const share = async () => {
    const src = faces[uid]?.photo
    setCard({ photo: src ? await loadArt('challenge', 4000, src) : null })
    setOpen(true)
  }
  return (
    <section aria-label="Final results" className="grid grid-cols-1 gap-3">
      <div className="rounded-card border border-[var(--gold)] bg-surface p-4 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Final results</p>
        <p className="serif break-words text-2xl">{winners.length ? `${winners.map((w) => w.display_name).join(' and ')} ${winners.length > 1 ? 'share the win' : 'wins'}` : 'No winner this time'}</p>
      </div>
      <ol className="grid grid-cols-1 gap-2">{results.map((r) => (
        <li key={r.user_id} className={`flex min-h-16 items-center gap-3 rounded-card bg-surface px-3 ${r.user_id === uid ? 'ring-1 ring-[var(--gold)]' : ''}`}>
          <span className="serif w-6 text-center text-xl">{r.rank}</span>
          <Avatar name={r.display_name} src={faces[r.user_id]?.photo} />
          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.display_name}</span><span className="block truncate text-xs text-muted">{awardsOf(r).join(' · ')}</span></span>
          <span className="serif text-2xl">{r.score}%</span>
        </li>
      ))}</ol>
      {!!awards.length && <button type="button" className="h-14 w-full btn btn-primary" onClick={() => void share()}>Share my award</button>}
      {!!awards.length && !!podium.length && <label className="flex min-h-12 items-center gap-3 px-1 text-sm"><input type="checkbox" className="size-5" checked={withOthers} onChange={(e) => setWithOthers(e.target.checked)} />Add friends’ names to my card</label>}
      <button type="button" className="h-14 w-full btn btn-secondary" onClick={onAgain}>Run it again</button>
      {mine && card && <CardPreview open={open} onClose={() => setOpen(false)} title="Your award" kind="challenge" art={ART[mine.theme - 1] ?? peak}
        habitLabel="Show league name" filename="telos-league.png" message="My Telos league result" alt={`${awards[0]} card for ${mine.display_name}`}
        draw={(ctx, o, c) => drawWinnerCard(ctx, { title: awards.join(' · '), name: mine.display_name, place: mine.place ?? undefined, others: withOthers ? `With ${podium.map((r) => r.display_name.split(' ')[0]).join(', ')}` : undefined, score: `${mine.score}% · ${mine.completed} habits done`, league: c.showHabit ? mine.league_name : undefined }, card.photo, o)} />}
    </section>
  )
}

export function TrophyShelf({ results, onOpen }: { results: Result[]; onOpen: (league: string) => void }) {
  const won = results.filter((r) => awardsOf(r).length)
  if (!won.length) return null
  return (
    <div className="-mt-4"><SettingsGroup title="Trophy shelf">{won.map((r) => <SettingsRow key={r.league_id} icon="star" label={awardsOf(r).join(' · ')} hint={`${r.league_name} · ${r.score}%`} onClick={() => onOpen(r.league_id)} />)}</SettingsGroup></div>
  )
}
