// Build the GitHub release body from the matching CHANGELOG.md section.
//
// Usage: node scripts/release-notes.mjs v1.0.0

import { readFileSync, writeFileSync } from 'node:fs'

const ref = process.argv[2] || process.env.GITHUB_REF_NAME || ''
const version = ref.replace(/^v/i, '')
if (!version) {
  console.error('No release tag supplied. Pass a tag such as v1.0.0.')
  process.exit(1)
}

const changelog = readFileSync('CHANGELOG.md', 'utf8')
const marker = `## [${version}]`
const start = changelog.indexOf(marker)
if (start < 0) {
  console.error(`CHANGELOG.md has no "## [${version}]" section.`)
  process.exit(1)
}

const rest = changelog.slice(start)
const nextHeading = rest.indexOf('\n## ', marker.length)
const section = (nextHeading === -1 ? rest : rest.slice(0, nextHeading)).trim()
const body = section.replace(/^## \[[^\]]+\][^\n]*\n+/, '').trim()

if (!body) {
  console.error(`The "## [${version}]" section in CHANGELOG.md is empty.`)
  process.exit(1)
}

const notes = [
  body,
  '',
  '**Full changelog:** https://github.com/balnaimi/Soundbox/blob/main/CHANGELOG.md',
  '',
  '**Website:** https://balnaimi.github.io/Soundbox/',
  ''
].join('\n')

writeFileSync('release-notes.md', notes)
console.log(`Wrote release-notes.md for ${version}`)
