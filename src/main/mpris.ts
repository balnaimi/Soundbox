import { createRequire } from 'module'
import type { BrowserWindow } from 'electron'

const require = createRequire(import.meta.url)

let win: BrowserWindow | null = null
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let player: any = null
let started = false

export function initMpris(window: BrowserWindow): void {
  win = window
  if (started) return
  started = true
  try {
    const MprisPlayer = require('mpris-service')
    player = MprisPlayer({
      name: 'soundbox',
      identity: 'Soundbox',
      supportedUriSchemes: ['file'],
      supportedMimeTypes: ['audio/mpeg', 'audio/flac', 'audio/ogg', 'audio/wav', 'audio/mp4'],
      supportedInterfaces: ['player']
    })
    player.playbackStatus = 'Stopped'
    player.canControl = true
    player.canPlay = true
    player.canPause = true
    player.canGoNext = true
    player.canGoPrevious = true
    player.on('playpause', () => send('toggle'))
    player.on('play', () => send('play'))
    player.on('pause', () => send('pause'))
    player.on('next', () => send('next'))
    player.on('previous', () => send('prev'))
    player.on('stop', () => send('stop'))
  } catch {
    player = null
  }
}

function send(action: string): void {
  if (win && !win.isDestroyed()) win.webContents.send('mpris:command', action)
}

export function updateMpris(info: {
  title: string
  artist: string
  lengthSeconds: number
  playing: boolean
}): void {
  if (!player) return
  try {
    player.metadata = {
      'mpris:trackid': player.objectPath('track/0'),
      'mpris:length': Math.round(info.lengthSeconds * 1000000),
      'mpris:artUrl': '',
      'xesam:title': info.title,
      'xesam:artist': [info.artist || 'Unknown']
    }
    player.playbackStatus = info.playing ? 'Playing' : 'Paused'
    player.canGoNext = true
    player.canGoPrevious = true
  } catch {
    // MPRIS is best-effort desktop integration.
  }
}
