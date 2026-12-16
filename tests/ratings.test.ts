import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  copyTrackToDestination,
  deleteExportedFile,
  resolveExportForDeletion
} from '../src/main/library'
import { rate, type RatingContext, type RatingIo, type RatingKind } from '../src/main/ratings'
import type { Track } from '../src/shared/types'

let root: string
let baseDir: string
let likeDir: string
let dislikeDir: string
let liked: Track[]
let disliked: Track[]
let ctx: RatingContext
let io: RatingIo

function makeTrack(relativePath: string): Track {
  const parts = relativePath.split('/')
  const fileName = parts[parts.length - 1]
  const absolute = join(baseDir, relativePath)
  mkdirSync(dirname(absolute), { recursive: true })
  writeFileSync(absolute, 'audio-bytes')
  return {
    id: absolute,
    path: absolute,
    name: fileName.replace(/\.[^.]+$/, ''),
    fileName,
    relativePath,
    folderName: parts.length > 1 ? parts.slice(0, -1).join('/') : 'music',
    baseDir,
    ext: '.mp3',
    size: 11,
    duration: 3,
    mtime: Date.now()
  }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'soundbox-rate-'))
  baseDir = join(root, 'music')
  likeDir = join(root, 'export-liked')
  dislikeDir = join(root, 'export-disliked')
  mkdirSync(baseDir, { recursive: true })
  liked = []
  disliked = []
  ctx = { liked, disliked, likeDir, dislikeDir }
  io = {
    copy: copyTrackToDestination,
    remove: deleteExportedFile,
    resolveDeleteTarget: (track, existing, destinationDir) =>
      resolveExportForDeletion(track, existing.exportedPath, existing.exportedDir || destinationDir),
    save: async (kind: RatingKind, tracks: Track[]) => {
      if (kind === 'like') {
        liked = tracks
        ctx.liked = tracks
      } else {
        disliked = tracks
        ctx.disliked = tracks
      }
    }
  }
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

describe('liking and disliking', () => {
  it('copies the file into the destination and remembers it', async () => {
    const track = makeTrack('Artist/Album/song.mp3')
    const res = await rate('like', ctx, track, io)

    expect(res).toMatchObject({ active: true, copied: true, destinationMissing: false, error: null })
    expect(liked).toHaveLength(1)
    expect(liked[0].exportedDir).toBe(likeDir)
    expect(existsSync(join(likeDir, 'Artist/Album/song.mp3'))).toBe(true)
  })

  it('asks for a destination instead of copying when none is set', async () => {
    const track = makeTrack('song.mp3')
    ctx.likeDir = ''
    const res = await rate('like', ctx, track, io)
    expect(res.destinationMissing).toBe(true)
    expect(liked).toHaveLength(0)
  })

  it('reports an error and keeps the list unchanged when the source is gone', async () => {
    const track = makeTrack('gone.mp3')
    rmSync(track.path)

    const res = await rate('like', ctx, track, io)
    expect(res.error).toBeTruthy()
    expect(liked).toHaveLength(0)
  })

  it('rejects a malformed track record', async () => {
    const res = await rate('like', ctx, { path: '' } as Track, io)
    expect(res.error).toBe('invalid track')
  })
})

describe('unliking', () => {
  it('deletes its own exported copy and leaves the source alone', async () => {
    const track = makeTrack('Artist/song.mp3')
    await rate('like', ctx, track, io)
    const copy = join(likeDir, 'Artist/song.mp3')
    expect(existsSync(copy)).toBe(true)

    const res = await rate('like', ctx, track, io)
    expect(res).toMatchObject({ active: false, deleted: true, error: null })
    expect(existsSync(copy)).toBe(false)
    expect(liked).toHaveLength(0)
    expect(existsSync(track.path)).toBe(true)
  })

  it('deletes from the remembered folder after the setting changed', async () => {
    const track = makeTrack('song.mp3')
    await rate('like', ctx, track, io)
    const copy = join(likeDir, 'song.mp3')

    ctx.likeDir = join(root, 'a-new-destination')
    const res = await rate('like', ctx, track, io)

    expect(res.deleted).toBe(true)
    expect(existsSync(copy)).toBe(false)
  })

  it('still unlikes when the copy was removed by hand', async () => {
    const track = makeTrack('song.mp3')
    await rate('like', ctx, track, io)
    rmSync(join(likeDir, 'song.mp3'))

    const res = await rate('like', ctx, track, io)
    expect(res).toMatchObject({ active: false, deleted: false, error: null })
    expect(liked).toHaveLength(0)
  })

  it('never deletes the original when the destination is the base folder', async () => {
    const track = makeTrack('song.mp3')
    ctx.likeDir = baseDir

    const likedRes = await rate('like', ctx, track, io)
    expect(likedRes.active).toBe(true)
    expect(liked[0].exportedDir).toBeUndefined()

    const unlikedRes = await rate('like', ctx, track, io)
    expect(unlikedRes.deleted).toBe(false)
    expect(existsSync(track.path)).toBe(true)
  })
})

describe('like and dislike are mutually exclusive', () => {
  it('disliking a liked track moves it and removes the like export', async () => {
    const track = makeTrack('Artist/song.mp3')
    await rate('like', ctx, track, io)
    expect(existsSync(join(likeDir, 'Artist/song.mp3'))).toBe(true)

    const res = await rate('dislike', ctx, track, io)
    expect(res.active).toBe(true)
    expect(liked).toHaveLength(0)
    expect(disliked).toHaveLength(1)
    expect(existsSync(join(likeDir, 'Artist/song.mp3'))).toBe(false)
    expect(existsSync(join(dislikeDir, 'Artist/song.mp3'))).toBe(true)
  })
})

describe('same file names in different folders', () => {
  it('keeps the exports apart and removes only the chosen one', async () => {
    const a = makeTrack('Album A/song.mp3')
    const b = makeTrack('Album B/song.mp3')
    await rate('like', ctx, a, io)
    await rate('like', ctx, b, io)
    await rate('like', ctx, a, io)

    expect(existsSync(join(likeDir, 'Album A/song.mp3'))).toBe(false)
    expect(existsSync(join(likeDir, 'Album B/song.mp3'))).toBe(true)
    expect(liked).toHaveLength(1)
  })
})

describe('hostile track records', () => {
  it('refuses a relative path that escapes the destination', async () => {
    const track = makeTrack('song.mp3')
    track.relativePath = '../../escaped.mp3'

    const res = await rate('like', ctx, track, io)
    expect(res.error).toBe('invalid track')
    expect(liked).toHaveLength(0)
    expect(existsSync(join(root, 'escaped.mp3'))).toBe(false)
    expect(existsSync(join(root, '..', 'escaped.mp3'))).toBe(false)
  })
})

describe('a track whose source was moved', () => {
  it('is removed from the list without deleting the only remaining copy', async () => {
    const track = makeTrack('song.mp3')
    ctx.likeDir = baseDir
    await rate('like', ctx, track, io)

    ctx.liked = [{ ...liked[0], moved: true, movedFrom: track.path }]
    liked = ctx.liked
    const removed: string[] = []
    const removingIo = { ...io, remove: async (file: string) => (removed.push(file), true) }

    const res = await rate('like', ctx, track, removingIo)

    expect(res.keptInPlace).toBe(true)
    expect(res.deleted).toBe(false)
    expect(removed).toEqual([])
    expect(liked).toHaveLength(0)
  })
})
