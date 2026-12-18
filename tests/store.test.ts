import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setDataDir } from '../src/main/paths'
import {
  SCHEMA_VERSION,
  loadCollectionCopies,
  loadCollections,
  loadLiked,
  loadMetadataCache,
  loadSettings,
  normalizeImportedTracks,
  saveCollectionCopies,
  saveCollections,
  saveLiked,
  saveSettings
} from '../src/main/store'
import type { Collection, CollectionCopy, Track } from '../src/shared/types'

let dir: string

const track = (name: string, extra: Partial<Track> = {}): Track => ({
  id: `/music/${name}`,
  path: `/music/${name}`,
  name,
  fileName: `${name}.mp3`,
  relativePath: `${name}.mp3`,
  folderName: 'music',
  baseDir: '/music',
  ext: '.mp3',
  size: 10,
  duration: 3,
  mtime: 1,
  ...extra
})

const collection = (id: string): Collection => ({
  id,
  name: id,
  path: `/collections/${id}`,
  createdAt: 1
})

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'soundbox-store-'))
  setDataDir(dir)
})

afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe('settings', () => {
  it('defaults to English and system theme', async () => {
    const settings = await loadSettings()
    expect(settings.language).toBe('en')
    expect(settings.theme).toBe('system')
    expect(settings.likeDir).toBe('')
    expect(settings.playbackRate).toBe(1)
    expect(settings.eqPreset).toBe('flat')
  })

  it('reads the old destinationDir name as likeDir', async () => {
    writeFileSync(
      join(dir, 'settings.json'),
      JSON.stringify({ language: 'ar', destinationDir: '/old/liked', dislikeDir: '/old/disliked' }),
      'utf8'
    )
    const settings = await loadSettings()
    expect(settings.language).toBe('ar')
    expect(settings.likeDir).toBe('/old/liked')
    expect(settings.dislikeDir).toBe('/old/disliked')
  })

  it('stamps the current schema version on write', async () => {
    const settings = await loadSettings()
    await saveSettings(settings)
    const raw = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'))
    expect(raw.schemaVersion).toBe(SCHEMA_VERSION)
  })
})

describe('liked and disliked lists', () => {
  it('writes the wrapped shape with a schema version', async () => {
    await saveLiked([track('a')])
    const raw = JSON.parse(readFileSync(join(dir, 'liked.json'), 'utf8'))
    expect(raw.schemaVersion).toBe(SCHEMA_VERSION)
    expect(raw.tracks).toHaveLength(1)
  })

  it('upgrades a legacy bare array and keeps the original as a backup', async () => {
    const legacy = [track('a'), track('b')]
    writeFileSync(join(dir, 'liked.json'), JSON.stringify(legacy), 'utf8')

    const loaded = await loadLiked()
    expect(loaded.map((entry) => entry.path)).toEqual(['/music/a', '/music/b'])
    expect(JSON.parse(readFileSync(join(dir, 'liked.json'), 'utf8')).schemaVersion).toBe(
      SCHEMA_VERSION
    )
    expect(JSON.parse(readFileSync(join(dir, 'liked.json.v0.bak'), 'utf8'))).toEqual(legacy)
  })

  it('treats a corrupt file as an empty list', async () => {
    writeFileSync(join(dir, 'liked.json'), '{ not json', 'utf8')
    expect(await loadLiked()).toEqual([])
  })

  it('ignores a tracks field that is not a list', async () => {
    writeFileSync(join(dir, 'liked.json'), JSON.stringify({ schemaVersion: 1, tracks: 'nope' }), 'utf8')
    expect(await loadLiked()).toEqual([])
  })
})

