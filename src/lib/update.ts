declare const __APK_REPO__: string
declare const __BUILD_NUMBER__: number

export interface Release { build: number; url: string }

/** A release tagged v<number> with a higher number than this build, or null. */
export function newerRelease(json: unknown, current: number): Release | null {
  const r = json as { tag_name?: string; assets?: { name?: string; browser_download_url?: string }[] } | null
  const build = Number(/^v(\d+)$/.exec(r?.tag_name ?? '')?.[1] ?? 0)
  const url = r?.assets?.find((a) => a.name === 'telos.apk')?.browser_download_url
  return current > 0 && build > current && url ? { build, url } : null
}

/** Silent when offline or unreachable: the next opening tries again. */
export async function checkForUpdate(): Promise<Release | null> {
  if (!__APK_REPO__) return null
  try {
    const res = await fetch(`https://api.github.com/repos/${__APK_REPO__}/releases/latest`)
    return res.ok ? newerRelease(await res.json(), __BUILD_NUMBER__) : null
  } catch { return null }
}
