// Render the transparent Soundbox mark into every icon size the desktop needs.
// Source of truth: build/icon.svg. Run with `npm run icons`.
import { Resvg } from '@resvg/resvg-js'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const svg = readFileSync(join(root, 'build', 'icon.svg'), 'utf8')

const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
const iconsDir = join(root, 'build', 'icons')
mkdirSync(iconsDir, { recursive: true })

for (const size of sizes) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    background: 'rgba(0, 0, 0, 0)'
  })
  const png = resvg.render().asPng()
  writeFileSync(join(iconsDir, `${size}x${size}.png`), png)
  process.stdout.write(`rendered ${size}x${size}\n`)
}

const mainIcon = new Resvg(svg, {
  fitTo: { mode: 'width', value: 512 },
  background: 'rgba(0, 0, 0, 0)'
}).render().asPng()
writeFileSync(join(root, 'build', 'icon.png'), mainIcon)

// The renderer and the public website display the same mark.
for (const target of [
  'src/renderer/src/assets/logo.svg',
  'src/renderer/public/logo.svg',
  'docs/assets/logo.svg'
]) {
  const file = join(root, target)
  mkdirSync(dirname(file), { recursive: true })
  copyFileSync(join(root, 'build', 'icon.svg'), file)
}

console.log('Icons rendered into build/icons.')
