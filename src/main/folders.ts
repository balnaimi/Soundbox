import { promises as fs } from 'fs'
import path from 'path'
import {
  loadCollectionCopies,
  loadCollections,
  loadDisliked,
  loadLiked,
  loadKnownFolders,
  loadSettings,
  saveCollectionCopies,
  saveCollections,
  saveDisliked,
  saveKnownFolders,
  saveLiked,
  saveSettings
} from './store'
import { log } from './logger'

/**
 * Folder identity.
 *
 * A directory is recognised by its device and inode, not by its path: the pair
 * survives renaming and moving a folder within the same file system, while a
 * folder that was deleted and recreated gets a new inode.
 */

const MAX_KNOWN_FOLDERS = 50

export interface FolderIdentity {
  dev: number
  ino: number
}

export async function identifyFolder(dir: string): Promise<FolderIdentity | null> {
  try {
    const st = await fs.stat(dir)
    if (!st.isDirectory()) return null
    return { dev: Number(st.dev), ino: Number(st.ino) }
  } catch {
    return null
  }
}

/**
 * Record that `dir` was opened, and report the path this same folder was known
 * under before, if it has been renamed or moved.
 */
export async function rememberFolder(dir: string): Promise<{ previousPath: string | null }> {
  const resolved = path.resolve(dir)
  const identity = await identifyFolder(resolved)
  if (!identity) return { previousPath: null }

  const folders = await loadKnownFolders()
  const match = folders.find((f) => f.dev === identity.dev && f.ino === identity.ino)
  const previousPath = match && match.path !== resolved ? match.path : null

  const next = folders.filter((f) => !(f.dev === identity.dev && f.ino === identity.ino))
  next.push({ path: resolved, dev: identity.dev, ino: identity.ino, lastOpened: Date.now() })
  next.sort((a, b) => b.lastOpened - a.lastOpened)
  await saveKnownFolders(next.slice(0, MAX_KNOWN_FOLDERS))

  if (previousPath) log.info('folders', `recognised ${resolved} as the folder once at ${previousPath}`)
  return { previousPath }
}

/** Re-point an absolute path that sat under `from` so it sits under `to`. */
function repoint(value: string | undefined, from: string, to: string): string | undefined {
  if (!value) return value
  if (value === from) return to
  if (!value.startsWith(from + path.sep)) return value
  return path.join(to, path.relative(from, value))
}

/**
 * Rewrite every stored reference to `from` so that it points at `to`.
 *
 * Only ever called when both paths are provably the same directory (same
 * device and inode), so it can never mix up two different folders.
 */
export async function rebindFolder(from: string, to: string): Promise<number> {
  const fromPath = path.resolve(from)
  const toPath = path.resolve(to)
  if (fromPath === toPath) return 0

  let changed = 0

  try {
    const settings = await loadSettings()
    let dirty = false
    if (settings.baseDir === fromPath) {
      settings.baseDir = toPath
      dirty = true
    }
    if (settings.likeDir === fromPath) {
      settings.likeDir = toPath
      dirty = true
    }
    if (settings.dislikeDir === fromPath) {
      settings.dislikeDir = toPath
      dirty = true
    }
    if (dirty) await saveSettings(settings)
  } catch (err) {
    log.error('folders', 'could not re-point the settings', err)
  }

  for (const [read, write] of [
    [loadLiked, saveLiked],
    [loadDisliked, saveDisliked]
  ] as const) {
    try {
      const list = await read()
      let dirty = false
      const next = list.map((entry) => {
        let updated = entry
        if (updated.baseDir === fromPath) {
          updated = {
            ...updated,
            baseDir: toPath,
            path: repoint(updated.path, fromPath, toPath) ?? updated.path
          }
          changed++
          dirty = true
        }
        if (updated.exportedDir === fromPath) {
          updated = {
            ...updated,
            exportedDir: toPath,
            exportedPath: repoint(updated.exportedPath, fromPath, toPath)
          }
          if (!updated.moved) dirty = true
        } else if (updated.exportedPath && updated.exportedPath.startsWith(fromPath + path.sep)) {
          updated = { ...updated, exportedPath: repoint(updated.exportedPath, fromPath, toPath) }
          dirty = true
        }
        if (updated.movedFrom && updated.movedFrom.startsWith(fromPath + path.sep)) {
          updated = { ...updated, movedFrom: repoint(updated.movedFrom, fromPath, toPath) }
          dirty = true
        }
        return updated
      })
      if (dirty) await write(next)
    } catch (err) {
      log.error('folders', 'could not re-point a rated list', err)
    }
  }

  try {
    const collections = await loadCollections()
    let collectionsDirty = false
    const updatedCollections = collections.map((collection) => {
      if (collection.path !== fromPath) return collection
      collectionsDirty = true
      return { ...collection, path: toPath }
    })
    if (collectionsDirty) await saveCollections(updatedCollections)
  } catch (err) {
    log.error('folders', 'could not re-point the collections', err)
  }

  try {
    const copies = await loadCollectionCopies()
    let copiesDirty = false
    const updatedCopies = copies.map((copy) => {
      let next = copy
      if (next.trackPath === fromPath || next.trackPath.startsWith(fromPath + path.sep)) {
        next = { ...next, trackPath: repoint(next.trackPath, fromPath, toPath) ?? next.trackPath }
      }
      if (next.exportedPath === fromPath || next.exportedPath.startsWith(fromPath + path.sep)) {
        next = {
          ...next,
          exportedPath: repoint(next.exportedPath, fromPath, toPath) ?? next.exportedPath
        }
      }
      if (next !== copy) copiesDirty = true
      return next
    })
    if (copiesDirty) await saveCollectionCopies(updatedCopies)
  } catch (err) {
    log.error('folders', 'could not re-point the collection history', err)
  }

  if (changed > 0) log.info('folders', `re-pointed ${changed} entries to ${toPath}`)
  return changed
}
