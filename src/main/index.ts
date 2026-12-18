import { app, shell, BrowserWindow, Menu, globalShortcut, screen, nativeTheme } from 'electron'
import path from 'path'
import { initBackend } from './ipc'
import { setDataDir } from './paths'
import { setMainLanguage } from './i18n'
import {
  loadSettings,
  loadWindowBounds,
  saveWindowBoundsSync,
  type WindowBounds
} from './store'
import { initMpris } from './mpris'
import { getLogFilePath, log } from './logger'
import { registerAssetProtocol, registerAssetScheme } from './covers'

const LIGHT_BACKGROUND = '#f4f1e9'
const DARK_BACKGROUND = '#0b0e11'
const WIDTH = 1360
const HEIGHT = 860
const MIN_WIDTH = 1080
const MIN_HEIGHT = 700

registerAssetScheme()

function windowBackground(): string {
  return nativeTheme.shouldUseDarkColors ? DARK_BACKGROUND : LIGHT_BACKGROUND
}

/**
 * Keep the restored window on a currently connected display, and never let a
 * saved size exceed every available screen.
 */
function safeBounds(bounds: WindowBounds | null): {
  x?: number
  y?: number
  width: number
  height: number
} {
  const displays = screen.getAllDisplays()
  const maxWidth = Math.max(WIDTH, ...displays.map((d) => d.workArea.width))
  const maxHeight = Math.max(HEIGHT, ...displays.map((d) => d.workArea.height))
  const width = Math.min(Math.max(bounds?.width ?? WIDTH, WIDTH), maxWidth)
  const height = Math.min(Math.max(bounds?.height ?? HEIGHT, HEIGHT), maxHeight)
  const x = bounds?.x
  const y = bounds?.y
  if (typeof x === 'number' && typeof y === 'number') {
    const area = displays
      .map((d) => d.workArea)
      .find((a) => x < a.x + a.width && x + width > a.x && y < a.y + a.height && y + height > a.y)
    if (area) {
      return {
        x: Math.min(Math.max(x, area.x), area.x + area.width - width),
        y: Math.min(Math.max(y, area.y), area.y + area.height - height),
        width,
        height
      }
    }
  }
  return { width, height }
}

/** Record failures that would otherwise leave a dead window and nothing to report. */
function installCrashHandlers(): void {
  process.on('uncaughtException', (error) => {
    log.error('main', 'uncaught exception', error)
  })
  process.on('unhandledRejection', (reason) => {
    log.error('main', 'unhandled rejection', reason)
  })
  app.on('render-process-gone', (_event, _contents, details) => {
    log.error('renderer', 'process gone', details)
  })
  app.on('child-process-gone', (_event, details) => {
    log.error('main', 'child process gone', details)
  })
}

function createWindow(bounds: WindowBounds | null): void {
  const icon = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.png')
    : path.join(__dirname, '../../build/icon.png')

  const { x, y, width, height } = safeBounds(bounds)

  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    autoHideMenuBar: true,
    title: 'Soundbox',
    icon,
    show: false,
    backgroundColor: windowBackground(),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.on('did-fail-load', (_e, code, description, url) => {
    log.error('renderer', `failed to load ${url} (${code} ${description})`)
  })
  win.webContents.on('console-message', (details) => {
    if (details.level === 'error') {
      log.error('renderer-console', `${details.message} (${details.sourceId}:${details.lineNumber})`)
    } else if (details.level === 'warning') {
      log.warn('renderer-console', `${details.message} (${details.sourceId}:${details.lineNumber})`)
    }
  })

  win.on('close', () => {
    const b = win.getNormalBounds()
    saveWindowBoundsSync({ x: b.x, y: b.y, width: b.width, height: b.height })
  })

  win.webContents.setWindowOpenHandler((details) => {
    // Only ever hand an http(s) link to the desktop.
    if (/^https?:\/\//i.test(details.url)) {
      void shell.openExternal(details.url).catch(() => {})
    }
    return { action: 'deny' }
  })

  registerMediaKeys()
  initMpris(win)

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

/**
 * Register the media keys once and route them to whichever window is focused,
 * so a window that was closed and reopened does not leave the shortcut pointing
 * at a destroyed window.
 */
function registerMediaKeys(): void {
  const send = (action: string) => (): void => {
    const target = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (!target || target.isDestroyed()) return
    target.webContents.send('media:key', action)
  }
  for (const [accelerator, action] of [
    ['MediaPlayPause', 'toggle'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev']
  ] as const) {
    if (!globalShortcut.register(accelerator, send(action))) {
      console.warn(`[media-keys] could not register ${accelerator}`)
    }
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    if (process.platform === 'win32') app.setAppUserModelId('com.balnaimi.soundbox')
    setDataDir(app.getPath('userData'))
    registerAssetProtocol()
    installCrashHandlers()
    log.info('app', `soundbox ${app.getVersion()} starting`, {
      platform: `${process.platform} ${process.arch}`,
      electron: process.versions.electron,
      node: process.versions.node,
      chrome: process.versions.chrome,
      userData: app.getPath('userData'),
      logFile: getLogFilePath()
    })

    const settings = await loadSettings()
    nativeTheme.themeSource = settings.theme
    setMainLanguage(settings.language)
    initBackend()

    const bounds = await loadWindowBounds()
    createWindow(bounds)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void loadWindowBounds().then((b) => createWindow(b))
      }
    })
  })

  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
