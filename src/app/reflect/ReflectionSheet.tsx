import night from '../../assets/night.webp'
import { useEffect, useId, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { promptById, promptTitle } from '../../domain/reflectPrompts'
import { REFLECTION_MAX, type DateKey, type Reflection } from '../../domain/types'
import type { Store } from '../../state/store'
import { newId } from '../habits/ui'

export const WARN_FROM = 450
export const reflectCopy = { save: 'Save', saving: 'Saving…', placeholder: 'Write what comes to mind…', chipsLabel: 'Quick starters', error: 'Couldn’t save. Try again.' }

/**
 * Answer one reflection prompt. Chips are starters: tapping one adds its words to the text (if they fit) and marks it;
 * tapping it again only unmarks it. Save needs real words, so a chip alone is never an answer.
 */
export function ReflectionSheet({ open, promptId, date, existing, store, onClose }: { open: boolean; promptId: string; date: DateKey; existing?: Reflection; store: Store; onClose: () => void }) {
  const prompt = promptById(promptId)
  const title = promptTitle(promptId)
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const counterId = useId()
  useEffect(() => {
    if (!open) return
    setText(existing?.text ?? ''); setPicked(existing?.chips ?? []); setError(''); setBusy(false)
  }, [open, existing?.id, promptId]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string, label: string) => {
    if (picked.includes(id)) { setPicked(picked.filter((c) => c !== id)); return }
    const next = text + (text && !/\s$/.test(text) ? ' ' : '') + label
    if (next.length > REFLECTION_MAX) return
    setText(next); setPicked([...picked, id])
  }
  const save = async () => {
    const words = text.trim()
    if (!words || busy) return
    setBusy(true); setError('')
    const now = new Date().toISOString()
    try {
      if (existing) await store.updateReflection({ ...existing, chips: picked, text: words, updatedAt: now })
      else await store.addReflection({ id: newId(), date, promptId, chips: picked, text: words, createdAt: now, updatedAt: now })
      onClose()
    } catch { setError(reflectCopy.error); setBusy(false) }
  }
  const near = text.length >= WARN_FROM
  return (
    <Sheet open={open} onClose={onClose} title={title}
      footer={<div>
        {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
        <button type="button" disabled={!text.trim() || busy} onClick={() => void save()} className="h-14 w-full rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">{busy ? reflectCopy.saving : reflectCopy.save}</button>
      </div>}>
      <div className="pb-4">
        <img src={night} alt="" className="hide-on-kb mb-3 h-28 w-full rounded-card object-cover" />
        {prompt && prompt.chips.length > 0 && (
          <div role="group" aria-label={reflectCopy.chipsLabel} className="mt-2 flex flex-wrap gap-2">
            {prompt.chips.map((c) => {
              const on = picked.includes(c.id)
              return <button key={c.id} type="button" aria-pressed={on} onClick={() => toggle(c.id, c.label)}
                className={`h-12 rounded-full px-4 text-[15px] font-medium ${on ? 'bg-ink text-on-ink' : 'bg-tint'}`}>{c.label}</button>
            })}
          </div>
        )}
        <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label={title} aria-describedby={counterId} maxLength={REFLECTION_MAX} placeholder={reflectCopy.placeholder}
          className="mt-4 min-h-32 w-full resize-none rounded-[16px] bg-surface p-3 text-[16px] leading-6 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--muted)_22%,transparent)] outline-none" />
        <p id={counterId} data-testid="reflect-count" className={`mt-1 text-right text-xs tabular-nums ${near ? 'text-danger' : 'text-muted'}`}>{text.length} / {REFLECTION_MAX}</p>
      </div>
    </Sheet>
  )
}

export default ReflectionSheet
