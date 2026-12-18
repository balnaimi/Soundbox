import { describe, it, expect } from 'vitest'
import {
  computeFolders,
  coverStyle,
  filterByFolder,
  findDuplicates,
  formatBytes,
  formatTime,
  matchesSearch,
  normalizeForSearch,
  playablePath,
  shuffleArray,
  sortTracks,
  summarizeSendResults,
  trackByline,
  trackMatchesSearch,
  trackTitle,
  tailPath,
  undoIdsForSendResults
} from '../src/renderer/src/lib'
import type { SendResult } from '../src/shared/types'

const mk = (name: string, duration: number, mtime: number, path = name) => ({
  name,
  duration,
  mtime,
  path,
  relativePath: name
})

describe('sortTracks', () => {
  it('sorts by name, duration, newest and folder', () => {
    const list = [mk('b', 10, 100), mk('a', 30, 300), mk('c', 20, 200)]
    expect(sortTracks(list, 'name').map((t) => t.name)).toEqual(['a', 'b', 'c'])
    expect(sortTracks(list, 'duration').map((t) => t.name)).toEqual(['a', 'c', 'b'])
    expect(sortTracks(list, 'mtime').map((t) => t.name)).toEqual(['a', 'c', 'b'])
    expect(sortTracks(list, 'folder').map((t) => t.name)).toEqual(['a', 'b', 'c'])
    expect(list.map((t) => t.name)).toEqual(['b', 'a', 'c'])
  })

  it('sorts by embedded title and artist when tags are present', () => {
    const list = [
      { ...mk('b', 10, 100), tags: { title: 'Zulu', artist: 'Beta' } },
      { ...mk('a', 30, 300), tags: { title: 'Alpha', artist: 'Gamma' } },
      { ...mk('c', 20, 200), tags: { title: 'Middle' } }
    ]
    expect(sortTracks(list, 'name').map((track) => trackTitle(track))).toEqual([
      'Alpha',
      'Middle',
      'Zulu'
    ])
    expect(sortTracks(list, 'artist').map((track) => track.name)).toEqual(['b', 'a', 'c'])
  })
})

describe('track metadata helpers', () => {
  it('prefers embedded titles and builds an artist and album byline', () => {
    const tagged = {
      name: 'file',
      fileName: 'file.mp3',
      folderName: 'Music',
      tags: { title: ' Title ', artist: 'Artist', album: 'Album' }
    }
    expect(trackTitle(tagged)).toBe('Title')
    expect(trackByline(tagged)).toBe('Artist · Album')
    expect(trackTitle({ name: 'file' })).toBe('file')
    expect(trackByline({ name: 'file' })).toBe('')
  })

  it('searches names, folders and embedded tags', () => {
    const tagged = {
      name: 'file',
      fileName: 'file.mp3',
      folderName: 'Lectures',
      tags: { title: 'A Talk', artist: 'The Speaker', album: 'Series', genre: 'Education', year: 2024 }
    }
    expect(trackMatchesSearch(tagged, 'speaker')).toBe(true)
    expect(trackMatchesSearch(tagged, 'education')).toBe(true)
    expect(trackMatchesSearch(tagged, '2024')).toBe(true)
    expect(trackMatchesSearch(tagged, 'lectures')).toBe(true)
    expect(trackMatchesSearch(tagged, 'missing')).toBe(false)
  })
})

describe('send result summary', () => {
  it('adds up per-collection results', () => {
    const results: SendResult[] = [
      {
        collectionId: 'a',
        copied: 2,
        alreadyThere: 1,
        conflicts: 0,
        failed: 0,
        missingSource: 0,
        destinationMissing: false,
        error: null
      },
      {
        collectionId: 'b',
        copied: 0,
        alreadyThere: 1,
        conflicts: 1,
        failed: 1,
        missingSource: 1,
        destinationMissing: true,
        error: 'failed'
      }
    ]
    expect(summarizeSendResults(results)).toEqual({
      copied: 2,
      copiedCollections: 1,
      alreadyThere: 2,
      conflicts: 1,
      failed: 1,
      missingSource: 1,
      destinationMissing: 1,
      errors: 1
    })
  })

  it('offers undo only when every new copy can be removed', () => {
    const base = {
      collectionId: 'a',
      copied: 0,
      alreadyThere: 0,
      conflicts: 0,
      failed: 0,
      missingSource: 0,
      destinationMissing: false,
      error: null
    }
    expect(undoIdsForSendResults([{ ...base, copied: 1, undoId: 'first' }])).toEqual([
      'first'
    ])
    expect(
      undoIdsForSendResults([
        { ...base, alreadyThere: 2 },
        { ...base, collectionId: 'b', copied: 2, undoId: 'second' }
      ])
    ).toEqual(['second'])
    expect(
      undoIdsForSendResults([
        { ...base, copied: 1 },
        { ...base, collectionId: 'b', copied: 0, undoId: 'second' }
      ])
    ).toEqual([])
  })
})

describe('folders', () => {
  it('collects every ancestor folder path', () => {
    const tracks = [
      { relativePath: 'a/b/c.mp3' },
      { relativePath: 'a/d.mp3' },
      { relativePath: 'top.mp3' }
    ]
    expect(computeFolders(tracks)).toEqual(['a', 'a/b'])
  })

  it('filters recursively by folder', () => {
    const list = [
      { relativePath: 'a/x.mp3' },
      { relativePath: 'a/b/y.mp3' },
      { relativePath: 'c/z.mp3' }
    ]
    expect(filterByFolder(list, '')).toEqual(list)
    expect(filterByFolder(list, 'a')).toEqual([list[0], list[1]])
    expect(filterByFolder(list, 'a/b')).toEqual([list[1]])
    expect(filterByFolder(list, 'c')).toEqual([list[2]])
  })
})

