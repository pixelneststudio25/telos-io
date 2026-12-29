import { describe, expect, it } from 'vitest'
import { apkRepo } from '../scripts/release.mjs'
import { newerRelease } from '../src/lib/update'

const release = { tag_name: 'v12', assets: [{ name: 'telos.apk', browser_download_url: 'https://example.com/telos.apk' }] }

describe('app updates', () => {
  it('offers only a newer build', () => {
    expect(newerRelease(release, 11)?.build).toBe(12)
    expect(newerRelease(release, 12)).toBeNull()
    expect(newerRelease(release, 0)).toBeNull()
    expect(newerRelease({ message: 'Not Found' }, 3)).toBeNull()
  })
  it('finds the repository on GitHub and on Vercel', () => {
    expect(apkRepo({ GITHUB_REPOSITORY: 'a/b' })).toBe('a/b')
    expect(apkRepo({ VERCEL_GIT_REPO_OWNER: 'a', VERCEL_GIT_REPO_SLUG: 'b' })).toBe('a/b')
  })
})
