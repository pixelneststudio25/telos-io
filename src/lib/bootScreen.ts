/** The loading screen lives in index.html, so it is up before any code runs. It stays while anything holds it. */
type Hold = 'launch' | 'signin'
const holds = new Set<Hold>(['launch'])
let timer: ReturnType<typeof setTimeout> | undefined

function paint(text = '') {
  const el = document.getElementById('boot')
  if (!el) return
  el.classList.toggle('gone', holds.size === 0)
  const label = document.getElementById('boot-text')
  if (label && (text || !holds.has('signin'))) label.textContent = text
}

export function holdBoot(hold: Hold, text = '') {
  holds.add(hold)
  // A slow or lost network must never trap anyone here.
  if (hold === 'signin') { clearTimeout(timer); timer = setTimeout(() => releaseBoot('signin'), 20_000) }
  paint(text)
}

export function releaseBoot(hold: Hold) {
  if (!holds.delete(hold)) return
  if (hold === 'signin') clearTimeout(timer)
  paint()
}

export const RESTORING = 'Bringing your habits back…'
