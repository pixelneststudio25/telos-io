import { useEffect, useRef, useState } from 'react'
import { renderCardBlob, shareImage, type CardFormat, type CardKind, type CardOptions } from '../lib/shareCard'
import { isNative } from '../lib/native'
import { saveImage } from '../lib/share'
import { Sheet } from './Sheet'
import { Spinner } from './Spinner'

export interface CardChoices { showName: boolean; showHabit: boolean }

const NOTE = { shared: '', saved: 'Saved to your downloads.', cancelled: '', failed: 'Couldn’t share or save. Try again.' } as const
export const CARD_FAILED = 'Couldn’t make the card here.'

/**
 * See the card before it leaves the phone: pick a size, choose what is on it, then share or save.
 * Names start switched off every time. The picture is drawn before Share is tapped, so the share sheet opens at once.
 */
export function CardPreview({ open, onClose, title, kind, draw, hasName = false, habitLabel, filename, message, alt, art }: {
  open: boolean; onClose: () => void; title: string; kind: CardKind
  draw: (ctx: CanvasRenderingContext2D, o: Required<CardOptions>, choices: CardChoices) => void
  /** Offer the person's own name (only when they have given one). */
  hasName?: boolean
  /** Offer a habit name, with this wording. */
  habitLabel?: string
  filename: string; message: string; alt: string
  /** A picture other than the kind's own. */
  art?: string
}) {
  const [format, setFormat] = useState<CardFormat>('story')
  const [showName, setShowName] = useState(false)
  const [showHabit, setShowHabit] = useState(false)
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState('')
  // Callers pass a new function on every render; only the choices should redraw the card.
  const drawRef = useRef(draw)
  drawRef.current = draw

  useEffect(() => {
    if (!open) { setShowName(false); setShowHabit(false); setFormat('story'); return }
    let alive = true
    let url: string | null = null
    // Drop the old picture first, so a name that was just switched off can never be shared.
    setCard(null); setFailed(false); setNote('')
    void renderCardBlob(kind, (ctx, o) => drawRef.current(ctx, o, { showName, showHabit }), format, art).then((blob) => {
      if (!alive) return
      if (!blob) { setFailed(true); return }
      url = URL.createObjectURL(blob)
      setCard({ blob, url })
    }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false; if (url) URL.revokeObjectURL(url) }
  }, [open, kind, format, showName, showHabit])

  const file = format === 'square' ? filename.replace(/\.png$/, '-square.png') : filename
  const share = async () => { if (card) setNote(NOTE[await shareImage(card.blob, file, message)]) }
  const save = () => {
    if (!card) return
    // In the Android app, saving goes through the share sheet.
    if (isNative()) void shareImage(card.blob, file, '').then((r) => setNote(NOTE[r]))
    else setNote(NOTE[saveImage(card.blob, file)])
  }
  const toggle = (label: string, on: boolean, set: (v: boolean) => void) => (
    <label className="flex min-h-12 items-center justify-between gap-4 text-[16px] font-medium">
      <span>{label}</span>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="size-6" />
    </label>
  )

  return (
    <Sheet raised open={open} onClose={onClose} title={title} footer={
      <div>
        <div className="grid grid-cols-[2fr_1fr] gap-2">
          <button type="button" disabled={!card} onClick={() => void share()} className="h-14 rounded-control bg-ink font-semibold text-on-ink disabled:opacity-40">Share</button>
          <button type="button" disabled={!card} onClick={save} className="h-14 rounded-control bg-tint font-semibold disabled:opacity-40">Save</button>
        </div>
        <p role="status" aria-live="polite" className="min-h-5 pt-1 text-center text-sm text-muted">{note}</p>
      </div>
    }>
      <div className="pb-4" data-testid="card-preview">
        <div role="group" aria-label="Size" className="mb-3 grid grid-cols-2 gap-1 rounded-control bg-tint p-1">
          {(['story', 'square'] as const).map((f) => (
            <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} className={`h-12 rounded-control text-[15px] font-semibold ${format === f ? 'bg-bg shadow-sm' : 'text-muted'}`}>{f === 'story' ? 'Story' : 'Square'}</button>
          ))}
        </div>
        <div className={`mx-auto grid w-full place-items-center ${format === 'story' ? 'aspect-[9/16] max-w-[240px]' : 'aspect-square max-w-[320px]'}`}>
          {card ? <img src={card.url} alt={alt} className="size-full rounded-card" /> : failed ? <p className="text-center text-sm text-muted">{CARD_FAILED}</p> : <Spinner label="Drawing your card…" />}
        </div>
        {(hasName || habitLabel) && <div className="mt-3">
          {hasName && toggle('Show my name', showName, setShowName)}
          {habitLabel && toggle(habitLabel, showHabit, setShowHabit)}
        </div>}
        <p className="mt-2 text-xs leading-5 text-muted">The card is drawn on this phone. Nothing is uploaded unless you share it.</p>
      </div>
    </Sheet>
  )
}
