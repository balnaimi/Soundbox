import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  cleanCollectionName,
  sendTracksToCollection,
  summarizeCollections,
  validateCollection
} from '../src/main/collections'
import { copyTrackToCollection } from '../src/main/library'
import type { Collection, CollectionCopy, Track } from '../src/shared/types'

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

const collection = (overrides: Partial<Collection> = {}): Collection => ({
  id: 'road',
  name: 'Road Trip',
  path: join(root, 'sorted', 'Road Trip'),
  createdAt: 1,
  ...overrides
})

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'soundbox-collections-'))
  baseDir = join(root, 'music')
  mkdirSync(baseDir, { recursive: true })
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('collection names and validation', () => {
  it('normalises whitespace in names', () => {
    expect(cleanCollectionName('  Road    Trip  ')).toBe('Road Trip')
    expect(cleanCollectionName(null)).toBe('')
  })

  const base = {
    name: 'Road Trip',
    path: '/home/user/Sorted/Road Trip',
    baseDir: '/home/user/Music',
    otherPaths: ['/home/user/Sorted/Workout'],
    otherNames: ['Workout']
  }

  it('accepts a valid collection', () => {
    expect(validateCollection(base)).toBeNull()
  })

  it('rejects a missing, long or multi-line name', () => {
    expect(validateCollection({ ...base, name: '' })).toBe('invalid-name')
    expect(validateCollection({ ...base, name: 'x'.repeat(81) })).toBe('invalid-name')
    expect(validateCollection({ ...base, name: 'two\nlines' })).toBe('invalid-name')
  })

  it('rejects a duplicate name, ignoring case', () => {
    expect(validateCollection({ ...base, otherNames: ['road trip'] })).toBe('duplicate-name')
  })

  it('rejects a duplicate path and the library folder', () => {
    expect(validateCollection({ ...base, otherPaths: ['/home/user/Sorted/Road Trip'] })).toBe(
      'path-duplicate'
    )
    expect(validateCollection({ ...base, path: '/home/user/Music' })).toBe('path-is-base')
  })
})

describe('collection summaries', () => {
  it('counts tracks and remembers the latest copy', () => {
    const collections = [
      collection({ id: 'road', name: 'Road Trip' }),
      collection({ id: 'focus', name: 'Focus' })
    ]
    const copies: CollectionCopy[] = [
      {
        collectionId: 'road',
        trackPath: '/a.mp3',
        exportedPath: '/x/a.mp3',
        relativePath: 'a.mp3',
        name: 'a',
        fileName: 'a.mp3',
        folderName: '',
        copiedAt: 100
      },
      {
        collectionId: 'road',
        trackPath: '/b.mp3',
        exportedPath: '/x/b.mp3',
        relativePath: 'b.mp3',
        name: 'b',
        fileName: 'b.mp3',
        folderName: '',
        copiedAt: 300
      }
    ]
    const summaries = summarizeCollections(collections, copies)
    expect(summaries[0]).toMatchObject({ count: 2, lastCopiedAt: 300 })
    expect(summaries[1]).toMatchObject({ count: 0, lastCopiedAt: null })
  })
})

describe('sending tracks to a collection', () => {
  it('copies files, records where they went and reports progress', async () => {
    const track = makeTrack('Artist/Album/song.mp3')
    const target = collection()
    const progress: Array<[number, number]> = []

    const { result, copies, created, overwritten } = await sendTracksToCollection(
      target,
      [track],
      [],
      {
        copy: copyTrackToCollection,
        onProgress: (done, total) => progress.push([done, total]),
        now: () => 5000
      }
    )

    expect(result).toMatchObject({ copied: 1, alreadyThere: 0, conflicts: 0, failed: 0 })
    expect(progress).toEqual([[1, 1]])
    expect(copies).toHaveLength(1)
    expect(copies[0]).toMatchObject({
      collectionId: 'road',
      trackPath: track.path,
      exportedPath: join(target.path, 'Artist/Album/song.mp3'),
      copiedAt: 5000
    })
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({
      collectionId: 'road',
      trackPath: track.path,
      exportedPath: join(target.path, 'Artist/Album/song.mp3'),
      copiedAt: 5000,
      hadPrevious: false
    })
    expect(overwritten).toBe(0)
  })

  it('reports already-copied files without duplicating history', async () => {
    const track = makeTrack('Artist/song.mp3')
    const target = collection()
    const first = await sendTracksToCollection(target, [track], [], {
      copy: copyTrackToCollection
    })
    const second = await sendTracksToCollection(target, [track], first.copies, {
      copy: copyTrackToCollection
    })
    expect(second.result.alreadyThere).toBe(1)
    expect(second.copies).toHaveLength(1)
    expect(second.created).toEqual([])
  })

  it('refreshes a previously created copy when the source changed', async () => {
    const track = makeTrack('Artist/song.mp3', 'first')
    const target = collection()
    const first = await sendTracksToCollection(target, [track], [], {
      copy: copyTrackToCollection
    })

    writeFileSync(track.path, 'updated-audio')
    const second = await sendTracksToCollection(target, [track], first.copies, {
      copy: copyTrackToCollection
    })

    expect(second.result.copied).toBe(1)
    expect(second.result.conflicts).toBe(0)
    expect(second.copies).toHaveLength(1)
    expect(second.created).toEqual([])
    expect(second.overwritten).toBe(1)
  })

  it('marks a recreated file as having older history', async () => {
    const track = makeTrack('Artist/song.mp3')
    const target = collection()
    const first = await sendTracksToCollection(target, [track], [], {
      copy: copyTrackToCollection
    })
    rmSync(first.created[0].exportedPath)
    const second = await sendTracksToCollection(target, [track], first.copies, {
      copy: copyTrackToCollection
    })

    expect(second.result.copied).toBe(1)
    expect(second.created).toHaveLength(1)
    expect(second.created[0].hadPrevious).toBe(true)
    expect(second.overwritten).toBe(0)
  })

  it('does not overwrite a different file it did not copy', async () => {
    const track = makeTrack('Artist/song.mp3', 'source')
    const target = collection()
    const foreign = join(target.path, 'Artist/song.mp3')
    mkdirSync(dirname(foreign), { recursive: true })
    writeFileSync(foreign, 'someone-else')

    const { result, copies } = await sendTracksToCollection(target, [track], [], {
      copy: copyTrackToCollection
    })

    expect(result.conflicts).toBe(1)
    expect(result.copied).toBe(0)
    expect(copies).toEqual([])
  })

  it('counts missing sources and unsafe records as failures', async () => {
    const missing = makeTrack('gone.mp3')
    rmSync(missing.path)
    const unsafe = makeTrack('song.mp3')
    unsafe.relativePath = '../song.mp3'
    const target = collection()

    const { result } = await sendTracksToCollection(target, [missing, unsafe], [], {
      copy: copyTrackToCollection
    })

    expect(result.missingSource).toBe(1)
    expect(result.failed).toBe(1)
  })
})
