import { Fragment, useState } from 'react'
import { createPortal } from 'react-dom'
import { useToast } from '../../components/Toast'
import { Icon } from '../../icons'
declare const __BUILD_DATE__: string
import { useBackLayer } from '../../lib/backstack'
import { isNative } from '../../lib/native'
import { APP_VERSION } from '../../lib/version'
import { Practice } from './Practice'
import { ARTICLES, SHOW, TOPICS, near, search, words, type Article, type Topic } from './articles'
import { haptic } from '../../lib/haptics'
import './help.css'
import { FIXABLE, FixIt } from './FixIt'
import type { Store } from '../../state/store'
import camp from '../../assets/onboarding/camp.webp'
import dawn from '../../assets/onboarding/dawn.webp'
import path from '../../assets/slides/sunrise-path.webp'
import summit from '../../assets/onboarding/summit.webp'
import pass from '../../assets/slides/pass.webp'
import valley from '../../assets/slides/valley.webp'
import trail from '../../assets/onboarding/trailhead.webp'
import lake from '../../assets/slides/lake.webp'
import road from '../../assets/slides/dusk.webp'
import trees from '../../assets/bg-trail.webp'
import mist from '../../assets/slides/mist.webp'

const ART: Record<Topic, [string, string]> = {
  Today: [dawn, 'Your day, one step at a time.'], Habits: [path, 'Build what you want to repeat.'], Progress: [summit, 'See how far you have climbed.'], Leagues: [pass, 'Better with company.'],
  You: [valley, 'Make Telos feel like yours.'], Reminders: ['/cards/card-streak-7.webp', 'A gentle nudge, on time.'], Tasks: [trail, 'What is up ahead.'], 'Backup and sync': [lake, 'Keep your climb safe.'],
  'Android app': [road, 'Telos in your pocket.'], Faith: [trees, 'Your walk, daily.'],
}

