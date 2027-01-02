import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useToast } from '../../components/Toast'
import { Icon } from '../../icons'
declare const __BUILD_DATE__: string
import { useBackLayer } from '../../lib/backstack'
import { isNative } from '../../lib/native'
import { APP_VERSION } from '../../lib/version'
import { ARTICLES, TOPICS, search, type Article, type Topic } from './articles'

const EMAIL = 'daniel@pixelnestdev.com'
const device = () => (isNative() ? 'Android app' : /android/i.test(navigator.userAgent) ? 'Android browser' : /iphone|ipad/i.test(navigator.userAgent) ? 'iPhone or iPad browser' : 'Computer browser')
const row = 'flex min-h-13 w-full items-center justify-between gap-3 rounded-control bg-surface px-4 py-2 text-left text-[15px] font-medium'

export default function HelpScreen({ leagues, faith, onClose, onGo, onTour }: { leagues: boolean; faith: boolean; onClose: () => void; onGo: (t: NonNullable<Article['target']>) => void; onTour: () => void }) {
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState<Topic | null>(null)
  const [open, setOpen] = useState<Article | null>(null)
  const toast = useToast()
  useBackLayer(true, onClose)
  useBackLayer(!!topic, () => setTopic(null))
  useBackLayer(!!open, () => setOpen(null))
  const seen = (t: Topic) => (t !== 'Leagues' || leagues) && (t !== 'Faith' || faith) && (t !== 'Android app' || isNative())
  const all = ARTICLES.filter((x) => seen(x.topic))
  const listed = query.trim() ? search(all, query) : all.filter((x) => (topic ? x.topic === topic : x.common))
  const report = `mailto:${EMAIL}?subject=Telos%20problem&body=${encodeURIComponent(`\n\nVersion ${APP_VERSION} (${__BUILD_DATE__})\n${device()}`)}`
  const link = (label: string, onClick: () => void) => <button key={label} type="button" className={row} onClick={onClick}>{label}<Icon name="chevronRight" size={18} /></button>
  const back = open ? () => setOpen(null) : topic ? () => setTopic(null) : onClose
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Help" className="fixed inset-0 z-40 overflow-y-auto bg-bg px-5 pb-10 pt-[calc(var(--safe-t)+8px)]">
      <div className="mx-auto max-w-[440px]">
        <button type="button" aria-label="Back" onClick={back} className="-ml-3 grid size-12 place-items-center rounded-full"><Icon name="chevronLeft" /></button>
        <h1 className="serif text-[30px] leading-9">{open ? open.title : topic ?? 'How can we help?'}</h1>
        {open ? <>
          <ol className="my-5 grid list-decimal gap-3 pl-5 leading-6">{open.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          {open.target && <button type="button" className="btn btn-primary min-h-13 w-full" onClick={() => onGo(open.target!)}>Take me there</button>}
        </> : <>
          {!topic && <input type="search" aria-label="Search help" placeholder="Search help" value={query} onChange={(e) => setQuery(e.target.value)} className="mt-4 h-13 w-full rounded-control bg-surface px-4" />}
          {!topic && !query.trim() && <>
            <h2 className="serif mb-2 mt-6 text-[20px]">Topics</h2>
            <div className="grid grid-cols-2 gap-2">{TOPICS.filter(([t]) => seen(t)).map(([t, icon]) => <button key={t} type="button" className="flex min-h-15 items-center gap-2.5 rounded-control bg-surface px-3 text-left text-[15px] font-medium" onClick={() => setTopic(t)}><span className="text-accent-text"><Icon name={icon} size={20} /></span>{t}</button>)}</div>
            <h2 className="serif mb-2 mt-6 text-[20px]">Common questions</h2>
          </>}
          <div className="mt-3 grid gap-2">{listed.map((x) => link(x.title, () => setOpen(x)))}</div>
          {!listed.length && <p className="mt-4 text-muted">Nothing found. Try another word, or report a problem below.</p>}
          {!topic && <div className="mt-6 grid gap-2">
            {link('Replay the app tour', onTour)}
            {link('What’s new', () => onGo({ tab: 'you', page: 'whatsnew' }))}
            {link('How Telos works', () => onGo({ tab: 'you', page: 'how' }))}
            <h2 className="serif mt-4 text-[20px]">Still stuck?</h2>
            <a href={report} className={row}>Report a problem</a>
            {link('Copy email address', () => { void (navigator.clipboard?.writeText(EMAIL) ?? Promise.reject()).then(() => toast({ message: 'Email address copied' }), () => toast({ message: EMAIL })) })}
          </div>}
        </>}
      </div>
    </div>, document.body)
}
