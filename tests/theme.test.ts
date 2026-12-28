import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(resolve(process.cwd(), file), 'utf8')

function themeTokens(block: string): Record<string, string> {
  const tokens: Record<string, string> = {}
  for (const match of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,8});/g)) {
    tokens[match[1]] = match[2]
  }
  return tokens
}

function luminance(hex: string): number {
  const value = hex.replace('#', '')
  const expanded =
    value.length === 3
      ? value
          .split('')
          .map((part) => part + part)
          .join('')
      : value
  const channels = [0, 2, 4].map((index) => {
    const channel = parseInt(expanded.slice(index, index + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background))
  const darker = Math.min(luminance(foreground), luminance(background))
  return (lighter + 0.05) / (darker + 0.05)
}

function rule(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return css.match(new RegExp(`\\n${escaped}\\s*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? ''
}

describe('theme text contrast', () => {
  const css = read('src/renderer/src/styles/theme.css')
  const light = themeTokens(css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? '')
  const dark = themeTokens(css.match(/:root\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}/)?.[1] ?? '')

  const pairs: Array<[string, string]> = [
    ['ink', 'bg'],
    ['ink-2', 'bg'],
    ['ink-3', 'bg'],
    ['ink-3', 'surface'],
    ['ink-3', 'surface-2'],
    ['ink-3', 'surface-3'],
    ['ink-3', 'accent-soft'],
    ['bg', 'ink'],
    ['accent-ink', 'accent'],
    ['accent-ink', 'accent-strong'],
    ['on-danger', 'danger'],
    ['danger', 'danger-soft']
  ]

  it.each([
    ['light', light],
    ['dark', dark]
  ])('keeps readable text pairs in the %s theme', (_name, tokens) => {
    for (const [foreground, background] of pairs) {
      expect(tokens[foreground], `missing token --${foreground}`).toBeDefined()
      expect(tokens[background], `missing token --${background}`).toBeDefined()
      expect(
        contrast(tokens[foreground], tokens[background]),
        `--${foreground} on --${background}`
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps toast actions on an accessible token pair', () => {
    const app = read('src/renderer/src/styles/app.css')
    const toast = rule(app, '.toast')
    const action = rule(app, '.toast-action')
    const icon = rule(app, '.toast-icon')

    expect(toast).toContain('background: var(--ink)')
    expect(toast).toContain('color: var(--bg)')
    expect(icon).toContain('color: var(--bg)')
    expect(action).toContain('background: var(--accent)')
    expect(action).toContain('color: var(--accent-ink)')
    expect(rule(app, '.btn--danger')).toContain('color: var(--on-danger)')
    expect(rule(app, '.toast--error')).toContain('color: var(--on-danger)')
    expect(rule(app, '.toast--error .toast-icon')).toContain('color: var(--on-danger)')
    expect(rule(app, '.toast--error .toast-action')).toContain(
      'background: var(--on-danger)'
    )
    expect(rule(app, '.toast--error .toast-action')).toContain('color: var(--danger)')
  })
})
