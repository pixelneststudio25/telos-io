/** Android has no browser downloads: write the file, then let the phone's share sheet send or save it. */
export async function shareNativeFile(filename: string, blob: Blob, text?: string): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const data = await new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
  const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache })
  // Rejects when the person closes the sheet, so nothing is recorded as saved.
  await Share.share({ files: [uri], text })
}
