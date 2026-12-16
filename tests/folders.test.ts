import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setDataDir } from '../src/main/paths'
import {
  loadCollectionCopies,
  loadCollections,
  loadKnownFolders,
  loadLiked,
  loadSettings,
  saveCollectionCopies,
  saveCollections,
  saveLiked,
  saveSettings
} from '../src/main/store'
import { rebindFolder, rememberFolder } from '../src/main/folders'
import type { Collection, CollectionCopy, Track } from '../src/shared/types'

let dataDir: string
let root: string
let musicDir: string

const track = (path: string, extra: Partial<Track> = {}): Track => ({
  id: path,
  path,
  name: 'song',
  fileName: 'song.mp3',
  relativePath: 'Album/song.mp3',
  folderName: 'Album',
  baseDir: musicDir,
  ext: '.mp3',
  size: 10,
  duration: 3,
  mtime: 1,
  ...extra
})

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'soundbox-identity-data-'))
  root = mkdtempSync(join(tmpdir(), 'soundbox-identity-music-'))
  musicDir = join(root, 'Music')
  mkdirSync(join(musicDir, 'Album'), { recursive: true })
  setDataDir(dataDir)
})

afterEach(() => {
  rmSync(dataDir, { recursive: true, force: true })
  rmSync(root, { recursive: true, force: true })
})

describe('recognising a folder again', () => {
  it('records a folder the first time it is opened', async () => {
    expect(await rememberFolder(musicDir)).toEqual({ previousPath: null })
    const folders = await loadKnownFolders()
    expect(folders).toHaveLength(1)
    expect(folders[0].path).toBe(musicDir)
    expect(typeof folders[0].dev).toBe('number')
    expect(typeof folders[0].ino).toBe('number')
  })

  it('does not report a move when the path is unchanged', async () => {
    await rememberFolder(musicDir)
    expect(await rememberFolder(musicDir)).toEqual({ previousPath: null })
  })

  it('recognises a renamed folder by identity, not path', async () => {
    await rememberFolder(musicDir)
    const moved = join(musicDir, '..', 'Music-renamed')
    renameSync(musicDir, moved)
    expect((await rememberFolder(moved)).previousPath).toBe(musicDir)
  })

  it('does not confuse two different folders', async () => {
    await rememberFolder(musicDir)
    const other = join(musicDir, '..', 'Other')
    mkdirSync(other, { recursive: true })
    expect(await rememberFolder(other)).toEqual({ previousPath: null })
  })

  it('ignores a folder that does not exist', async () => {
    expect(await rememberFolder(join(dataDir, 'nope'))).toEqual({ previousPath: null })
  })
})

describe('re-pointing stored references after a move', () => {
  it('rewrites settings and rated entries', async () => {
    const newDir = join(root, 'Moved')
    const settings = await loadSettings()
    settings.baseDir = musicDir
    settings.likeDir = musicDir
    await saveSettings(settings)

    await saveLiked([
      track(join(musicDir, 'Album/song.mp3'), {
        baseDir: musicDir,
        exportedDir: musicDir,
        exportedPath: join(musicDir, 'Album/song.mp3')
      })
    ])

    const updated = await rebindFolder(musicDir, newDir)
    expect(updated).toBe(1)

    const after = await loadSettings()
    expect(after.baseDir).toBe(newDir)
    expect(after.likeDir).toBe(newDir)

    const liked = await loadLiked()
    expect(liked[0].path).toBe(join(newDir, 'Album/song.mp3'))
    expect(liked[0].baseDir).toBe(newDir)
    expect(liked[0].exportedDir).toBe(newDir)
    expect(liked[0].exportedPath).toBe(join(newDir, 'Album/song.mp3'))
  })

  it('rewrites collection paths and copy history', async () => {
    const newDir = join(root, 'Moved Collection')
    const collection: Collection = {
      id: 'road',
      name: 'Road Trip',
      path: musicDir,
      createdAt: 1
    }
    const copy: CollectionCopy = {
      collectionId: 'road',
      trackPath: join(root, 'Library/Album/song.mp3'),
      exportedPath: join(musicDir, 'Album/song.mp3'),
      relativePath: 'Album/song.mp3',
      name: 'song',
      fileName: 'song.mp3',
      folderName: 'Album',
      copiedAt: 1
    }
    await saveCollections([collection])
    await saveCollectionCopies([copy])

    await rebindFolder(musicDir, newDir)

    expect((await loadCollections())[0].path).toBe(newDir)
    expect((await loadCollectionCopies())[0].exportedPath).toBe(join(newDir, 'Album/song.mp3'))
  })

  it('leaves paths that only share a prefix alone', async () => {
    const sibling = `${musicDir}-extra`
    await saveLiked([
      track(join(sibling, 'Album/song.mp3'), { baseDir: sibling })
    ])
    await rebindFolder(musicDir, join(root, 'Moved-3'))
    expect((await loadLiked())[0].path).toBe(join(sibling, 'Album/song.mp3'))
  })

  it('is a no-op for the same path', async () => {
    expect(await rebindFolder(musicDir, musicDir)).toBe(0)
  })
})
