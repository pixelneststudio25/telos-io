import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { WheelColumn } from './Wheel'
import { DAY_NAMES, joinClock, snapMinute, splitClock } from '../lib/reminders'

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)
const MERIDIEMS = ['AM', 'PM'] as const
const DAYS = [0, 1, 2, 3, 4, 5, 6]

/** A time (and optionally a weekday) chosen on scroll wheels. Calls onSave with "HH:MM" and the day. */
export function TimeSheet({ open, onClose, title, value, day, withDay = false, onSave, onClear }: {
  open: boolean; onClose: () => void; title: string; value: string; day?: number; withDay?: boolean
  onSave: (time: string, day: number) => void
  /** Shown as "Remove reminder" when there is one to remove. */
  onClear?: () => void
}) {
  const [hour, setHour] = useState(8)
  const [minute, setMinute] = useState(0)
  const [meridiem, setMeridiem] = useState<'AM' | 'PM'>('AM')
  const [d, setD] = useState(0)
  useEffect(() => {
    if (!open) return
    const c = splitClock(value)
    setHour(c.hour); setMinute(snapMinute(c.minute)); setMeridiem(c.meridiem); setD(day ?? 0)
  }, [open, value, day])
  return (
    <Sheet open={open} onClose={onClose} title={title} size="auto"
      footer={<div className="grid gap-1">
        <button type="button" onClick={() => { onSave(joinClock(hour, minute, meridiem), d); onClose() }} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink">Done</button>
        {onClear && <button type="button" onClick={() => { onClear(); onClose() }} className="h-12 w-full font-semibold text-muted">Remove reminder</button>}
      </div>}>
      <div className="flex gap-2 pb-3 pt-2">
        {withDay && <WheelColumn label="Day" values={DAYS} value={d} onChange={setD} format={(v) => DAY_NAMES[v].slice(0, 3)} />}
        <WheelColumn label="Hour" values={HOURS} value={hour} onChange={setHour} />
        <WheelColumn label="Minute" values={MINUTES} value={minute} onChange={setMinute} format={(v) => String(v).padStart(2, '0')} />
        <WheelColumn label="Period" values={[...MERIDIEMS]} value={meridiem} onChange={setMeridiem} />
      </div>
    </Sheet>
  )
}
