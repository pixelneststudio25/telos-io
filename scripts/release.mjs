import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** "owner/name" of the GitHub repository that holds the APK releases. Set by GitHub Actions and by Vercel. */
export function apkRepo(env = process.env) {
  const vercel = env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG ? `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}` : ''
  return env.VITE_APK_REPO || env.GITHUB_REPOSITORY || vercel
}

export function installPagePlugin() {
  let outDir = 'dist'
  return {
    name: 'telos-install-page',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const page = join(outDir, 'install.html')
      if (!existsSync(page)) return
      const repo = apkRepo()
      if (!repo) console.warn('install page: no repository known, so the download button is off. Set VITE_APK_REPO=owner/name.')
      writeFileSync(page, readFileSync(page, 'utf8').replaceAll('__APK_URL__', repo ? `https://github.com/${repo}/releases/latest/download/telos.apk` : '#'))
    },
  }
}
