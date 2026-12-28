import { downloadBlob } from './download'
import { isNative } from './native'
import { shareNativeFile } from './nativeFile'

export type ShareResult = 'shared' | 'saved' | 'cancelled' | 'failed'

/**
 * The one way a picture leaves the app, so the Android build (Pass 18) has a single place to swap in native sharing.
 * Opens the phone's share sheet; where that is unavailable, saves the image instead.
 */
export async function shareImage(blob: Blob, filename: string, message: string): Promise<ShareResult> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (isNative()) {
    try { await shareNativeFile(filename, blob, message); return 'shared' } catch (e) {
      return /cancel/i.test(String((e as Error)?.message)) ? 'cancelled' : 'failed'
    }
  }
  try {
    const file = new File([blob], filename, { type: 'image/png' })
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], text: message })
      return 'shared'
    }
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') return 'cancelled'
  }
  return saveImage(blob, filename)
}

export function saveImage(blob: Blob, filename: string): 'saved' | 'failed' {
  try { downloadBlob(filename, blob); return 'saved' } catch { return 'failed' }
}
