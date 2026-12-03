import { useState } from 'react'
import { motion } from 'motion/react'
import { Icon, iconNames } from './icons'
import { riseItem, stackParent, useReducedMotion } from './motion/tokens'

const swatches = ['bg', 'surface', 'tint', 'ink', 'muted', 'accent', 'gold', 'danger'] as const
type Theme = 'device' | 'light' | 'dark'

/** Pass 1 foundations preview: tokens, type, icons and the stack-in motion on one screen. */
export function App() {
  const [theme, setTheme] = useState<Theme>('device')
  const [run, setRun] = useState(0)
  const reduced = useReducedMotion()
  const apply = (t: Theme) => {
    setTheme(t)
    if (t === 'device') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = t
  }
  return (
    <main className="mx-auto max-w-[480px] px-5 pb-[calc(var(--bottom-space)+24px)] pt-6">
      <h1 className="serif text-[34px] leading-[38px]">Foundations</h1>
      <p className="text-muted text-sm">Tokens, type, icons and motion. Pass 1.</p>

      <div className="mt-6 flex gap-2" role="group" aria-label="Theme">
        {(['device', 'light', 'dark'] as Theme[]).map((t) => (
          <button key={t} onClick={() => apply(t)} aria-pressed={theme === t}
            className={`min-h-12 flex-1 rounded-control font-medium ${theme === t ? 'bg-ink text-on-ink' : 'bg-tint'}`}>
            {t === 'device' ? 'Match device' : t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      <h2 className="serif mt-8 text-[22px] leading-7">Color</h2>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {swatches.map((s) => (
          <div key={s} className="text-center text-xs text-muted">
            <div className="h-12 rounded-control border border-[var(--line)]" style={{ background: `var(--${s})` }} />
            {s}
          </div>
        ))}
      </div>

      <h2 className="serif mt-8 text-[22px] leading-7">Type</h2>
      <p className="serif mt-3 text-[44px] leading-[48px]">3 of 5</p>
      <p className="text-muted text-sm">Newsreader for hero numbers. Figtree for everything else.</p>

      <h2 className="serif mt-8 text-[22px] leading-7">Icons</h2>
      <div className="mt-3 grid grid-cols-5 gap-3 text-ink">
        {iconNames.map((n) => <div key={n} className="grid h-12 place-items-center rounded-control bg-tint" title={n}><Icon name={n} /></div>)}
      </div>

      <div className="mt-8 flex items-baseline justify-between">
        <h2 className="serif text-[22px] leading-7">Stack-in</h2>
        <button onClick={() => setRun((r) => r + 1)} className="min-h-11 px-2 font-medium text-accent">Replay</button>
      </div>
      <motion.div key={run} variants={stackParent(reduced)} initial="hidden" animate="show" className="mt-3 grid gap-2">
        {['Morning prayer', 'Drink water', 'Meditate', 'Morning routine'].map((n) => (
          <motion.div key={n} variants={riseItem(reduced)} className="rounded-card bg-surface p-4 shadow-[var(--shadow-float)]">{n}</motion.div>
        ))}
      </motion.div>
    </main>
  )
}