describe('collections and copy history', () => {
  it('round-trips collections', async () => {
    const list = [collection('road'), collection('focus')]
    await saveCollections(list)
    expect(await loadCollections()).toEqual(list)
  })

  it('drops malformed collection records', async () => {
    writeFileSync(
      join(dir, 'collections.json'),
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        collections: [{ id: 'ok', name: 'OK', path: '/ok', createdAt: 1 }, null, { id: 5 }]
      }),
      'utf8'
    )
    const loaded = await loadCollections()
    expect(loaded.map((entry) => entry.id)).toEqual(['ok'])
  })

  it('round-trips copy records and drops malformed ones', async () => {
    const copy: CollectionCopy = {
      collectionId: 'road',
      trackPath: '/music/song.mp3',
      exportedPath: '/collections/road/song.mp3',
      relativePath: 'song.mp3',
      name: 'song',
      fileName: 'song.mp3',
      folderName: 'music',
      copiedAt: 123
    }
    await saveCollectionCopies([copy])
    expect(await loadCollectionCopies()).toEqual([copy])

    writeFileSync(
      join(dir, 'collection-copies.json'),
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        copies: [copy, null, { collectionId: 5 }]
      }),
      'utf8'
    )
    expect((await loadCollectionCopies()).map((entry) => entry.trackPath)).toEqual([
      '/music/song.mp3'
    ])
  })
})

describe('restoring a backup', () => {
  it('keeps usable records and drops everything else', () => {
    const list = normalizeImportedTracks([
      null,
      42,
      'nope',
      { path: '', relativePath: 'a.mp3' },
      { path: '/music/a.mp3' },
      track('ok.mp3')
    ])
    expect(list.map((entry) => entry.path)).toEqual(['/music/ok.mp3'])
  })

  it('forgets export paths from the machine that wrote the backup', () => {
    const list = normalizeImportedTracks([
      track('/music/a.mp3', {
        exportedDir: '/home/someone/usb',
        exportedPath: '/home/someone/usb/a.mp3'
      })
    ])
    expect(list[0].exportedDir).toBeUndefined()
    expect(list[0].exportedPath).toBeUndefined()
  })

  it('fills in display fields an older backup may not have', () => {
    const list = normalizeImportedTracks([
      { path: '/music/Artist/Song.mp3', relativePath: 'Artist/Song.mp3' }
    ])
    expect(list[0].fileName).toBe('Song.mp3')
    expect(list[0].name).toBe('Song')
    expect(list[0].folderName).toBe('')
    expect(list[0].duration).toBe(0)
  })

  it('keeps valid tags and cover keys but drops unsafe ones', () => {
    const coverKey = 'a'.repeat(40) + '.png'
    const list = normalizeImportedTracks([
      track('a.mp3', { tags: { title: ' Title ', artist: 'Artist' }, coverKey }),
      track('b.mp3', { tags: { title: 7 as never }, coverKey: '../cover.png' })
    ])
    expect(list[0].tags).toEqual({ title: 'Title', artist: 'Artist' })
    expect(list[0].coverKey).toBe(coverKey)
    expect(list[1].tags).toBeUndefined()
    expect(list[1].coverKey).toBeUndefined()
  })
})

describe('metadata cache', () => {
  it('keeps extracted tags, cover keys and the cache version', async () => {
    const file = join(dir, 'song.mp3')
    const coverKey = 'b'.repeat(40) + '.jpg'
    writeFileSync(
      join(dir, 'metadata.json'),
      JSON.stringify({
        [file]: {
          size: 10,
          mtime: 20,
          duration: 30,
          metadataVersion: 2,
          tags: { title: ' Title ', artist: 'Artist', album: 'Album' },
          coverKey
        }
      }),
      'utf8'
    )
    const cache = await loadMetadataCache()
    expect(cache[file]).toEqual({
      size: 10,
      mtime: 20,
      duration: 30,
      metadataVersion: 2,
      tags: { title: 'Title', artist: 'Artist', album: 'Album' },
      coverKey
    })
  })
})

describe('storage in an unusable location', () => {
  it('rejects instead of silently corrupting storage', async () => {
    writeFileSync(join(dir, 'blocker'), 'not a directory', 'utf8')
    setDataDir(join(dir, 'blocker', 'nested'))
    await expect(saveLiked([track('a')])).rejects.toBeTruthy()
    expect(await loadLiked()).toEqual([])
    expect(existsSync(join(dir, 'liked.json'))).toBe(false)
  })
})
