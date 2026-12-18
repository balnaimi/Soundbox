import path from 'path'

let dataDir: string | null = null

export function setDataDir(dir: string): void {
  dataDir = dir
}

export function getDataDir(): string {
  if (!dataDir) {
    throw new Error('Data directory has not been initialized')
  }
  return dataDir
}

/** Extracted album art lives beside the app data, not beside the music. */
export function getCoverCacheDir(): string {
  return path.join(getDataDir(), 'covers')
}
