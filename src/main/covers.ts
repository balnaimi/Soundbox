import { protocol } from 'electron'
import { promises as fs } from 'fs'
import path from 'path'
import { isCoverCacheKey } from './library'
import { getCoverCacheDir } from './paths'

const SCHEME = 'soundbox-asset'

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  avif: 'image/avif'
}

/**
 * Must run before the app is ready so the renderer can treat cover URLs as a
 * normal, secure asset origin in both development and packaged builds.
 */
export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
      }
    }
  ])
}

function notFound(): Response {
  return new Response('Not found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8' }
  })
}

/**
 * `soundbox-asset://cover/<key>` serves only content-addressed cover files from
 * the app's cache folder. The key pattern rejects paths and arbitrary files.
 */
export function registerAssetProtocol(): void {
  if (protocol.isProtocolHandled(SCHEME)) return
  protocol.handle(SCHEME, async (request) => {
    try {
      const url = new URL(request.url)
      const key = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
      if (url.hostname !== 'cover' || !isCoverCacheKey(key)) return notFound()
      const data = await fs.readFile(path.join(getCoverCacheDir(), key))
      const extension = path.extname(key).slice(1).toLowerCase()
      return new Response(data, {
        headers: {
          'content-type': MIME_BY_EXTENSION[extension] ?? 'application/octet-stream',
          'cache-control': 'public, max-age=31536000, immutable'
        }
      })
    } catch {
      return notFound()
    }
  })
}
