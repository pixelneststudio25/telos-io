export interface StorageStatus {
  supported: boolean
  /** True when the browser promised not to evict our data. Null when it can't say. */
  persisted: boolean | null
  usage: number | null
  quota: number | null
  /** usage / quota, 0 to 1. Null when either is unknown. */
  fraction: number | null
}

type StorageLike = Pick<StorageManager, 'persisted' | 'estimate'> | undefined

export async function getStorageStatus(storage: StorageLike = typeof navigator !== 'undefined' ? navigator.storage : undefined): Promise<StorageStatus> {
  if (!storage) return { supported: false, persisted: null, usage: null, quota: null, fraction: null }
  let persisted: boolean | null = null
  let usage: number | null = null
  let quota: number | null = null
  try { persisted = (await storage.persisted?.()) ?? null } catch { /* unreadable */ }
  try { const e = await storage.estimate?.(); usage = e?.usage ?? null; quota = e?.quota ?? null } catch { /* unreadable */ }
  const fraction = usage !== null && quota !== null && quota > 0 ? Math.min(1, usage / quota) : null
  return { supported: true, persisted, usage, quota, fraction }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${Math.round(n)} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(1)} GB`
}
