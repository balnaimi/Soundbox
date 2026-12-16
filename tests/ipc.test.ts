import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'

function channels(src: string, call: RegExp): Set<string> {
  const out = new Set<string>()
  for (const match of src.matchAll(call)) out.add(match[1])
  return out
}

function mainSources(dir: string): string {
  let out = ''
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) out += mainSources(path)
    else if (/\.tsx?$/.test(path)) out += readFileSync(path, 'utf8')
  }
  return out
}

describe('IPC contract', () => {
  const preload = readFileSync(resolve(process.cwd(), 'src/preload/index.ts'), 'utf8')
  const mainDir = resolve(process.cwd(), 'src/main')
  const ipc = readFileSync(join(mainDir, 'ipc.ts'), 'utf8')
  const main = mainSources(mainDir)

  const invoked = channels(preload, /ipcRenderer\.invoke\(\s*['"]([\w:.-]+)['"]/g)
  const handled = channels(ipc, /ipcMain\.handle\(\s*['"]([\w:.-]+)['"]/g)
  const listened = channels(preload, /ipcRenderer\.on\(\s*['"]([\w:.-]+)['"]/g)
  const sent = channels(main, /\.send\(\s*['"]([\w:.-]+)['"]/g)

  it('every invoked channel is handled in main', () => {
    expect([...invoked].filter((channel) => !handled.has(channel))).toEqual([])
  })

  it('every handled channel is invoked from preload', () => {
    expect([...handled].filter((channel) => !invoked.has(channel))).toEqual([])
  })

  it('every listened event is sent from main, and vice versa', () => {
    expect([...listened].filter((channel) => !sent.has(channel))).toEqual([])
    expect([...sent].filter((channel) => !listened.has(channel))).toEqual([])
  })

  it('has a sensible number of channels', () => {
    expect(handled.size).toBeGreaterThan(15)
  })
})
