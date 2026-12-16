import { describe, expect, it } from 'vitest'
import { compareVersions, latestReleaseInfo } from '../src/main/version'

describe('compareVersions', () => {
  it('orders semantic versions', () => {
    expect(compareVersions('1.2.0', '1.1.9')).toBe(1)
    expect(compareVersions('1.2.0', '1.2.1')).toBe(-1)
    expect(compareVersions('1.2.0', '1.2.0')).toBe(0)
    expect(compareVersions('v1.2.0', '1.2.0')).toBe(0)
    expect(compareVersions('1.10.0', '1.9.0')).toBe(1)
  })
})

describe('latestReleaseInfo', () => {
  it('picks the highest stable release and prefers its AppImage asset', () => {
    const releases = [
      {
        tag_name: 'v1.0.0',
        draft: false,
        prerelease: false,
        html_url: 'https://github.com/balnaimi/Soundbox/releases/tag/v1.0.0',
        assets: [
          {
            name: 'soundbox-1.0.0-x64.AppImage',
            browser_download_url: 'https://example.test/soundbox-1.0.0.AppImage'
          }
        ]
      },
      {
        tag_name: 'v1.2.0',
        draft: false,
        prerelease: false,
        html_url: 'https://github.com/balnaimi/Soundbox/releases/tag/v1.2.0',
        assets: [
          {
            name: 'notes.txt',
            browser_download_url: 'https://example.test/notes.txt'
          },
          {
            name: 'soundbox-1.2.0-x64.AppImage',
            browser_download_url: 'https://example.test/soundbox-1.2.0.AppImage'
          }
        ]
      },
      {
        tag_name: 'v2.0.0-beta.1',
        draft: false,
        prerelease: true,
        html_url: 'https://github.com/balnaimi/Soundbox/releases/tag/v2.0.0-beta.1',
        assets: []
      },
      {
        tag_name: 'v9.0.0',
        draft: true,
        prerelease: false,
        html_url: 'https://github.com/balnaimi/Soundbox/releases/tag/v9.0.0',
        assets: []
      }
    ]
    const info = latestReleaseInfo(releases)
    expect(info?.tag).toBe('1.2.0')
    expect(info?.url).toBe('https://example.test/soundbox-1.2.0.AppImage')
    expect(info?.sourceUrl).toContain('/releases/tag/v1.2.0')
  })

  it('returns null when there is no usable release', () => {
    expect(latestReleaseInfo([])).toBeNull()
  })
})
