import { useState } from 'react'
import welcome from '../../assets/onboarding/welcome.webp'
import dawn from '../../assets/onboarding/dawn.webp'
import trailhead from '../../assets/onboarding/trailhead.webp'
import camp from '../../assets/onboarding/camp.webp'
import summit from '../../assets/onboarding/summit.webp'

const ART = { areas: trailhead, starters: camp, name: dawn, intention: dawn, ready: summit } as const
const fade = 'linear-gradient(#000 60%, transparent)'

export function Stage({ step, height }: { step: keyof typeof ART; width: number; height: number }) {
  // A short header would cut the mountain to a strip, so it steps aside.
  const tooShort = height < 200
  return <div aria-hidden="true" data-testid="stage" data-hidden={tooShort || undefined} className={`${tooShort ? 'invisible' : ''} pointer-events-none absolute inset-x-0 top-0 bg-cover transition-[height] duration-500 ease-out motion-reduce:transition-none dark:opacity-80`} style={{ height, backgroundImage: `url(${ART[step]})`, backgroundPosition: 'center 30%', maskImage: fade, WebkitMaskImage: fade }} />
}

const SAMPLES = ['Drink water', 'Read a page', 'Take a walk']
const SPOTS = [[47, 55], [46, 46], [54, 36], [50, 25]] // climber positions along the trail, in % of the picture

/** The welcome scene: each sample tick brings the sun up and moves the climber. Nothing is saved. */
export function useClimb() {
  const [done, setDone] = useState<string[]>([])
  const n = done.length
  const [left, top] = SPOTS[n]
  const sky = (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-x-5 top-0 aspect-[4/5] max-h-[70%] overflow-hidden">
      <div className="welcome-drift absolute inset-0 bg-cover bg-top" style={{ backgroundImage: `url(${welcome})` }} />
      <div className="welcome-drift absolute inset-0 bg-cover bg-top transition-opacity duration-700 motion-reduce:transition-none" style={{ backgroundImage: `url(${dawn})`, opacity: n / SAMPLES.length }} />
      <span className="absolute size-3 -translate-x-1/2 rounded-full bg-[#ffd66b] shadow-[0_0_16px_8px_#ffd66b88] transition-all duration-700 motion-reduce:transition-none" style={{ left: `${left}%`, top: `${top}%` }} />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0b1120] to-transparent" />
    </div>
  )
  const ticks = (
    <div role="group" aria-label="Try it" className="grid gap-1.5">
      {SAMPLES.map((name) => {
        const on = done.includes(name)
        return <button key={name} type="button" role="checkbox" aria-checked={on} onClick={() => setDone((d) => (on ? d.filter((x) => x !== name) : [...d, name]))} className="flex h-12 items-center gap-3 rounded-[16px] bg-[#151d31]/90 px-4 text-left font-semibold text-white">
          <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border-2 text-sm ${on ? 'border-[#e9c46a] bg-[#e9c46a] text-[#14192a]' : 'border-[#56627c]'}`}>{on ? '✓' : ''}</span>{name}
        </button>
      })}
    </div>
  )
  return { sky, ticks, all: n === SAMPLES.length }
}

export { GoogleButton } from '../../components/GoogleButton'
