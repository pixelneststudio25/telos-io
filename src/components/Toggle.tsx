/** An on/off switch with a 48 px tap target. Same look as the switches in the Add sheet. */
export function Toggle({ checked, label, onChange }: { checked: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange}
      className="inline-flex h-12 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
      <span aria-hidden="true" className={`relative block h-7 w-12 rounded-full transition-colors duration-200 ${checked ? 'bg-accent' : 'bg-[color-mix(in_srgb,var(--ink)_22%,transparent)]'}`}>
        <span className={`absolute left-1 top-1 size-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.22)] transition-transform duration-200 ease-out ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </span>
    </button>
  )
}
