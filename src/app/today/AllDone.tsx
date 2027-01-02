import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import summit from '../../assets/onboarding/summit.webp'

/** A short moment when the last of today's tasks is ticked. Tap, or wait. */
export function AllDone({ onClose }: { onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 2600); return () => clearTimeout(t) }, [onClose])
  return createPortal(
    <button type="button" onClick={onClose} className="task-open pointer-events-auto fixed inset-0 z-[70] text-white">
      <img src={summit} alt="" className="absolute inset-0 size-full object-cover" />
      <span role="status" className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/85 via-transparent to-transparent p-8 pb-24">
        <span className="serif text-[32px] leading-10">All done for today</span>
        <span>Every task is behind you.</span>
      </span>
    </button>, document.body)
}
