import type { CSSProperties } from 'react'

/** Soft sweep over a tone just above the surface, 1.2 s loop. Static tint under reduced motion (see app.css). */
export function Skel({ w, h, r = 12, className = '', style }: { w?: number | string; h: number | string; r?: number; className?: string; style?: CSSProperties }) {
  return <div className={`skeleton ${className}`} style={{ width: w, height: h, borderRadius: r, ...style }} />
}

function Wrap({ label = 'Loading', children }: { label?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  )
}

const Row = () => (
  <div className="mb-2 flex h-16 items-center gap-3 rounded-card bg-surface px-3.5">
    <Skel w={40} h={40} r={14} />
    <div className="flex flex-1 flex-col gap-2"><Skel w="55%" h={14} /><Skel w="30%" h={12} /></div>
    <Skel w={28} h={28} r={14} />
  </div>
)

/** Same heights, widths and spacing as the loaded Today, so nothing shifts when content arrives. */
export function TodaySkeleton() {
  return (
    <Wrap>
      <Skel w={150} h={40} className="mt-5" />
      <Skel w={170} h={16} className="mt-2" />
      <Skel w={80} h={3} r={2} className="mt-3" />
      <Skel w="84%" h={168} r={24} className="mt-5" />
      <Skel w={64} h={28} className="mb-3 mt-6" />
      <Row /><Row /><Row />
    </Wrap>
  )
}

export function HabitsSkeleton() {
  return (
    <Wrap>
      <Skel w={120} h={40} className="mt-5" />
      <Skel w={150} h={16} className="mt-2" />
      <Skel w={80} h={3} r={2} className="mt-3" />
      <div className="mt-6">{[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="mb-2 flex h-16 items-center gap-3 rounded-card bg-surface px-3.5">
          <div className="flex flex-1 flex-col gap-2"><Skel w="50%" h={14} /><Skel w="35%" h={12} /></div>
          <Skel w={48} h={14} />
        </div>
      ))}</div>
    </Wrap>
  )
}

export function ProgressSkeleton() {
  return (
    <Wrap>
      <Skel w={130} h={40} className="mt-5" />
      <Skel w={150} h={16} className="mt-2" />
      <Skel w={80} h={3} r={2} className="mt-3" />
      <Skel h={152} r={24} className="mt-5" />
      <div className="mt-3 grid grid-cols-3 gap-2">{[0, 1, 2].map((i) => <Skel key={i} h={84} r={20} />)}</div>
      <div className="mt-6 grid gap-1" style={{ gridTemplateColumns: 'repeat(12, 16px)' }}>
        {Array.from({ length: 84 }, (_, i) => <Skel key={i} w={16} h={16} r={4} />)}
      </div>
    </Wrap>
  )
}
