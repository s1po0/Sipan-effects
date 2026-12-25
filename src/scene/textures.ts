import * as THREE from 'three'

let kilim: THREE.CanvasTexture | null = null
const stoneCache = new Map<string, THREE.CanvasTexture>()

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Kurdish kilim woven border: diamond medallions, zigzags, ochre / madder red / ivory / indigo. */
export function kilimTexture(): THREE.CanvasTexture {
  if (kilim) return kilim
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#241a1c'
  ctx.fillRect(0, 0, 1024, 128)

  const palette = ['#9e2230', '#d6a141', '#efe5d2', '#1f3552', '#c45d2c']
  // Outer & inner guard stripes
  ctx.fillStyle = '#d6a141'
  ctx.fillRect(0, 0, 1024, 7)
  ctx.fillRect(0, 121, 1024, 7)
  ctx.fillStyle = '#9e2230'
  ctx.fillRect(0, 9, 1024, 8)
  ctx.fillRect(0, 111, 1024, 8)

  // Zigzag band
  ctx.strokeStyle = '#efe5d2'
  ctx.lineWidth = 3
  for (const y of [22, 106]) {
    ctx.beginPath()
    for (let x = 0; x <= 1024; x += 16) {
      ctx.lineTo(x, y + (Math.floor(x / 16) % 2 ? 4 : -4))
    }
    ctx.stroke()
  }

  // Central kilim diamond medallions
  const step = 128
  for (let i = 0; i < 8; i++) {
    const cx = i * step + step / 2
    const cy = 64
    const drawDiamond = (r: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(cx, cy - r)
      ctx.lineTo(cx + r * 1.1, cy)
      ctx.lineTo(cx, cy + r)
      ctx.lineTo(cx - r * 1.1, cy)
      ctx.closePath()
      ctx.fill()
    }
    drawDiamond(38, palette[i % palette.length])
    drawDiamond(27, '#241a1c')
    drawDiamond(20, palette[(i + 2) % palette.length])
    drawDiamond(10, '#efe5d2')
    // Small corner hooks
    ctx.fillStyle = '#d6a141'
    for (const dx of [-56, 56]) {
      ctx.fillRect(cx + dx - 3, cy - 5, 6, 10)
    }
  }
  // Woven weft texture
  const rand = seeded(77)
  ctx.globalAlpha = 0.08
  for (let y = 0; y < 128; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000'
    ctx.fillRect(0, y, 1024, 1)
  }
  ctx.globalAlpha = 1

  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  kilim = tex
  return tex
}

/** Hanging Kurdish kilim rug: vertical diamond medallions, woven guard stripes and fringe. */
export function kilimRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#2a1b1d'
  ctx.fillRect(0, 0, 256, 512)
  const palette = ['#a82432', '#d6a141', '#ece0c8', '#233b58', '#c45d2c']
  // Guard stripes
  for (const x of [10, 20, 236, 246]) {
    ctx.fillStyle = x % 20 === 0 ? '#d6a141' : '#9e2230'
    ctx.fillRect(x, 0, 6, 470)
  }
  // Zigzag borders
  ctx.strokeStyle = '#efe5d2'
  ctx.lineWidth = 3
  for (const x of [36, 220]) {
    ctx.beginPath()
    for (let y = 0; y <= 470; y += 16) ctx.lineTo(x + (Math.floor(y / 16) % 2 ? 5 : -5), y)
    ctx.stroke()
  }
  // Stacked kilim medallions
  for (let i = 0; i < 4; i++) {
    const cy = 66 + i * 112
    const cx = 128
    const diamond = (r: number, color: string) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(cx, cy - r)
      ctx.lineTo(cx + r * 0.8, cy)
      ctx.lineTo(cx, cy + r)
      ctx.lineTo(cx - r * 0.8, cy)
      ctx.closePath()
      ctx.fill()
    }
    diamond(46, palette[(i + 1) % palette.length])
    diamond(34, '#241a1c')
    diamond(24, palette[(i + 3) % palette.length])
    diamond(12, '#efe5d2')
    ctx.fillStyle = '#d6a141'
    ctx.fillRect(56, cy - 4, 10, 8)
    ctx.fillRect(190, cy - 4, 10, 8)
  }
  // Fringe
  ctx.fillStyle = '#e7d5b5'
  for (let x = 8; x < 248; x += 8) ctx.fillRect(x, 470, 3, 42)
  const rand = seeded(91)
  ctx.globalAlpha = 0.08
  for (let y = 0; y < 512; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000'
    ctx.fillRect(0, y, 256, 1)
  }
  ctx.globalAlpha = 1
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Carved stone surface with fine grain and chisel marks. */
export function stoneTexture(key: string, base: string, vein: string, seed = 1): THREE.CanvasTexture {
  const hit = stoneCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 256, 256)
  const rand = seeded(seed)
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 256
    const y = rand() * 256
    const r = 0.5 + rand() * 2.6
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = vein
  ctx.globalAlpha = 0.16
  ctx.lineWidth = 1.4
  for (let i = 0; i < 7; i++) {
    ctx.beginPath()
    let x = rand() * 256
    let y = rand() * 256
    ctx.moveTo(x, y)
    for (let j = 0; j < 5; j++) {
      x += (rand() - 0.5) * 70
      y += (rand() - 0.5) * 70
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  // Chiselled inner border
  ctx.strokeStyle = 'rgba(0,0,0,0.16)'
  ctx.lineWidth = 4
  ctx.strokeRect(6, 6, 244, 244)
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 2
  ctx.strokeRect(10, 10, 236, 236)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  stoneCache.set(key, tex)
  return tex
}
