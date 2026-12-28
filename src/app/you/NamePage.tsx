import { useState } from 'react'
import { useAccount } from '../../lib/account'
import type { Store } from '../../state/store'
import { greetingWord } from '../Screens'

export const NAME_MAX = 40

/** The first word of a name, as the greeting uses it. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? ''

/** Edit the name. Applies as you type, and the avatar and greeting preview follow it live. */
export function NamePage({ store, name }: { store: Store; name: string }) {
  const [value, setValue] = useState(name)
  const first = firstName(value)
  const signedIn = !!useAccount()
  return (
    <div className="mt-6">
      <div className="flex items-center gap-4 rounded-card bg-surface p-5">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-2xl font-medium text-on-ink">{(first[0] ?? 'T').toUpperCase()}</span>
        <p data-testid="name-preview" className="min-w-0 text-[17px] font-medium leading-6">{first ? `${greetingWord(new Date().getHours())}, ${first}` : greetingWord(new Date().getHours())}</p>
      </div>
      <label htmlFor="you-name" className="mb-2 mt-6 block px-1 text-[13px] font-semibold text-muted">Your name</label>
      <input id="you-name" value={value} maxLength={NAME_MAX} autoComplete="given-name" autoCapitalize="words" enterKeyHint="done"
        onChange={(e) => { const v = e.target.value.slice(0, NAME_MAX); setValue(v); void store.updateSettings({ name: v.trim() }) }}
        className="h-14 w-full rounded-control bg-surface px-4 text-[17px] outline-none ring-1 ring-[var(--line)] focus:ring-2 focus:ring-accent" />
      <p className="mt-2 px-1 text-xs leading-5 text-muted">Shown in your greeting and on your avatar. {signedIn ? 'It syncs with your account.' : 'It stays on this phone.'}</p>
    </div>
  )
}
