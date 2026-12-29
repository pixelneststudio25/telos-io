// After the build, stamps dist/sw.js with the list of files to keep for offline use and a version taken from their names.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const ROOT_FILES = ['favicon.svg', 'logo-mark.svg', 'manifest.webmanifest', 'boot.webp']
const ICONS = ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png']
// Fonts for other alphabets are kept the first time they are used, not up front.
const LAZY_FONT = /(latin-ext|vietnamese|cyrillic|greek)/

export function listPrecache(dist) {
  const files = ['/']
  for (const f of readdirSync(join(dist, 'assets')).sort()) {
    if (f.endsWith('.map') || LAZY_FONT.test(f)) continue
    files.push('/assets/' + f)
  }
  for (const f of ICONS) if (existsSync(join(dist, 'icons', f))) files.push('/icons/' + f)
  for (const f of ROOT_FILES) if (existsSync(join(dist, f))) files.push('/' + f)
  return files
}

export function stampServiceWorker(dist) {
  const files = listPrecache(dist)
  const version = createHash('sha1').update(readFileSync(join(dist, 'index.html'))).update(files.join('|')).digest('hex').slice(0, 10)
  const path = join(dist, 'sw.js')
  const src = readFileSync(path, 'utf8')
  if (!/^const BUILD = .*$/m.test(src)) throw new Error('sw.js has no BUILD line to stamp')
  writeFileSync(path, src.replace(/^const BUILD = .*$/m, 'const BUILD = ' + JSON.stringify({ version, files })))
  return { version, files }
}

export function precachePlugin() {
  let outDir = 'dist'
  return {
    name: 'telos-precache',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() { const r = stampServiceWorker(outDir); console.log(`precache: ${r.files.length} files, version ${r.version}`) },
  }
}
