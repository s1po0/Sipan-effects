/**
 * Generate every Android launcher/splash PNG from public/icon.svg with sharp.
 * Run after `npx cap add android` (and whenever the icon changes):
 *   node scripts/generate-android-icons.mjs
 */
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RES = path.join(ROOT, 'android/app/src/main/res')
const iconSvg = fs.readFileSync(path.join(ROOT, 'public/icon.svg'))

// Transparent foreground glyph (white mountain + sun + play) for adaptive icons.
const glyphSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <path d="M70 402 L192 192 L272 302 L332 222 L442 402 Z" fill="#ffffff"/>
  <circle cx="362" cy="148" r="44" fill="#FFD166"/>
  <path d="M228 198 L284 258 L228 318 Z" fill="#17101F"/>
</svg>`)

const LEGACY = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }
const ADAPTIVE = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 }

for (const [density, size] of Object.entries(LEGACY)) {
  const dir = path.join(RES, `mipmap-${density}`)
  fs.mkdirSync(dir, { recursive: true })
  const png = await sharp(iconSvg).resize(size, size).png().toBuffer()
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), png)
  fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), png)
  console.log(`mipmap-${density} ic_launcher ${size}px`)
}

for (const [density, size] of Object.entries(ADAPTIVE)) {
  const dir = path.join(RES, `mipmap-${density}`)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), await sharp(glyphSvg).resize(size, size).png().toBuffer())
  console.log(`mipmap-${density} ic_launcher_foreground ${size}px`)
}

// Splash screens: plum background with the icon centred, at each existing size.
if (fs.existsSync(RES)) {
  for (const entry of fs.readdirSync(RES, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('drawable')) continue
    const file = path.join(RES, entry.name, 'splash.png')
    if (!fs.existsSync(file)) continue
    const meta = await sharp(file).metadata()
    const { width: w, height: h } = meta
    if (!w || !h) continue
    const iconSize = Math.round(Math.min(w, h) * 0.42)
    const icon = await sharp(iconSvg).resize(iconSize, iconSize).png().toBuffer()
    await sharp({ create: { width: w, height: h, channels: 4, background: '#0B0714' } })
      .composite([{ input: icon, left: Math.round((w - iconSize) / 2), top: Math.round((h - iconSize) / 2) }])
      .png()
      .toFile(file)
    console.log(`${entry.name}/splash.png ${w}x${h}`)
  }
}
console.log('Android icons generated ✔')
