import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseFile } from 'music-metadata'
import {
  cleanTrackTags,
  createDurationCache,
  isCoverCacheKey,
  METADATA_CACHE_VERSION,
  scanDirectory
} from '../src/main/library'

vi.mock('music-metadata', () => ({ parseFile: vi.fn() }))

const parseFileMock = vi.mocked(parseFile)
let root: string
let baseDir: string
let coverDir: string

function makeAudio(relativePath: string, content = 'audio-file'): string {
  const absolute = join(baseDir, relativePath)
  mkdirSync(dirname(absolute), { recursive: true })
  writeFileSync(absolute, content)
  return absolute
}

function parsed(overrides: Record<string, unknown> = {}) {
  return {
    format: { duration: 12.5 },
    common: {
      title: 'Song title',
      artist: 'The Artist',
      album: 'The Album',
      genres: ['Rock', 'Indie'],
      year: 2025,
      picture: [
        {
          format: 'image/png',
          data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
          type: 'Cover (front)'
        }
      ],
      ...(overrides.common as Record<string, unknown> | undefined)
    }
  } as unknown as Awaited<ReturnType<typeof parseFile>>
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'soundbox-metadata-'))
  baseDir = join(root, 'music')
  coverDir = join(root, 'covers')
  mkdirSync(baseDir, { recursive: true })
  parseFileMock.mockReset()
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('metadata extraction', () => {
  it('reads tags, chooses the front cover and caches its key', async () => {
    makeAudio('Artist/Album/song.mp3')
    parseFileMock.mockResolvedValue(parsed())
    const cache = createDurationCache()

    const tracks = await scanDirectory(baseDir, { cache, coverDir })
    const track = tracks[0]

    expect(track.duration).toBe(12.5)
    expect(track.tags).toEqual({
      title: 'Song title',
      artist: 'The Artist',
      album: 'The Album',
      genre: 'Rock, Indie',
      year: 2025
    })
    expect(track.coverKey).toMatch(/^[a-f0-9]{40}\.png$/)
    expect(isCoverCacheKey(track.coverKey)).toBe(true)
    expect(readFileSync(join(coverDir, track.coverKey as string))).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47])
    )
    expect(cache.entries[track.path]).toMatchObject({
      metadataVersion: METADATA_CACHE_VERSION,
      tags: track.tags,
      coverKey: track.coverKey
    })
    expect(cache.dirty).toBe(true)
  })

  it('reuses cached tags without parsing the file again', async () => {
    makeAudio('Album/song.mp3')
    parseFileMock.mockResolvedValue(parsed())
    const cache = createDurationCache()

    await scanDirectory(baseDir, { cache, coverDir })
    parseFileMock.mockClear()
    const second = await scanDirectory(baseDir, { cache, coverDir })

    expect(parseFileMock).not.toHaveBeenCalled()
    expect(second[0].duration).toBe(12.5)
    expect(second[0].tags?.title).toBe('Song title')
    expect(isCoverCacheKey(second[0].coverKey)).toBe(true)
  })

  it('re-reads an old duration-only cache entry so it gains tags', async () => {
    const file = makeAudio('song.mp3')
    const stat = statSync(file)
    parseFileMock.mockResolvedValue(parsed())
    const cache = createDurationCache({
      [file]: { size: stat.size, mtime: stat.mtimeMs, duration: 3 }
    })

    const tracks = await scanDirectory(baseDir, { cache, coverDir })

    expect(parseFileMock).toHaveBeenCalledTimes(1)
    expect(tracks[0].tags?.artist).toBe('The Artist')
    expect(cache.entries[file].metadataVersion).toBe(METADATA_CACHE_VERSION)
  })

  it('falls back to album artist and a date year when needed', async () => {
    makeAudio('song.mp3')
    parseFileMock.mockResolvedValue(
      parsed({
        common: {
          title: '  Spaced   title  ',
          artist: undefined,
          albumArtist: 'The Album Artist',
          album: 'The Album',
          genres: [],
          year: undefined,
          date: '2021-05-01',
          picture: undefined
        }
      })
    )

    const [track] = await scanDirectory(baseDir, { coverDir })
    expect(track.tags).toEqual({
      title: 'Spaced title',
      artist: 'The Album Artist',
      album: 'The Album',
      year: 2021
    })
    expect(track.coverKey).toBeUndefined()
  })

  it('skips unsupported or oversized cover images', async () => {
    makeAudio('song.mp3')
    parseFileMock.mockResolvedValue(
      parsed({
        common: {
          picture: [{ format: 'image/svg+xml', data: new Uint8Array([1]), type: 'Cover' }]
        }
      })
    )

    const [track] = await scanDirectory(baseDir, { coverDir })
    expect(track.coverKey).toBeUndefined()
  })
})

describe('cleanTrackTags', () => {
  it('trims text and validates the year', () => {
    expect(
      cleanTrackTags({ title: '  A   title ', artist: ' ', album: 'Album', year: 0 })
    ).toEqual({ title: 'A title', album: 'Album' })
    expect(cleanTrackTags({ year: 99999, title: '' })).toBeUndefined()
    expect(cleanTrackTags(null)).toBeUndefined()
  })
})
