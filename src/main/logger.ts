import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'fs'
import path from 'path'
import { getDataDir } from './paths'

/**
 * A deliberately small file log.
 *
 * A packaged app has no visible console, so without this a user report is just
 * "it did not work". Writes are synchronous and never throw: the last line
 * before a crash is the most valuable one, so it must reach the disk.
 */

const MAX_BYTES = 1024 * 1024
const LOG_DIR = 'logs'
const LOG_FILE = 'soundbox.log'

function logDir(): string {
  return path.join(getDataDir(), LOG_DIR)
}

/**
 * The file the next line goes to, rotating first when the current one has
 * grown past the limit. One generation of history is enough to see what
 * happened before a crash.
 */
function ensureLogFile(): string | null {
  try {
    const dir = logDir()
    mkdirSync(dir, { recursive: true })
    const file = path.join(dir, LOG_FILE)
    if (existsSync(file) && statSync(file).size > MAX_BYTES) {
      renameSync(file, file + '.1')
    }
    return file
  } catch {
    return null
  }
}

export function getLogFilePath(): string {
  return path.join(logDir(), LOG_FILE)
}

function format(value: unknown): string {
  if (value instanceof Error) {
    return `${value.name}: ${value.message}${value.stack ? `\n${value.stack}` : ''}`
  }
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function logLine(level: 'info' | 'warn' | 'error', scope: string, ...parts: unknown[]): void {
  const file = ensureLogFile()
  const stamp = new Date().toISOString()
  const message = parts.map(format).join(' ')
  const line = `${stamp} [${level.toUpperCase()}] ${scope}: ${message}\n`
  if (level === 'error') console.error(line.trimEnd())
  else if (level === 'warn') console.warn(line.trimEnd())
  else console.log(line.trimEnd())
  if (!file) return
  try {
    appendFileSync(file, line, 'utf8')
  } catch {
    // Logging must never be the reason something fails.
  }
}

export const log = {
  info: (scope: string, ...parts: unknown[]): void => logLine('info', scope, ...parts),
  warn: (scope: string, ...parts: unknown[]): void => logLine('warn', scope, ...parts),
  error: (scope: string, ...parts: unknown[]): void => logLine('error', scope, ...parts)
}