describe('findDuplicates', () => {
  it('groups files that share a name in different folders', () => {
    const list = [
      mk('song', 1, 1, '/a/song.mp3'),
      mk('song', 1, 1, '/b/song.mp3'),
      mk('other', 1, 1, '/c/x.mp3')
    ]
    const groups = findDuplicates(list)
    expect(groups).toHaveLength(1)
    expect(groups[0].key).toBe('song')
    expect(groups[0].tracks).toHaveLength(2)
  })

  it('does not report the same title twice inside one folder', () => {
    const list = [mk('Song', 1, 1, '/a/Song.mp3'), mk('Song', 1, 1, '/a/Song.flac')]
    expect(findDuplicates(list)).toEqual([])
  })

  it('is case-insensitive and trims', () => {
    const list = [mk('Song', 1, 1, '/a/x.mp3'), mk(' song ', 1, 1, '/b/y.mp3')]
    expect(findDuplicates(list)).toHaveLength(1)
  })

  it('groups titles that differ only by Arabic spelling', () => {
    const list = [
      mk('\u0623\u063a\u0646\u064a\u0629', 1, 1, '/a/x.mp3'),
      mk('\u0627\u063a\u0646\u064a\u0647', 1, 1, '/b/y.mp3')
    ]
    expect(findDuplicates(list)).toHaveLength(1)
  })
})

describe('Arabic-aware search', () => {
  it('treats hamza forms as the same letter', () => {
    expect(matchesSearch('\u0623\u062d\u0645\u062f', '\u0627\u062d\u0645\u062f')).toBe(true)
    expect(matchesSearch('\u0627\u062d\u0645\u062f', '\u0623\u062d\u0645\u062f')).toBe(true)
    expect(
      matchesSearch('\u0625\u0628\u0631\u0627\u0647\u064a\u0645', '\u0627\u0628\u0631\u0627\u0647\u064a\u0645')
    ).toBe(true)
  })

  it('treats taa marbuta, yaa and tatweel as interchangeable', () => {
    expect(matchesSearch('\u0645\u0631\u064a\u0645\u0629', '\u0645\u0631\u064a\u0645\u0647')).toBe(true)
    expect(matchesSearch('\u0645\u0648\u0633\u0649', '\u0645\u0648\u0633\u064a')).toBe(true)
    expect(matchesSearch('\u0643\u0640\u0640\u062a\u0627\u0628', '\u0643\u062a\u0627\u0628')).toBe(true)
  })

  it('ignores diacritics on either side', () => {
    expect(
      matchesSearch(
        '\u0645\u064f\u062d\u064e\u0645\u064e\u0651\u062f',
        '\u0645\u062d\u0645\u062f'
      )
    ).toBe(true)
    expect(normalizeForSearch('\u0645\u064f\u062d\u064e\u0645\u064e\u0651\u062f')).toBe(
      '\u0645\u062d\u0645\u062f'
    )
  })

  it('still matches Latin text case-insensitively', () => {
    expect(matchesSearch('Pink Floyd', 'pink')).toBe(true)
    expect(matchesSearch('Pink Floyd', 'FLOYD')).toBe(true)
    expect(matchesSearch('Pink Floyd', 'queen')).toBe(false)
  })
})

describe('time and size formatting', () => {
  it('formats playback time', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(65)).toBe('1:05')
    expect(formatTime(3599)).toBe('59:59')
    expect(formatTime(Number.NaN)).toBe('0:00')
    expect(formatTime(-5)).toBe('0:00')
  })

  it('adds an hours field past one hour', () => {
    expect(formatTime(3600)).toBe('1:00:00')
    expect(formatTime(3725)).toBe('1:02:05')
    expect(formatTime(36000)).toBe('10:00:00')
  })

  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('—')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
  })
})

describe('playable location', () => {
  it('uses the export path for a moved track', () => {
    expect(
      playablePath({ path: '/music/a.mp3', moved: true, exportedPath: '/usb/a.mp3' })
    ).toBe('/usb/a.mp3')
  })

  it('uses the library path otherwise', () => {
    expect(playablePath({ path: '/music/a.mp3' })).toBe('/music/a.mp3')
    expect(playablePath({ path: '/music/a.mp3', moved: true })).toBe('/music/a.mp3')
    expect(playablePath({ path: '/music/a.mp3', exportedPath: '/usb/a.mp3' })).toBe('/music/a.mp3')
  })
})

describe('cover art and paths', () => {
  it('derives a stable cover style from a seed', () => {
    expect(coverStyle('Night Drive')).toEqual(coverStyle('Night Drive'))
    expect(coverStyle('Night Drive')).not.toEqual(coverStyle('Deep Focus'))
    expect(['rings', 'bars', 'grid']).toContain(coverStyle('Night Drive').pattern)
  })

  it('shortens long destination paths for compact labels', () => {
    expect(tailPath('/home/user/Sorted/Road Trip')).toBe('Sorted/Road Trip')
    expect(tailPath('C:\\Music\\Road Trip')).toBe('Music/Road Trip')
    expect(tailPath('/only')).toBe('only')
  })
})

describe('shuffleArray', () => {
  it('returns a permutation without mutating the input', () => {
    const input = [0, 1, 2, 3, 4, 5]
    const out = shuffleArray(input)
    expect(out).toHaveLength(input.length)
    expect([...out].sort((a, b) => a - b)).toEqual(input)
    expect(input).toEqual([0, 1, 2, 3, 4, 5])
  })
})