const EMAIL = 'daniel@pixelnestdev.com'
const device = () => (isNative() ? 'Android app' : /android/i.test(navigator.userAgent) ? 'Android browser' : /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone or iPad browser' : 'Computer browser')
const row = 'flex min-h-13 w-full items-center justify-between gap-3 rounded-[14px] bg-surface px-4 py-2 text-left text-[15px] font-medium'

export default function HelpScreen({ store, leagues, faith, onClose, onGo, onTour, onShow }: { store: Store; leagues: boolean; faith: boolean; onClose: () => void; onGo: (t: NonNullable<Article['target']>) => void; onTour: () => void; onShow: (tab: NonNullable<Article['target']>['tab'], anchor: string) => void }) {
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState<Topic | null>(null)
  const [open, setOpen] = useState<Article | null>(null)
  const [trying, setTrying] = useState(false)
  const [helped, setHelped] = useState<boolean | null>(null)
  const [from, setFrom] = useState('inset(0 round 0)')
  const toast = useToast()
  useBackLayer(true, onClose)
  useBackLayer(!!topic, () => setTopic(null))
  useBackLayer(!!open, () => setOpen(null))
  const seen = (t: Topic) => (t !== 'Leagues' || leagues) && (t !== 'Faith' || faith) && (t !== 'Android app' || isNative())
  const all = ARTICLES.filter((x) => seen(x.topic))
  const asked = words(query)
  const found = query.trim() ? search(all, query).slice(0, 6) : null
  const report = `mailto:${EMAIL}?subject=Telos%20problem&body=${encodeURIComponent(`\n\nVersion ${APP_VERSION} (${__BUILD_DATE__})\n${device()}`)}`
  const show = (x: Article) => { haptic(true); setHelped(null); setTrying(false); setFrom('inset(0 round 0)'); setOpen(x) }
  const back = open ? () => setOpen(null) : topic ? () => setTopic(null) : onClose
  const icon = (t: Topic) => <span className="help-icon"><Icon name={TOPICS.find(([n]) => n === t)![1]} size={18} /></span>
  const mark = (title: string) => title.split(' ').map((w, i) => <Fragment key={i}>{i > 0 && ' '}{words(w).some((b) => asked.some((q) => near(q, b))) ? <mark>{w}</mark> : w}</Fragment>)
  const rows = (list: Article[]) => <div className="grid gap-2">{list.map((x, i) => (
    <button key={x.id} type="button" className={`help-in ${row}`} style={{ animationDelay: `${i * 40}ms` }} onClick={() => show(x)}>
      {icon(x.topic)}<span className="flex-1">{found && !open ? mark(x.title) : x.title}<small className="block text-muted">{x.topic}</small></span><Icon name="chevronRight" size={18} />
    </button>))}</div>
  const link = (label: string, onClick: () => void) => <button type="button" className={row} onClick={onClick}>{label}<Icon name="chevronRight" size={18} /></button>
  const title = (t: string) => <h2 className="serif mb-2 mt-6 text-[20px]">{t}</h2>
  const art = open ? ART[open.topic][0] : topic ? ART[topic][0] : camp
  return createPortal(
    <div key={open?.id ?? topic ?? 'home'} role="dialog" aria-modal="true" aria-label="Help" className="fixed inset-0 z-40 overflow-y-auto bg-bg pb-10">
      <header className={`help-head ${open || topic ? 'help-grow h-[190px]' : 'h-[215px]'}`} style={{ backgroundImage: `url(${art})`, backgroundPosition: art.includes('streak') ? 'center 32%' : undefined, ['--from' as string]: from }}>
        <button type="button" aria-label="Back" onClick={back} className="absolute left-3 top-[calc(var(--safe-t)+8px)] grid size-12 place-items-center rounded-full bg-black/35 backdrop-blur-md"><Icon name="chevronLeft" /></button>
        <div className="help-in mx-auto w-full max-w-[440px] px-5">
          <h1 className="serif text-[28px] leading-8">{open ? open.title : topic ?? 'Base camp'}</h1>
          <p className="mt-1 text-sm text-white/85">{open ? open.topic : topic ? ART[topic][1] : 'Stop, get your bearings, climb on.'}</p>
        </div>
      </header>
      <div className="mx-auto max-w-[440px] px-5">
        {open ? <>
          {open.demo && (trying ? <Practice /> : <><div className={`help-demo help-demo-${open.demo}`} aria-hidden="true"><div><span /> Practice habit</div><i /></div><button type="button" className="btn btn-secondary mt-3 min-h-12 w-full" onClick={() => setTrying(true)}>Try it yourself</button></>)}
          {FIXABLE.includes(open.id) && <FixIt id={open.id} store={store} />}
          <ol className="mt-4 grid gap-2">{open.steps.map((s, i) => <li key={s} className="help-in flex gap-3 rounded-[14px] bg-surface p-4 leading-6" style={{ animationDelay: `${i * 90}ms` }}><b className="help-icon">{i + 1}</b>{s}</li>)}</ol>
          {open.target && <button type="button" className="btn btn-primary mt-4 min-h-13 w-full" onClick={() => onGo(open.target!)}>Take me there</button>}
          {SHOW[open.id] && <button type="button" className="btn btn-secondary mt-2 min-h-13 w-full" onClick={() => onShow(...SHOW[open.id]!)}>Show me</button>}
          {title('Did this help?')}
          {helped === null ? <div className="grid grid-cols-2 gap-2">{[true, false].map((y) => <button key={String(y)} type="button" className={row} onClick={() => { haptic(true, 'success'); setHelped(y) }}>{y ? 'Yes' : 'Not yet'}</button>)}</div>
            : <p className="help-in text-muted" role="status">{helped ? 'Glad it helped. Onward.' : 'Try a related question, or email us.'}</p>}
          {helped === false && <a href={report} className={`mt-2 ${row}`}>Report a problem</a>}
          {title('Related')}{rows(all.filter((x) => x.topic === open.topic && x !== open).slice(0, 3))}
        </> : topic ? <>{title('Questions')}{rows(all.filter((x) => x.topic === topic))}</> : <>
          <input type="search" aria-label="Search help" placeholder="Ask anything: how do I…" value={query} onChange={(e) => setQuery(e.target.value)} className="relative -mt-7 h-14 w-full rounded-full border border-[var(--line)] bg-surface px-5 shadow-[var(--shadow-float)]" />
          {!found ? <>
            {title('Explore')}
            <div className="grid grid-cols-2 gap-2">{TOPICS.filter(([t]) => seen(t)).map(([t, ic], i) => <button key={t} type="button" className="help-tile help-in" style={{ backgroundImage: `url(${ART[t][0]})`, backgroundPosition: t === 'Reminders' ? 'center 32%' : undefined, animationDelay: `${i * 40}ms` }}
              onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setFrom(`inset(${Math.max(0, r.top)}px ${window.innerWidth - r.right}px ${Math.max(0, 190 - r.bottom)}px ${r.left}px round 14px)`); haptic(true); setTopic(t) }}><Icon name={ic} size={18} />{t}</button>)}</div>
            {title('Often asked')}{rows(all.filter((x) => x.common))}
          </> : found.length ? <>{title('Closest questions')}{rows(found)}</> : <>
            <div className="help-head help-in mt-5 h-[160px] rounded-[14px] p-4" style={{ backgroundImage: `url(${mist})` }}><div><p className="serif text-[22px]">No trail here yet</p><p className="text-sm">Small questions count too. Try other words.</p></div></div>
            {title('You could try')}{rows(all.filter((x) => x.common).slice(0, 3))}
          </>}
          {title('More')}
          <div className="grid gap-2">
            {link('Replay the app tour', onTour)}
            {link('What’s new', () => onGo({ tab: 'you', page: 'whatsnew' }))}
            {link('How Telos works', () => onGo({ tab: 'you', page: 'how' }))}
            <a href={report} className={row}>Report a problem</a>
            {link('Copy email address', () => { void (navigator.clipboard?.writeText(EMAIL) ?? Promise.reject()).then(() => toast({ message: 'Email address copied' }), () => toast({ message: EMAIL })) })}
          </div>
        </>}
      </div>
    </div>, document.body)
}
