import { formatBytes, getStorageStatus } from '../src/lib/storageStatus'

describe('storage status', () => {
  it('reports persistence and usage', async () => {
    const s = await getStorageStatus({ persisted: async () => true, estimate: async () => ({ usage: 2048, quota: 8192 }) })
    expect(s).toEqual({ supported: true, persisted: true, usage: 2048, quota: 8192, fraction: 0.25 })
  })
  it('says unsupported without the Storage API', async () => {
    expect(await getStorageStatus(undefined)).toEqual({ supported: false, persisted: null, usage: null, quota: null, fraction: null })
  })
  it('survives a browser that throws or leaves values out', async () => {
    const s = await getStorageStatus({ persisted: async () => { throw new Error('no') }, estimate: async () => ({}) })
    expect(s).toEqual({ supported: true, persisted: null, usage: null, quota: null, fraction: null })
  })
  it('never reports more than full', async () => {
    expect((await getStorageStatus({ persisted: async () => false, estimate: async () => ({ usage: 10, quota: 5 }) })).fraction).toBe(1)
  })
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})
