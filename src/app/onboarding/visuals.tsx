import mountain from '../../assets/mountain.webp'

const url = `url(${mountain})`
const fade = 'linear-gradient(#000 65%, transparent)'
/** Image height over width. */
const RATIO = 1672 / 941
/** Each step's view: zoom (image width over header width), the point of the image looked at, and where down the header it sits. */
const CROPS = {
  areas: { zoom: 1.5, x: 0.5, y: 0.43, at: 0.55 },
  starters: { zoom: 2.1, x: 0.44, y: 0.43, at: 0.55 },
  name: { zoom: 1.5, x: 0.36, y: 0.55, at: 0.7 },
  intention: { zoom: 1.35, x: 0.58, y: 0.45, at: 0.6 },
  ready: { zoom: 1.15, x: 0.47, y: 0.4, at: 0.55 }, // the summit
} as const

const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v))

/** One mountain that stays put; the view travels across it, and it grows to the height the step leaves free. */
export function Stage({ step, width, height }: { step: keyof typeof CROPS; width: number; height: number }) {
  const c = CROPS[step]
  const w = width * c.zoom
  const h = w * RATIO
  const x = clamp(width / 2 - c.x * w, width - w)
  const y = clamp(height * c.at - c.y * h, height - h)
  // A short header would cut the mountain to a strip, so it steps aside.
  const tooShort = height < 200
  return <div aria-hidden="true" data-testid="stage" data-hidden={tooShort || undefined} className={`${tooShort ? 'invisible' : ''} pointer-events-none absolute inset-x-0 top-0 bg-no-repeat transition-[background-size,background-position,height] duration-500 ease-out motion-reduce:transition-none dark:opacity-60`} style={{ height, backgroundImage: url, backgroundSize: `${w}px ${h}px`, backgroundPosition: `${x}px ${y}px`, maskImage: fade, WebkitMaskImage: fade }} />
}

export function WelcomeSky() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-x-5 inset-y-0 bg-cover bg-center" style={{ backgroundImage: url }}>
      <div className="absolute inset-0 opacity-30 mix-blend-color" style={{ background: '#2b7f93' }} />
    </div>
  )
}

export { GoogleButton } from '../../components/GoogleButton'
