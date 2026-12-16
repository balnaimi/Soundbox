// Bump the version, move the changelog entry, commit, tag, and push.
// Pushing the tag starts the Release workflow, which builds the AppImage and
// publishes the GitHub release.
//
// Usage: node scripts/release.mjs [patch|minor|major] [--no-push]

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
const bump = args.find((arg) => ['major', 'minor', 'patch'].includes(arg)) || 'patch'
const noPush = args.includes('--no-push')

function nextVersion(current, type) {
  const parts = String(current)
    .replace(/^v/i, '')
    .split('.')
    .map((part) => Number.parseInt(part, 10))
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null
  if (type === 'major') return `${parts[0] + 1}.0.0`
  if (type === 'minor') return `${parts[0]}.${parts[1] + 1}.0`
  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`
}

function run(command, commandArgs) {
  execFileSync(command, commandArgs, { stdio: 'inherit' })
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const current = pkg.version
const next = nextVersion(current, bump)
if (!next) {
  console.error(`Cannot bump invalid version "${current}"`)
  process.exit(1)
}

pkg.version = next
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')

const lockExists = existsSync('package-lock.json')
if (lockExists) {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  lock.version = next
  if (lock.packages && lock.packages['']) lock.packages[''].version = next
  writeFileSync('package-lock.json', JSON.stringify(lock, null, 2) + '\n')
}

const changelog = readFileSync('CHANGELOG.md', 'utf8')
const marker = '## [Unreleased]'
const markerIndex = changelog.indexOf(marker)
if (markerIndex < 0) {
  console.error('CHANGELOG.md is missing a "## [Unreleased]" section.')
  process.exit(1)
}

const afterMarker = changelog.slice(markerIndex + marker.length)
const nextHeading = afterMarker.search(/\n## \[/)
const body = (nextHeading === -1 ? afterMarker : afterMarker.slice(0, nextHeading)).trim()
const tail = nextHeading === -1 ? '' : afterMarker.slice(nextHeading + 1)
const today = new Date().toISOString().slice(0, 10)
const head = changelog.slice(0, markerIndex)
const nextSection = `${marker}\n\n## [${next}] - ${today}\n\n${body ? `${body}\n\n` : ''}`
writeFileSync('CHANGELOG.md', head + nextSection + tail)

const files = ['package.json', 'CHANGELOG.md']
if (lockExists) files.push('package-lock.json')
run('git', ['add', ...files])
run('git', ['commit', '-m', `chore(release): v${next}`])
run('git', ['tag', `v${next}`])

console.log(`\nBumped ${current} to ${next} and tagged v${next}.`)

if (!noPush) {
  try {
    run('git', ['push', 'origin', 'HEAD'])
    run('git', ['push', 'origin', `v${next}`])
    console.log('Pushed the branch and tag. The Release workflow will build the AppImage.')
  } catch {
    console.error('Push failed. Push the branch and tag manually when ready.')
    process.exitCode = 1
  }
}
