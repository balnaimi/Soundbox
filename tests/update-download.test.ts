import { createHash } from 'crypto'
import { createServer, type Server } from 'http'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  downloadUpdateAsset,
  fetchUpdateChecksum,
  parseChecksums,
  uniqueDownloadPath
} from '../src/main/update-download'

const payload = Buffer.alloc(256 * 1024, 7)
const sha256 = createHash('sha256').update(payload).digest('hex')

let server: Server
let baseUrl = ''
let root: string

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === '/update.AppImage') {
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': String(payload.length)
      })
      response.end(payload)
      return
    }
    if (request.url === '/SHA256SUMS') {
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.end(`${sha256}  update.AppImage\n${'0'.repeat(64)}  other.AppImage\n`)
      return
    }
    if (request.url === '/slow.AppImage') {
      response.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': String(payload.length)
      })
      let offset = 0
      const timer = setInterval(() => {
        if (request.destroyed) {
          clearInterval(timer)
          return
        }
        if (offset >= payload.length) {
          clearInterval(timer)
          response.end()
          return
        }
        response.write(payload.subarray(offset, offset + 1024))
        offset += 1024
      }, 5)
      request.on('close', () => clearInterval(timer))
      return
    }
    response.writeHead(404)
    response.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address && typeof address === 'object') baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  server.closeAllConnections?.()
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  })
})

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'soundbox-update-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('update checksum and file names', () => {
  it('reads the checksum for the exact asset', () => {
    const content = `${sha256}  update.AppImage\r\n${'1'.repeat(64)} *other.AppImage\r\n`
    expect(parseChecksums(content, 'update.AppImage')).toBe(sha256)
    expect(parseChecksums(content, 'missing.AppImage')).toBeNull()
    expect(parseChecksums('not a checksum file', 'update.AppImage')).toBeNull()
  })

  it('avoids overwriting an existing download', async () => {
    mkdirSync(root, { recursive: true })
    writeFileSync(join(root, 'soundbox.AppImage'), 'existing')
    writeFileSync(join(root, 'soundbox (1).AppImage'), 'existing too')
    expect(await uniqueDownloadPath(root, 'soundbox.AppImage')).toBe(
      join(root, 'soundbox (2).AppImage')
    )
  })

  it('fetches a checksum file over HTTP', async () => {
    expect(await fetchUpdateChecksum(`${baseUrl}/SHA256SUMS`, 'update.AppImage')).toBe(sha256)
  })
})

describe('update download', () => {
  it('downloads, verifies, reports progress and makes the file executable', async () => {
    const progress: Array<{ done: number; total: number }> = []
    const result = await downloadUpdateAsset({
      version: '1.4.0',
      fileName: 'update.AppImage',
      url: `${baseUrl}/update.AppImage`,
      expectedHash: sha256,
      expectedSize: payload.length,
      destinationDir: root,
      onProgress: (item) => progress.push(item)
    })

    expect(result).toMatchObject({
      cancelled: false,
      error: null,
      fileName: 'update.AppImage',
      version: '1.4.0',
      size: payload.length,
      verified: true
    })
    expect(readFileSync(result.path as string)).toEqual(payload)
    expect(statSync(result.path as string).mode & 0o111).not.toBe(0)
    expect(progress.at(-1)).toEqual({ done: payload.length, total: payload.length })
  })

  it('removes an unverified file and keeps the downloads folder clean', async () => {
    const result = await downloadUpdateAsset({
      version: '1.4.0',
      fileName: 'update.AppImage',
      url: `${baseUrl}/update.AppImage`,
      expectedHash: '0'.repeat(64),
      expectedSize: payload.length,
      destinationDir: root
    })

    expect(result).toMatchObject({
      cancelled: false,
      error: 'checksum-mismatch',
      path: null,
      fileName: null,
      verified: false
    })
    expect(readdirSync(root)).toEqual([])
  })

  it('stops cleanly when the user cancels', async () => {
    const controller = new AbortController()
    const result = await downloadUpdateAsset({
      version: '1.4.0',
      fileName: 'update.AppImage',
      url: `${baseUrl}/slow.AppImage`,
      expectedHash: sha256,
      expectedSize: payload.length,
      destinationDir: root,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.done > 0) controller.abort()
      }
    })

    expect(result.cancelled).toBe(true)
    expect(result.path).toBeNull()
    expect(readdirSync(root)).toEqual([])
  })
})
