import { isNative } from './native'
import { shareNativeFile } from './nativeFile'

/** Hand a text file to the browser as a download. Throws if the browser refuses, so callers can say so. */
export function downloadText(filename: string, text: string, mime: string): void | Promise<void> {
  if (isNative()) return shareNativeFile(filename, new Blob([text], { type: mime }))
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }))
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

/** Hand any file (an image, say) to the browser as a download. Throws if the browser refuses. */
export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}
