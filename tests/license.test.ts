import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(resolve(process.cwd(), file), 'utf8')

describe('license metadata', () => {
  it('declares GPL-3.0-or-later in package and lock files', () => {
    const pkg = JSON.parse(read('package.json')) as { license?: string }
    const lock = JSON.parse(read('package-lock.json')) as {
      packages?: Record<string, { license?: string }>
    }
    expect(pkg.license).toBe('GPL-3.0-or-later')
    expect(lock.packages?.['']?.license).toBe('GPL-3.0-or-later')
  })

  it('ships the GPLv3 text and keeps the original MIT notice', () => {
    const license = read('LICENSE')
    expect(license).toContain('GNU GENERAL PUBLIC LICENSE')
    expect(license).toContain('Version 3, 29 June 2007')
    const notice = read('NOTICE')
    expect(notice).toContain('(at your option) any later version')
    expect(notice).toContain('SPDX-License-Identifier: GPL-3.0-or-later')

    const notices = read('THIRD_PARTY_NOTICES.md')
    expect(notices).toContain('GPL-3.0-or-later')
    expect(notices).toContain('MIT License')
    expect(notices).toContain('Copyright (c) 2026 debe')
  })

  it('keeps package, app, website, and README labels in sync', () => {
    const appEn = JSON.parse(read('src/shared/locales/en.json'))
    const appAr = JSON.parse(read('src/shared/locales/ar.json'))
    const siteEn = JSON.parse(read('docs/assets/i18n/en.json'))
    const siteAr = JSON.parse(read('docs/assets/i18n/ar.json'))
    const builder = read('electron-builder.yml')

    expect(appEn.settings.license).toContain('GPL-3.0-or-later')
    expect(appAr.settings.license).toContain('GPL-3.0-or-later')
    expect(siteEn.hero.meta).toContain('GPL-3.0-or-later')
    expect(siteEn.install.fact3).toContain('GPL-3.0-or-later')
    expect(siteEn.footer.license).toContain('GPL-3.0-or-later')
    expect(siteAr.hero.meta).toContain('GPL-3.0-or-later')
    expect(siteAr.install.fact3).toContain('GPL-3.0-or-later')
    expect(siteAr.footer.license).toContain('GPL-3.0-or-later')
    expect(read('README.md')).toContain('GPL-3.0-or-later')
    expect(builder).toContain('from: LICENSE')
    expect(builder).toContain('from: NOTICE')
    expect(builder).toContain('from: THIRD_PARTY_NOTICES.md')
  })
})
