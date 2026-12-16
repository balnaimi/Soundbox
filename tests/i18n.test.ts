import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import ar from '../src/shared/locales/ar.json'
import en from '../src/shared/locales/en.json'

function flatten(obj: Record<string, unknown>, prefix = ''): Set<string> {
  const out = new Set<string>()
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object') {
      for (const child of flatten(value as Record<string, unknown>, path)) out.add(child)
    } else {
      out.add(path)
    }
  }
  return out
}

function walk(dir: string, extensions = /\.(tsx?|json)$/): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) out.push(...walk(path, extensions))
    else if (extensions.test(path)) out.push(path)
  }
  return out
}

function usedKeys(root: string, pattern: RegExp): Set<string> {
  const used = new Set<string>()
  for (const file of walk(resolve(process.cwd(), root))) {
    if (!/\.(tsx?|jsx?)$/.test(file)) continue
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(pattern)) used.add(match[1])
  }
  return used
}

const rendererUsed = usedKeys('src/renderer/src', /\bt\(\s*['"]([\w.]+)['"]/g)
const mainUsed = usedKeys('src/main', /\b(?:mt|t)\(\s*['"]([\w.]+)['"]/g)
const used = new Set([...rendererUsed, ...mainUsed])

describe('localization files', () => {
  const arKeys = flatten(ar as Record<string, unknown>)
  const enKeys = flatten(en as Record<string, unknown>)

  it('English and Arabic have exactly the same keys', () => {
    expect([...arKeys].sort()).toEqual([...enKeys].sort())
  })

  it('every key used in the renderer and main process exists in both languages', () => {
    expect([...used].filter((key) => !enKeys.has(key))).toEqual([])
    expect([...used].filter((key) => !arKeys.has(key))).toEqual([])
  })

  it('keeps Arabic copy out of code and non-Arabic locale files', () => {
    const arabic = /[\u0600-\u06FF]/
    const allowed = new Set([
      resolve(process.cwd(), 'src/shared/locales/ar.json')
    ])
    const offending = walk(resolve(process.cwd(), 'src'), /\.(tsx?|json)$/)
      .filter((file) => !allowed.has(resolve(file)))
      .filter((file) => arabic.test(readFileSync(file, 'utf8')))
      .map((file) => file.replace(process.cwd() + '/', ''))
    expect(offending).toEqual([])
  })
})
