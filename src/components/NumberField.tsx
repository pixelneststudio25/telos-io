import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from '../icons'

interface Props {
  value: number
  min: number
  max: number
  onChange: (next: number) => void
  /** Accessible name for the input, e.g. "Daily target". */
  label: string
  /** Short unit shown beside the field, e.g. "minutes". */
  unit?: string
  /** Quick-pick values shown under the field. */
  presets?: number[]
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

/**
 * A number field that behaves on phones: the text can be emptied while typing (the draft is a string),
 * the value only commits once it is a valid number, and it snaps back to the last valid value on blur.
 * Plus and minus buttons repeat while held, and presets give one-tap common values.
 */
export function NumberField({ value, min, max, onChange, label, unit, presets }: Props) {
  const [text, setText] = useState(String(value))
  const [focused, setFocused] = useState(false)
  const valueRef = useRef(value)
  valueRef.current = value
  const holdRef = useRef<{ delay?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval> }>({})

  // Follow outside changes (presets, steppers, editing another habit) unless the person is typing.
  useEffect(() => { if (!focused) setText(String(value)) }, [value, focused])
  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const commit = useCallback((n: number) => {
    const next = clamp(n, min, max)
    setText(String(next))
    if (next !== valueRef.current) onChange(next)
  }, [min, max, onChange])

  function onType(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, String(max).length)
    setText(digits)
    if (digits === '') return // empty is allowed while typing; the last valid value stays committed
    const n = Number(digits)
    if (n >= min) onChange(clamp(n, min, max))
  }

  function onBlur() {
    setFocused(false)
    setText(String(valueRef.current))
  }

  function stop() {
    if (holdRef.current.delay) clearTimeout(holdRef.current.delay)
    if (holdRef.current.tick) clearInterval(holdRef.current.tick)
    holdRef.current = {}
  }

  function start(dir: 1 | -1) {
    stop()
    commit(valueRef.current + dir)
    let steps = 0
    holdRef.current.delay = setTimeout(() => {
      holdRef.current.tick = setInterval(() => {
        steps += 1
        const jump = steps > 20 ? 10 : steps > 8 ? 5 : 1
        commit(valueRef.current + dir * jump)
      }, 90)
    }, 420)
  }

  const stepper = (dir: 1 | -1) => {
    const disabled = dir === 1 ? value >= max : value <= min
    return <button type="button" disabled={disabled} aria-label={`${dir === 1 ? 'Increase' : 'Decrease'} ${label}`}
      onPointerDown={(e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); start(dir) }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); commit(valueRef.current + dir) } }}
      className="grid size-12 shrink-0 touch-none select-none place-items-center rounded-control bg-surface text-ink transition-opacity active:opacity-70 disabled:opacity-35">
      <Icon name={dir === 1 ? 'plus' : 'minus'} size={20} />
    </button>
  }

  return <div>
    <div className="flex items-center gap-2">
      {stepper(-1)}
      <input type="text" inputMode="numeric" pattern="[0-9]*" enterKeyHint="done" autoComplete="off" aria-label={label}
        value={text} onChange={(e) => onType(e.target.value)} onFocus={(e) => { setFocused(true); e.currentTarget.select() }} onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); commit(valueRef.current + 1) }
          if (e.key === 'ArrowDown') { e.preventDefault(); commit(valueRef.current - 1) }
        }}
        className="h-14 w-24 rounded-control bg-surface px-3 text-center text-xl font-semibold outline-none" />
      {stepper(1)}
      {unit && <span className="min-w-0 pl-1 text-sm text-muted">{unit}</span>}
    </div>
    {presets && presets.length > 0 && <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`${label} presets`}>
      {presets.map((p) => <button key={p} type="button" aria-pressed={value === p} onClick={() => commit(p)}
        className={`h-10 min-w-11 rounded-full px-4 text-sm font-semibold ${value === p ? 'bg-ink text-on-ink' : 'bg-surface text-muted'}`}>{p}</button>)}
    </div>}
  </div>
}
