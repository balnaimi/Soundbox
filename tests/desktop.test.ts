import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(resolve(process.cwd(), file), 'utf8')

describe('desktop-only application', () => {
  it('ships as a Linux AppImage and enforces a desktop window size', () => {
    const builder = read('electron-builder.yml')
    const main = read('src/main/index.ts')

    expect(builder).toMatch(/linux:\s*\n\s*target:\s*\n\s*- AppImage/)
    expect(builder).not.toMatch(/\b(?:android|ios)\b/i)
    expect(main).toMatch(/const MIN_WIDTH = 1080/)
    expect(main).toMatch(/const MIN_HEIGHT = 700/)
    expect(main).toContain('minWidth: MIN_WIDTH')
    expect(main).toContain('minHeight: MIN_HEIGHT')
  })

  it('has no mobile viewport or mobile-sized layout rules', () => {
    expect(read('src/renderer/index.html')).not.toMatch(/name=["']viewport["']/i)

    const css = read('src/renderer/src/styles/app.css')
    const breakpoints = Array.from(
      css.matchAll(/@media\s*\(max-width:\s*(\d+)px\)/g),
      (match) => Number(match[1])
    )
    expect(breakpoints.length).toBeGreaterThan(0)
    expect(breakpoints.every((width) => width >= 1080)).toBe(true)
  })
})
