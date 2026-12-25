export interface ReleaseAsset {
  name: string
  url: string
  size: number
}

export interface LatestRelease {
  tag: string
  name: string
  /** Direct download URL, preferring an AppImage asset. */
  url: string
  /** The GitHub release page. */
  sourceUrl: string
  /** The AppImage asset, when the release has one. */
  asset: ReleaseAsset | null
  /** SHA256SUMS asset, when the release has one. */
  checksumUrl: string | null
}

/**
 * Compare two semantic version strings (optionally prefixed with "v").
 * Returns 1 if a > b, -1 if a < b, and 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const na = (a || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const nb = (b || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const len = Math.max(na.length, nb.length, 3)
  for (let i = 0; i < len; i++) {
    const x = na[i] ?? 0
    const y = nb[i] ?? 0
    if (x !== y) return x > y ? 1 : -1
  }
  return 0
}

/**
 * Pick the highest, non-draft, non-prerelease release from a GitHub releases
 * response. Prefers an AppImage asset when one is attached.
 */
export function latestReleaseInfo(releases: unknown[]): LatestRelease | null {
  const list = Array.isArray(releases) ? releases : []
  let best: LatestRelease | null = null
  let bestTag = ''

  for (const raw of list) {
    const r = raw as {
      draft?: boolean
      prerelease?: boolean
      tag_name?: string
      name?: string
      html_url?: string
      assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>
    }
    if (r.draft || r.prerelease) continue
    const tag = (r.tag_name || '').replace(/^v/i, '')
    if (!tag) continue

    if (!best || compareVersions(tag, bestTag) > 0) {
      bestTag = tag
      const assets = Array.isArray(r.assets) ? r.assets : []
      const appImage = assets.find(
        (asset) =>
          /\.AppImage$/i.test(asset.name || '') && Boolean(asset.browser_download_url)
      )
      const checksums = assets.find(
        (asset) =>
          /^SHA256SUMS(?:\.txt)?$/i.test(asset.name || '') &&
          Boolean(asset.browser_download_url)
      )
      const asset = appImage?.browser_download_url
        ? {
            name: appImage.name || 'soundbox.AppImage',
            url: appImage.browser_download_url,
            size: typeof appImage.size === 'number' ? appImage.size : 0
          }
        : null
      best = {
        tag,
        name: r.name || r.tag_name || tag,
        url: asset?.url || r.html_url || '',
        sourceUrl: r.html_url || '',
        asset,
        checksumUrl: checksums?.browser_download_url || null
      }
    }
  }

  return best
}
