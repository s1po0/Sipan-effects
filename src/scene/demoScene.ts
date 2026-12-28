import type { DemoScene } from '../types'

/** Animated Kurdish landscapes drawn live on canvas — the bundled demo footage
 *  (also used for export rendering, so no video files are shipped). */

interface SkySpec { sky: [string, string, string]; sun: string; moon: boolean; stars: number; mFar: string; mMid: string; mNear: string; ground: string }

const SKIES: Record<DemoScene, SkySpec> = {
  'zagros-dawn': { sky: ['#f9a8d4', '#fdba74', '#312e81'], sun: '#fff3d6', moon: false, stars: 24, mFar: '#7c5cbf', mMid: '#4c3485', mNear: '#241040', ground: '#170a2b' },
  'zagros-sunset': { sky: ['#7c2d52', '#fb923c', '#1e1b4b'], sun: '#ffd9a0', moon: false, stars: 40, mFar: '#8a3b63', mMid: '#4a1e4d', mNear: '#220a33', ground: '#150622' },
  'zagros-night': { sky: ['#0c0a2e', '#4338ca', '#0f172a'], sun: '#e0e7ff', moon: true, stars: 170, mFar: '#3730a3', mMid: '#1e1b4b', mNear: '#0b0620', ground: '#070314' },
  'erbil-skyline': { sky: ['#38bdf8', '#fda4af', '#312e81'], sun: '#fff7ed', moon: false, stars: 8, mFar: '#7c6cc9', mMid: '#46337d', mNear: '#1d1140', ground: '#120826' },
}

function ridge(ctx: CanvasRenderingContext2D, w: number, h: number, baseY: number, amp: number, seed: number, color: string) {
  ctx.beginPath()
  ctx.moveTo(0, h)
  const steps = 26
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w
    const y = baseY - Math.abs(Math.sin(i * 1.7 + seed) * amp) - Math.sin(i * 0.6 + seed * 2) * amp * 0.35
    ctx.lineTo(x, y)
  }
  ctx.lineTo(w, h)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

/** Deterministic pseudo-random star field for a scene. */
function stars(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, t: number, salt: number) {
  for (let i = 0; i < count; i++) {
    const x = ((Math.sin(i * 127.1 + salt * 311.7) * 0.5 + 0.5) * w)
    const y = ((Math.cos(i * 269.5 + salt * 183.3) * 0.5 + 0.5) * h * 0.55)
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.4 + i * 1.3))
    ctx.globalAlpha = tw
    ctx.fillStyle = '#ffffff'
    const r = i % 7 === 0 ? 2.2 : 1.2
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function drawDemoScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, scene: DemoScene) {
  const spec = SKIES[scene]
  if (!spec) {
    ctx.fillStyle = '#17101f'
    ctx.fillRect(0, 0, w, h)
    return
  }
  // sky
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, spec.sky[0]); g.addColorStop(0.55, spec.sky[1]); g.addColorStop(1, spec.sky[2])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)

  if (spec.stars > 0) stars(ctx, w, h, spec.stars, t, scene.length * 7)

  // sun / moon arcs across the sky as local clip time advances
  const sunX = w * (0.22 + 0.55 * clamp01(t / 9))
  const sunY = h * (spec.moon ? 0.22 : 0.52 - 0.2 * clamp01(t / 9))
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, w * 0.34)
  glow.addColorStop(0, spec.moon ? 'rgba(224,231,255,0.5)' : 'rgba(255,214,140,0.75)')
  glow.addColorStop(1, 'rgba(255,214,140,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = spec.sun
  ctx.beginPath(); ctx.arc(sunX, sunY, spec.moon ? w * 0.032 : w * 0.045, 0, Math.PI * 2); ctx.fill()
  if (spec.moon) {
    ctx.fillStyle = spec.sky[0]
    ctx.beginPath(); ctx.arc(sunX + w * 0.016, sunY - w * 0.006, w * 0.027, 0, Math.PI * 2); ctx.fill()
  }

  // drifting clouds
  ctx.fillStyle = spec.moon ? 'rgba(199,210,254,0.20)' : 'rgba(255,240,220,0.35)'
  for (let i = 0; i < 5; i++) {
    const speed = 0.008 + i * 0.003
    const cx = ((i * 0.23 + t * speed) % 1.25 - 0.12) * w
    const cy = h * (0.12 + (i % 3) * 0.09)
    const cw = w * (0.10 + (i % 2) * 0.06)
    ctx.beginPath()
    ctx.ellipse(cx, cy, cw, cw * 0.22, 0, 0, Math.PI * 2)
    ctx.ellipse(cx + cw * 0.5, cy + 4, cw * 0.7, cw * 0.16, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Zagros ridges (far → near), gentle parallax drift with time
  ridge(ctx, w, h, h * 0.62, h * 0.16, 1.3 + Math.sin(t * 0.05) * 0.03, spec.mFar)
  ridge(ctx, w, h, h * 0.74, h * 0.15, 4.1, spec.mMid)
  ridge(ctx, w, h, h * 0.88, h * 0.13, 7.7, spec.mNear)

  // snow-lit peak caps on the far ridge
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  for (let i = 0; i <= 26; i += 5) {
    const x = (i / 26) * w
    const y = h * 0.62 - Math.abs(Math.sin(i * 1.7 + 1.3)) * h * 0.16 - Math.sin(i * 0.6 + 2.6) * h * 0.056
    ctx.beginPath()
    ctx.moveTo(x - w * 0.012, y + h * 0.028); ctx.lineTo(x, y); ctx.lineTo(x + w * 0.012, y + h * 0.028)
    ctx.closePath(); ctx.fill()
  }

  // ground + a Newroz fire on the near ridge
  ctx.fillStyle = spec.ground
  ctx.fillRect(0, h * 0.94, w, h * 0.06)
  const fx = w * 0.72, fy = h * 0.895
  const flick = 0.8 + 0.25 * Math.sin(t * 9) + 0.12 * Math.sin(t * 23)
  const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, w * 0.05 * flick)
  fg.addColorStop(0, 'rgba(255,190,90,0.95)'); fg.addColorStop(0.4, 'rgba(249,115,22,0.55)'); fg.addColorStop(1, 'rgba(249,115,22,0)')
  ctx.fillStyle = fg
  ctx.beginPath(); ctx.arc(fx, fy, w * 0.05 * flick, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#ffd166'
  ctx.beginPath()
  ctx.moveTo(fx - w * 0.006, fy); ctx.lineTo(fx, fy - h * 0.035 * flick); ctx.lineTo(fx + w * 0.006, fy)
  ctx.closePath(); ctx.fill()

  // birds
  if (!spec.moon) {
    ctx.strokeStyle = 'rgba(30,16,48,0.75)'
    ctx.lineWidth = Math.max(1.5, w * 0.0016)
    for (let i = 0; i < 4; i++) {
      const bx = ((0.15 + i * 0.09 + t * 0.012) % 1.1) * w
      const by = h * (0.2 + (i % 2) * 0.07) + Math.sin(t * 2 + i) * 4
      const s = w * 0.012 * (1 + 0.2 * Math.sin(t * 6 + i))
      ctx.beginPath()
      ctx.moveTo(bx - s, by); ctx.quadraticCurveTo(bx - s / 2, by - s * 0.7, bx, by)
      ctx.quadraticCurveTo(bx + s / 2, by - s * 0.7, bx + s, by)
      ctx.stroke()
    }
  }
}

function clamp01(v: number) { return Math.min(1, Math.max(0, v)) }
