import type { MyTemplate } from './types'

/** Joins two devices' saved sets one by one: for each set, the later save or delete wins. */
export function mergeTemplates(a: readonly MyTemplate[] = [], b: readonly MyTemplate[] = []): MyTemplate[] {
  const out = new Map<string, MyTemplate>()
  for (const t of [...a, ...b]) {
    const old = out.get(t.id)
    if (!old || (t.at ?? 0) > (old.at ?? 0)) out.set(t.id, t)
  }
  return [...out.values()].sort((x, y) => x.id.localeCompare(y.id))
}
