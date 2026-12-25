import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import type { FileHandle } from 'fs/promises'
import path from 'path'
import type { UpdateDownloadProgress, UpdateDownloadResult } from '../shared/types'

const CHECKSUM_LINE = /^([a-f0-9]{64})\s+\*?(.+)$/i

/** Read one file's SHA-256 from a SHA256SUMS file. */
export function parseChecksums(content: string, fileName: string): string | null {
  const wanted = path.basename(fileName)
  for (const line of content.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = CHECKSUM_LINE.exec(line.trim())
    if (!match) continue
    if (path.basename(match[2].trim()) === wanted) return match[1].toLowerCase()
  }
  return null
}

export function safeDownloadName(fileName: string): string {
  const name = path.basename(fileName).replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return name && name !== '.' && name !== '..' ? name : 'soundbox-update.AppImage'
}

export async function uniqueDownloadPath(dir: string, fileName: string): Promise<string> {
  const name = safeDownloadName(fileName)
  const extension = path.extname(name)
  const stem = extension ? name.slice(0, -extension.length) : name
  for (let index = 0; index < 10000; index++) {
    const candidate = path.join(dir, index === 0 ? name : `${stem} (${index})${extension}`)
    try {
      await fs.access(candidate)
    } catch {
      return candidate
    }
  }
  throw new Error('no free filename in the downloads folder')
}

function abortableTimeout(
  signal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; release: () => void } {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const forward = (): void => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', forward, { once: true })
  return {
    signal: controller.signal,
    release: () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', forward)
    }
  }
}

export async function fetchUpdateChecksum(
  checksumUrl: string,
  fileName: string,
  signal?: AbortSignal
): Promise<string | null> {
  const timeout = abortableTimeout(signal, 15000)
  try {
    const response = await fetch(checksumUrl, {
      headers: {
        Accept: 'text/plain',
        'Accept-Encoding': 'identity',
        'User-Agent': 'Soundbox'
      },
      signal: timeout.signal
    })
    if (!response.ok) throw new Error(`checksum request failed with ${response.status}`)
    return parseChecksums(await response.text(), fileName)
  } finally {
    timeout.release()
  }
}

export interface UpdateAssetDownloadOptions {
  version: string
  fileName: string
  url: string
  expectedHash: string
  expectedSize?: number
  destinationDir: string
  signal?: AbortSignal
  onProgress?: (progress: UpdateDownloadProgress) => void
}

function failure(version: string, error: string): UpdateDownloadResult {
  return {
    cancelled: false,
    error,
    path: null,
    fileName: null,
    version,
    size: 0,
    verified: false
  }
}

function cancelled(version: string): UpdateDownloadResult {
  return {
    cancelled: true,
    error: null,
    path: null,
    fileName: null,
    version,
    size: 0,
    verified: false
  }
}

/** Stream an AppImage into Downloads, verify its SHA-256, and make it executable. */
export async function downloadUpdateAsset(
  options: UpdateAssetDownloadOptions
): Promise<UpdateDownloadResult> {
  const {
    version,
    fileName,
    url,
    expectedHash,
    expectedSize,
    destinationDir,
    signal,
    onProgress
  } = options
  let tempPath: string | null = null
  let handle: FileHandle | null = null

  try {
    await fs.mkdir(destinationDir, { recursive: true })
    const finalPath = await uniqueDownloadPath(destinationDir, fileName)
    tempPath = path.join(destinationDir, `.${path.basename(finalPath)}.${process.pid}.part`)
    const response = await fetch(url, {
      headers: {
        'Accept-Encoding': 'identity',
        'User-Agent': 'Soundbox'
      },
      redirect: 'follow',
      signal
    })
    if (!response.ok || !response.body) return failure(version, 'download-failed')

    const total = Number(response.headers.get('content-length')) || expectedSize || 0
    onProgress?.({ done: 0, total })
    handle = await fs.open(tempPath, 'w')
    const hash = createHash('sha256')
    let done = 0
    let lastReport = Date.now()
    const reader = response.body.getReader()
    for (;;) {
      if (signal?.aborted) throw new Error('update download cancelled')
      const { done: finished, value } = await reader.read()
      if (finished) break
      if (!value) continue
      const chunk = Buffer.from(value)
      hash.update(chunk)
      await handle.write(chunk)
      done += chunk.length
      const now = Date.now()
      if (now - lastReport >= 150) {
        onProgress?.({ done, total })
        lastReport = now
      }
    }
    await handle.close()
    handle = null
    onProgress?.({ done, total: total || done })

    if (signal?.aborted) return cancelled(version)
    if (hash.digest('hex') !== expectedHash.toLowerCase()) {
      return failure(version, 'checksum-mismatch')
    }

    try {
      await fs.chmod(tempPath, 0o755)
    } catch {
      // The download is still usable if permissions cannot be set.
    }
    await fs.rename(tempPath, finalPath)
    tempPath = null
    return {
      cancelled: false,
      error: null,
      path: finalPath,
      fileName: path.basename(finalPath),
      version,
      size: done,
      verified: true
    }
  } catch {
    if (signal?.aborted) return cancelled(version)
    return failure(version, 'download-failed')
  } finally {
    try {
      await handle?.close()
    } catch {
      // Already closed.
    }
    if (tempPath) {
      try {
        await fs.unlink(tempPath)
      } catch {
        // The temporary file may already be gone.
      }
    }
  }
}
