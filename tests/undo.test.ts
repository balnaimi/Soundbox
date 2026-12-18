import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sendTracksToCollection, type CreatedSendCopy } from '../src/main/collections'
import { copyTrackToCollection } from '../src/main/library'
import {
  UNDO_TTL_MS,
  UndoStore,
  applyUndoBatches,
  type UndoEntry
} from '../src/main/undo'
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

function makeCollection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: 'road',
    name: 'Road Trip',
    path: join(root, 'sorted', 'Road Trip'),
    createdAt: 1,
    ...overrides
  }
}

function entriesFor(created: CreatedSendCopy[]): UndoEntry[] {
  return created.map((entry) => {
    const stats = statSync(entry.exportedPath)
    return {
      collectionId: entry.collectionId,
      trackPath: entry.trackPath,
      exportedPath: entry.exportedPath,
      copiedAt: entry.copiedAt,
      size: stats.size,
      mtimeMs: stats.mtimeMs
    }
  })
}

async function prepareSend(
  target: Collection,
  tracks: Track[],
  now = 5000
): Promise<{ copies: CollectionCopy[]; entries: UndoEntry[]; created: CreatedSendCopy[] }> {
  const sent = await sendTracksToCollection(target, tracks, [], {
    copy: copyTrackToCollection,
    now: () => now
  })
  return { copies: sent.copies, entries: entriesFor(sent.created), created: sent.created }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'soundbox-undo-'))
  baseDir = join(root, 'music')
  mkdirSync(baseDir, { recursive: true })
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('removing newly copied files', () => {
  it('removes the files, history rows and emptied folders', async () => {
    const target = makeCollection()
    const tracks = [
      makeTrack('Artist/Album/one.mp3', 'one'),
      makeTrack('Artist/Album/two.mp3', 'two')
    ]
    const { copies, entries } = await prepareSend(target, tracks)
    const store = new UndoStore()
    const undoId = store.register(entries)
    expect(undoId).toBeTruthy()

    const batches = store.take([undoId as string])
    const undone = await applyUndoBatches(batches, [target], copies)

    expect(undone.result).toEqual({ removed: 2, skipped: 0, error: null })
    expect(undone.copies).toEqual([])
    expect(undone.changed).toBe(true)
    expect(existsSync(join(target.path, 'Artist/Album/one.mp3'))).toBe(false)
    expect(existsSync(join(target.path, 'Artist'))).toBe(false)
    expect(existsSync(target.path)).toBe(true)
  })

  it('leaves a changed destination file and its history alone', async () => {
    const target = makeCollection()
    const { copies, entries } = await prepareSend(target, [makeTrack('song.mp3', 'first')])
    const store = new UndoStore()
    const undoId = store.register(entries) as string

    writeFileSync(entries[0].exportedPath, 'changed-after-copy')
    const undone = await applyUndoBatches(
      store.take([undoId]),
      [target],
      copies
    )

    expect(undone.result).toEqual({ removed: 0, skipped: 1, error: null })
    expect(undone.changed).toBe(false)
    expect(existsSync(entries[0].exportedPath)).toBe(true)
    expect(undone.copies).toHaveLength(1)
  })

  it('leaves a file alone when its history was rewritten by a later send', async () => {
    const target = makeCollection()
    const track = makeTrack('song.mp3', 'first')
    const first = await prepareSend(target, [track])
    const store = new UndoStore()
    const undoId = store.register(first.entries) as string

    const second = await sendTracksToCollection(target, [track], first.copies, {
      copy: copyTrackToCollection,
      now: () => 6000
    })
    expect(second.created).toEqual([])
    const undone = await applyUndoBatches(
      store.take([undoId]),
      [target],
      second.copies
    )

    expect(undone.result).toEqual({ removed: 0, skipped: 1, error: null })
    expect(existsSync(first.entries[0].exportedPath)).toBe(true)
    expect(undone.copies).toHaveLength(1)
  })
})

describe('undo tokens', () => {
  it('expires old batches and ignores unknown ids', async () => {
    const target = makeCollection()
    const { entries } = await prepareSend(target, [makeTrack('song.mp3')])
    const store = new UndoStore()
    const undoId = store.register(entries, 1000) as string

    expect(store.take(['missing'], 1001)).toEqual([])
    expect(store.take([undoId], 1000 + UNDO_TTL_MS + 1)).toEqual([])
  })
})
