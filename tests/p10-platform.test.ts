import { describe, expect, it } from 'vitest'
import manifestRaw from '../public/manifest.webmanifest?raw'
import indexRaw from '../index.html?raw'
import vercelRaw from '../vercel.json?raw'

describe('Pass 10 platform files', () => {
  const m = JSON.parse(manifestRaw)
  it('manifest is installable', () => {
    expect(m.display).toBe('standalone')
    expect(m.start_url).toBe('/')
    const sizes = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`)
    expect(sizes).toContain('192x192:any')
    expect(sizes).toContain('512x512:any')
    expect(sizes).toContain('512x512:maskable')
  })
  it('manifest shortcuts point at the add and complete-next routes', () => {
    expect(m.shortcuts.map((x: { url: string }) => x.url)).toEqual(['/?add=1', '/?next=1'])
  })
  it('index.html links the manifest and has share tags', () => {
    const h = indexRaw
    expect(h).toContain('rel="manifest"')
    expect(h).toContain('name="description"')
    expect(h).toContain('property="og:title"')
    expect(h).toContain('content="https://telos.pixelnestdev.com/og-image.jpg?v=2"')
    expect(h).toContain('content="summary_large_image"')
    expect(h).toContain('property="og:image:width" content="1900"')
  })
  it('vercel.json parses and never caches the service worker', () => {
    const v = JSON.parse(vercelRaw)
    const sw = v.headers.find((h: { source: string }) => h.source === '/sw.js')
    expect(sw.headers.some((x: { key: string; value: string }) => x.key === 'Cache-Control' && x.value === 'no-cache')).toBe(true)
  })
})
