import { readFileSync, readdirSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import ar from '../docs/assets/i18n/ar.json'
import en from '../docs/assets/i18n/en.json'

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

function walk(dir: string, extensions: RegExp): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) out.push(...walk(path, extensions))
    else if (extensions.test(path)) out.push(path)
  }
  return out
}

const docs = resolve(process.cwd(), 'docs')
const html = readFileSync(join(docs, 'index.html'), 'utf8')
const enKeys = flatten(en as Record<string, unknown>)
const arKeys = flatten(ar as Record<string, unknown>)

function usedSiteKeys(): Set<string> {
  const keys = new Set<string>()
  for (const attribute of ['data-i18n', 'data-i18n-aria-label', 'data-i18n-alt']) {
    const pattern = new RegExp(`${attribute}="([^"]+)"`, 'g')
    for (const match of html.matchAll(pattern)) keys.add(match[1])
  }
  // The copy button and release label are filled by app.js.
  for (const key of ['install.copy', 'install.copied', 'install.version', 'install.versionUnknown']) {
    keys.add(key)
  }
  return keys
}

describe('GitHub Pages site', () => {
  it('defaults to English and left-to-right', () => {
    expect(html).toMatch(/<html lang="en" dir="ltr">/)
    expect(html).toContain('<title>Soundbox — your music, filed your way</title>')
  })

  it('has matching English and Arabic dictionaries', () => {
    expect([...enKeys].sort()).toEqual([...arKeys].sort())
  })

  it('defines every translation used by the page', () => {
    const used = [...usedSiteKeys()]
    expect(used.filter((key) => !enKeys.has(key))).toEqual([])
    expect(used.filter((key) => !arKeys.has(key))).toEqual([])
  })

  it('keeps Arabic copy out of every site file except its Arabic dictionary', () => {
    const arabic = /[\u0600-\u06FF]/
    const allowed = new Set([resolve(docs, 'assets/i18n/ar.json')])
    const offending = walk(docs, /\.(html|css|js|json|txt|xml)$/)
      .filter((file) => !allowed.has(resolve(file)))
      .filter((file) => arabic.test(readFileSync(file, 'utf8')))
      .map((file) => file.replace(process.cwd() + '/', ''))
    expect(offending).toEqual([])
  })
})
