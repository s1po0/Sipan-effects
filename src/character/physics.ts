/**
 * Deterministic character physics in stage-% units (y grows downward).
 * The pose at timeline time t is a pure function of the character's
 * parameters, so scrubbing, playback and export all show the identical
 * fall/bounce — no mutable simulation state.
 */
import type { CharacterOverlay } from '../types'

export interface CharacterPose {
  visible: boolean
  /** Centre position, % of stage width/height. */
  x: number
  y: number
  /** Clockwise screen rotation, degrees. */
  rotation: number
  opacity: number
  /** True when walking left (renderer mirrors the person). */
  facingLeft: boolean
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Person height as % of stage height (matches the renderer scale). */
export const characterHeightPct = (c: CharacterOverlay) => c.scale * 88

export function characterPose(c: CharacterOverlay, t: number, halfWidthPct = 8): CharacterPose {
  const lt = t - c.start
  const hidden: CharacterPose = { visible: false, x: c.x, y: c.y, rotation: 0, opacity: 0, facingLeft: false }
  if (lt < 0 || lt >= c.duration) return hidden

  const fadeIn = clamp(lt / 0.25, 0, 1)
  const fadeOut = clamp((c.duration - lt) / 0.25, 0, 1)
  const opacity = c.opacity * Math.min(fadeIn, fadeOut)
  const halfH = characterHeightPct(c) / 2

  if (c.mode === 'still') {
    return { visible: true, x: c.x, y: c.y, rotation: 0, opacity, facingLeft: false }
  }

  if (c.mode === 'walk') {
    const speed = c.vx !== 0 ? c.vx : c.flipX ? -16 : 16
    const lo = 4 + halfWidthPct
    const hi = 96 - halfWidthPct
    const span = Math.max(1, hi - lo)
    const raw = c.x - lo + speed * lt
    const cycle = span * 2
    const m = ((raw % cycle) + cycle) % cycle
    const off = m < span ? m : cycle - m
    const goingLeft = speed > 0 ? m >= span : m < span
    const bob = Math.abs(Math.sin(lt * 5.4)) * 2.2
    return {
      visible: true,
      x: lo + off,
      y: c.y - bob,
      rotation: Math.sin(lt * 5.4) * 3,
      opacity,
      facingLeft: goingLeft,
    }
  }

  // ---- drop: throw + gravity + ground bounces + spin ----
  const g = c.gravity
  let cx = c.x
  let feet = c.y + halfH
  let vx = c.vx
  let vy = c.vy
  let rot = 0
  let spin = c.spin
  let rem = lt
  const ground = c.groundY
  const minX = 1 + halfWidthPct
  const maxX = 99 - halfWidthPct

  if (feet > ground) {
    feet = ground
    if (vy > 0) vy = -vy * c.bounce
  }

  if (g <= 0.01) {
    // No gravity: linear drift, bounce off ground/walls when reached.
    let guard = 0
    while (rem > 0 && guard++ < 40) {
      let step = rem
      if (vy > 0) step = Math.min(step, (ground - feet) / vy)
      if (vx > 0) step = Math.min(step, Math.max(0, (maxX - cx) / vx))
      if (vx < 0) step = Math.min(step, Math.max(0, (minX - cx) / vx))
      if (step <= 0) step = rem
      cx += vx * step; feet += vy * step; rot += spin * step; rem -= step
      if (rem <= 0) break
      if (feet >= ground - 1e-6 && vy > 0) { feet = ground; vy = -vy * c.bounce; spin *= 0.55; vx *= 0.88 }
      else if (cx <= minX + 1e-6 && vx < 0) { cx = minX; vx = -vx * 0.85 }
      else if (cx >= maxX - 1e-6 && vx > 0) { cx = maxX; vx = -vx * 0.85 }
      else break
    }
  } else {
    let guard = 0
    while (rem > 0 && guard++ < 80) {
      if (feet >= ground - 0.001 && vy >= 0) {
        if (vy < 35) { // settled on the ground: small friction slide
          cx += vx * rem * 0.18
          rem = 0
          break
        }
        feet = ground
        vy = -vy * c.bounce
        vx *= 0.88
        spin *= 0.55
        if (Math.abs(vy) < 35) { cx += vx * rem * 0.18; rem = 0; break }
      }
      const disc = Math.max(0, vy * vy + 2 * g * (ground - feet))
      const thit = (-vy + Math.sqrt(disc)) / g
      if (!(thit > 0) || rem < thit) {
        cx += vx * rem
        feet += vy * rem + 0.5 * g * rem * rem
        rot += spin * rem
        rem = 0
        break
      }
      cx += vx * thit
      feet = ground
      rot += spin * thit
      rem -= thit
      const vyHit = vy + g * thit
      vy = -vyHit * c.bounce
      vx *= 0.88
      spin *= 0.55
      if (cx < minX) { cx = minX; vx = Math.abs(vx) * 0.85 }
      if (cx > maxX) { cx = maxX; vx = -Math.abs(vx) * 0.85 }
      if (Math.abs(vy) < 35) { cx += vx * rem * 0.18; rem = 0; break }
    }
  }

  cx = clamp(cx, -10, 110)
  return {
    visible: true,
    x: cx,
    y: feet - halfH,
    rotation: rot,
    opacity,
    facingLeft: vx < -0.01 && c.mode === 'drop' ? false : false,
  }
}
