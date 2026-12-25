import { app } from 'electron'
import type { UpdateInfo } from '../shared/types'
import { compareVersions, latestReleaseInfo } from './version'

export const UPDATE_REPO = 'balnaimi/Soundbox'
export const UPDATE_API_URL = `https://api.github.com/repos/${UPDATE_REPO}/releases?per_page=30`

export async function checkForUpdates(): Promise<UpdateInfo> {
  const currentVersion = app.getVersion()
  const empty: UpdateInfo = {
    currentVersion,
    latestVersion: currentVersion,
    hasUpdate: false,
    name: '',
    url: '',
    sourceUrl: '',
    failed: false
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(UPDATE_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Soundbox'
      },
      signal: controller.signal
    })

    if (!res.ok) return { ...empty, failed: true }
    const releases = (await res.json()) as unknown[]
    const latest = latestReleaseInfo(releases)
    if (!latest) return empty

    return {
      currentVersion,
      latestVersion: latest.tag,
      hasUpdate: compareVersions(latest.tag, currentVersion) > 0,
      name: latest.name,
      url: latest.url,
      sourceUrl: latest.sourceUrl,
      assetName: latest.asset?.name,
      assetSize: latest.asset?.size,
      checksumUrl: latest.checksumUrl ?? undefined
    }
  } catch {
    return { ...empty, failed: true }
  } finally {
    clearTimeout(timer)
  }
}
