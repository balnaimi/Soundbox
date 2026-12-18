import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  copyTrackToCollection,
  copyTrackToDestination,
  isTrackRelativePathSafe,
  resolveExportForDeletion,
  resolveExportTarget,
  scanDirectory,
  verifyExportedCopy
} from '../src/main/library'
import type { Track } from '../src/shared/types'

let root: string
let baseDir: string

function makeTrack(relativePath: string, content = 'audio-bytes'): Track {
  const absolute = join(baseDir, relativePath)
  mkdirSync(dirname(absolute), { recursive: true })
  writeFileSync(absolute, content)
  const parts = relativePath.split('/')
  const fileName = parts[parts.length - 1]
  return {
    id: absolute,
    path: absolute,
    name: fileName.replace(/\.[^.]+$/, ''),
    fileName,
    relativePath,
    folderName: parts.length > 1 ? parts.slice(0, -1).join('/') : 'root',
    baseDir,
    ext: '.mp3',
    size: content.length,
    duration: 1,
    mtime: 1
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'soundbox-library-'))
  baseDir = join(root, 'music')
  mkdirSync(baseDir, { recursive: true })
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('scanDirectory', () => {
  it('collects supported audio recursively and skips excluded destinations', async () => {
    makeTrack('Album/song.mp3')
    makeTrack('Other/voice.wav')
    writeFileSync(join(baseDir, 'Album', 'cover.jpg'), 'image')
    makeTrack('Excluded/skipped.mp3')

    const tracks = await scanDirectory(baseDir, {
      exclude: [join(baseDir, 'Excluded')]
    })

    expect(tracks.map((entry) => entry.relativePath)).toEqual([
      'Album/song.mp3',
      'Other/voice.wav'
    ])
    expect(tracks[0].folderName).toBe('Album')
    expect(tracks[0].baseDir).toBe(baseDir)
  })

  it('returns an empty list for a missing folder', async () => {
    expect(await scanDirectory(join(root, 'missing'))).toEqual([])
  })
})

describe('relative path safety', () => {
  it('accepts plain relative paths and rejects escapes', () => {
    expect(isTrackRelativePathSafe('Artist/Album/song.mp3')).toBe(true)
    expect(isTrackRelativePathSafe('song.mp3')).toBe(true)
    expect(isTrackRelativePathSafe('../song.mp3')).toBe(false)
    expect(isTrackRelativePathSafe('Artist/../../song.mp3')).toBe(false)
    expect(isTrackRelativePathSafe('/music/song.mp3')).toBe(false)
    expect(isTrackRelativePathSafe('C:\\music\\song.mp3')).toBe(false)
    expect(isTrackRelativePathSafe('')).toBe(false)
  })
})

describe('export targets', () => {
  it('recreates the folder layout inside the destination', () => {
    const track = makeTrack('Artist/Album/song.mp3')
    const dest = join(root, 'dest')
    expect(resolveExportTarget(track, dest)).toBe(join(dest, 'Artist/Album/song.mp3'))
  })

  it('refuses to target the source file itself', () => {
    const track = makeTrack('song.mp3')
    expect(resolveExportTarget(track, baseDir)).toBeNull()
  })

  it('refuses unsafe relative paths', () => {
    const track = makeTrack('song.mp3')
    track.relativePath = '../escaped.mp3'
    expect(resolveExportTarget(track, join(root, 'dest'))).toBeNull()
  })

  it('does not overwrite an unrelated file, but refreshes its own copy', async () => {
    const track = makeTrack('Album/song.mp3', 'new-audio')
    const destDir = join(root, 'dest')
    const destFile = join(destDir, 'Album/song.mp3')
    mkdirSync(dirname(destFile), { recursive: true })
    writeFileSync(destFile, 'different-audio')

    await expect(copyTrackToDestination(track, destDir)).rejects.toThrow(/already contains/)
    expect(readFileSync(destFile, 'utf8')).toBe('different-audio')

    const copied = await copyTrackToDestination(track, destDir, true)
    expect(copied).toBe(destFile)
    expect(readFileSync(destFile, 'utf8')).toBe('new-audio')
  })

  it('accepts an identical existing copy', async () => {
    const track = makeTrack('Album/song.mp3')
    const destDir = join(root, 'dest')
    await copyTrackToDestination(track, destDir)
    await expect(copyTrackToDestination(track, destDir)).resolves.toBe(
      join(destDir, 'Album/song.mp3')
    )
  })
})

describe('copying into collections', () => {
  it('classifies copied, already-there and conflicting outcomes', async () => {
    const track = makeTrack('Artist/song.mp3', 'one')
    const dest = join(root, 'collection')

    const first = await copyTrackToCollection(track, dest, false)
    expect(first.status).toBe('copied')
    expect(first.created).toBe(true)
    expect(existsSync(first.path as string)).toBe(true)

    const again = await copyTrackToCollection(track, dest, false)
    expect(again.status).toBe('already')
    expect(again.created).toBeUndefined()

    writeFileSync(join(dest, 'Artist/song.mp3'), 'other')
    const conflict = await copyTrackToCollection(track, dest, false)
    expect(conflict.status).toBe('conflict')

    const replaced = await copyTrackToCollection(track, dest, true)
    expect(replaced.status).toBe('copied')
    expect(replaced.created).toBe(false)
    expect(readFileSync(join(dest, 'Artist/song.mp3'), 'utf8')).toBe('one')
  })

  it('reports a missing source and an unsafe path', async () => {
    const track = makeTrack('Artist/song.mp3')
    rmSync(track.path)
    expect((await copyTrackToCollection(track, join(root, 'dest'), false)).status).toBe(
      'missing-source'
    )

    track.relativePath = '../song.mp3'
    expect((await copyTrackToCollection(track, join(root, 'dest'), false)).status).toBe('invalid')
  })
})

describe('verifying and deleting exports', () => {
  it('verifies a real copy and finds it for removal', async () => {
    const track = makeTrack('Album/song.mp3')
    const destDir = join(root, 'dest')
    const copy = await copyTrackToDestination(track, destDir)
    expect(copy).not.toBeNull()
    expect(await verifyExportedCopy(track, copy as string)).toBeNull()

    const found = await resolveExportForDeletion(track, undefined, destDir)
    expect(found).toBe(copy)
    expect(await resolveExportForDeletion(track, track.path, destDir)).not.toBe(track.path)
  })

  it('detects a copy with different content', async () => {
    const track = makeTrack('Album/song.mp3')
    const destDir = join(root, 'dest')
    const copy = await copyTrackToDestination(track, destDir)
    writeFileSync(copy as string, 'corrupted')
    expect(await verifyExportedCopy(track, copy as string)).toMatch(/different size|differs/)
  })
})
