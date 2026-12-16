import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const workdirs: string[] = []

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'soundbox-release-notes-'))
  workdirs.push(dir)
  writeFileSync(
    join(dir, 'CHANGELOG.md'),
    [
      '# Changelog',
      '',
      '## [Unreleased]',
      '',
      '## [0.2.0] - 2026-01-02',
      '',
      '### Added',
      '',
      '- A useful feature.',
      '',
      '## Versioning policy',
      '',
      'This should not be part of a release body.',
      ''
    ].join('\n')
  )
  return dir
}

afterEach(() => {
  for (const dir of workdirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('release notes script', () => {
  it('turns the matching changelog section into a release body', () => {
    const dir = fixture()
    execFileSync(process.execPath, [resolve(process.cwd(), 'scripts/release-notes.mjs'), 'v0.2.0'], {
      cwd: dir
    })
    const notes = readFileSync(join(dir, 'release-notes.md'), 'utf8')
    expect(notes).toContain('### Added')
    expect(notes).toContain('- A useful feature.')
    expect(notes).not.toContain('Versioning policy')
    expect(notes).toContain('blob/main/CHANGELOG.md')
  })

  it('fails when the tag has no changelog section', () => {
    const dir = fixture()
    expect(() =>
      execFileSync(process.execPath, [resolve(process.cwd(), 'scripts/release-notes.mjs'), 'v9.9.9'], {
        cwd: dir,
        stdio: 'pipe'
      })
    ).toThrow()
  })
})
