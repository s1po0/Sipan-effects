/** Staged melee for captures: walk up, strike, counter, finishing blow, fall. */
export const BATTLE_MS = 3400
export const BATTLE_IMPACT = 0.7

type XZ = [number, number]
export interface BattlePose {
  x: number; y: number; z: number
  /** Lean along the attack axis: positive tips toward the attack direction. */
  lean: number
  squash: number
  /** Spin around the vertical axis (radians). */
  yaw?: number
  /** Horizontal thickness multiplier. */
  wide?: number
  visible: boolean
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** Eased 0..1 progress of t inside [a, b]. */
const span = (t: number, a: number, b: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
/** 0 -> 1 -> 0 bump inside [a, b]. */
const bump = (t: number, a: number, b: number) => Math.sin(Math.PI * clamp((t - a) / (b - a)))

function meleeAttacker(t: number, from: XZ, victim: XZ, to: XZ, ux: number, uz: number, baseY: number): BattlePose {
  const face: XZ = [victim[0] - ux * 0.75, victim[1] - uz * 0.75]
  const walk = span(t, 0, 0.3)
  const enter = span(t, 0.84, 1)
  let x = from[0] + (face[0] - from[0]) * walk
  let z = from[1] + (face[1] - from[1]) * walk
  // two quick jab, one heavy finishing blow, and a knock-back from the counter
  const reach = bump(t, 0.38, 0.5) * 0.4 + bump(t, 0.63, 0.8) * 0.55 - bump(t, 0.52, 0.62) * 0.25
  x += ux * reach
  z += uz * reach
  x += (to[0] - x) * enter
  z += (to[1] - z) * enter
  const steps = walk < 1 ? Math.abs(Math.sin(walk * Math.PI * 4)) * 0.16 : 0
  const leap = bump(t, 0.61, 0.72) * 0.75
  const lean = -0.35 * bump(t, 0.3, 0.42) + 0.6 * bump(t, 0.4, 0.52) - 0.4 * bump(t, 0.56, 0.67) + 0.75 * bump(t, 0.66, 0.82)
  return { x, y: baseY + steps + leap, z, lean, squash: 1 - 0.14 * bump(t, 0.7, 0.78), visible: true }
}

function meleeDefender(t: number, victim: XZ, ux: number, uz: number, baseY: number): BattlePose {
  const recoil = bump(t, 0.44, 0.56) * 0.2
  const counter = bump(t, 0.5, 0.6) * 0.38
  const fall = span(t, 0.7, 0.84)
  const sink = span(t, 0.84, 0.95)
  const shake = t > 0.7 && t < 0.78 ? Math.sin(t * 420) * 0.05 : 0
  const slide = recoil - counter + fall * 0.35
  return {
    x: victim[0] + ux * slide - uz * shake,
    y: baseY + bump(t, 0.7, 0.84) * 0.25 - sink * 0.5,
    z: victim[1] + uz * slide + ux * shake,
    lean: 0.35 * bump(t, 0.44, 0.56) - 0.5 * bump(t, 0.5, 0.6) + 1.5 * fall,
    squash: 1 - sink * 0.6,
    visible: t < 0.95,
  }
}

/** Each character fights and kills in its own way. */
export type BattleStyle = 'torch' | 'trample' | 'spell' | 'crush' | 'whirl' | 'hammer' | 'serpent'

export function battleStyle(piece: string, color: 'w' | 'b'): BattleStyle {
  if (piece === 'n') return 'trample'
  if (piece === 'b') return 'spell'
  if (piece === 'r') return 'crush'
  if (piece === 'q') return 'whirl'
  if (piece === 'k') return color === 'w' ? 'hammer' : 'serpent'
  return 'torch'
}

export function battleAttacker(style: BattleStyle, t: number, from: XZ, victim: XZ, to: XZ, ux: number, uz: number, baseY: number): BattlePose {
  if (style === 'torch') return meleeAttacker(t, from, victim, to, ux, uz, baseY)
  const gap = style === 'spell' ? 1.5 : style === 'serpent' ? 1.0 : 0.8
  const walk = span(t, 0, 0.3)
  const enter = span(t, 0.86, 1)
  let x = from[0] + (victim[0] - ux * gap - from[0]) * walk
  let z = from[1] + (victim[1] - uz * gap - from[1]) * walk
  let y = baseY + (walk < 1 ? Math.abs(Math.sin(walk * Math.PI * 4)) * 0.14 : 0)
  let lean = 0, squash = 1, yaw = 0, reach = 0
  if (style === 'trample') {
    // gallop, rear up, then two stomping leaps onto the victim
    y = baseY + (walk < 1 ? Math.abs(Math.sin(walk * Math.PI * 3)) * 0.45 : 0) + bump(t, 0.44, 0.58) * 1.0 + bump(t, 0.6, 0.76) * 1.5
    reach = bump(t, 0.44, 0.58) * 0.75 + bump(t, 0.6, 0.76) * 0.8
    lean = -0.7 * bump(t, 0.3, 0.46) + 0.4 * bump(t, 0.5, 0.6) + 0.5 * bump(t, 0.66, 0.78)
  } else if (style === 'spell') {
    // never touches the victim: levitates, turns and casts
    y += span(t, 0.3, 0.5) * 0.55 * (1 - span(t, 0.8, 0.88))
    yaw = span(t, 0.34, 0.64) * Math.PI * 2
    lean = -0.25 * bump(t, 0.56, 0.68) + 0.45 * bump(t, 0.68, 0.8)
  } else if (style === 'crush') {
    // the tower rises high and drops on top
    const up = span(t, 0.34, 0.56)
    const down = span(t, 0.64, 0.7)
    y += up * 2.2 * (1 - down)
    reach = span(t, 0.46, 0.62) * gap * (1 - span(t, 0.8, 0.86))
    squash = 1 - 0.28 * bump(t, 0.69, 0.8)
  } else if (style === 'whirl') {
    yaw = span(t, 0.32, 0.8) * Math.PI * 8
    reach = span(t, 0.5, 0.7) * 0.5 * (1 - span(t, 0.8, 0.86))
    y += bump(t, 0.32, 0.8) * 0.25
  } else if (style === 'hammer') {
    lean = -0.8 * span(t, 0.34, 0.6) * (1 - span(t, 0.64, 0.7)) + 1.0 * bump(t, 0.64, 0.86)
    y += span(t, 0.46, 0.62) * 1.1 * (1 - span(t, 0.64, 0.7))
    reach = bump(t, 0.62, 0.86) * 0.35
  } else {
    // serpent: sways like a snake and strikes twice without stepping in
    const sway = t > 0.3 && t < 0.66 ? Math.sin((t - 0.3) * 34) * 0.14 : 0
    x += -uz * sway
    z += ux * sway
    lean = 0.55 * bump(t, 0.44, 0.54) + 0.8 * bump(t, 0.62, 0.76)
    squash = 1 + 0.2 * span(t, 0.3, 0.45) * (1 - span(t, 0.82, 0.9))
  }
  x += ux * reach
  z += uz * reach
  x += (to[0] - x) * enter
  z += (to[1] - z) * enter
  return { x, y, z, lean, squash, yaw, visible: true }
}

export function battleDefender(style: BattleStyle, t: number, victim: XZ, ux: number, uz: number, baseY: number): BattlePose {
  if (style === 'torch') return meleeDefender(t, victim, ux, uz, baseY)
  const dead = span(t, 0.7, 0.88)
  const tremble = t > 0.34 && t < 0.7 ? Math.sin(t * 380) * 0.025 : 0
  let x = victim[0] - uz * tremble, z = victim[1] + ux * tremble, y = baseY
  let lean = -0.25 * bump(t, 0.34, 0.66), squash = 1, wide = 1, yaw = 0
  if (style === 'trample' || style === 'crush' || style === 'hammer') {
    // flattened into the stone
    const first = style === 'trample' ? 0.35 * span(t, 0.5, 0.53) : 0
    const flat = span(t, 0.69, 0.73)
    squash = Math.max(0.06, 1 - first - flat * 0.94)
    wide = 1 + flat * 0.6
    if (style === 'hammer') y -= span(t, 0.78, 0.92) * 0.35
  } else if (style === 'spell') {
    // lifted into the air, spun, and dissolved
    y += span(t, 0.5, 0.74) * 1.5
    yaw = span(t, 0.5, 0.88) * Math.PI * 7
    wide = squash = 1 - span(t, 0.72, 0.9)
  } else if (style === 'whirl') {
    // flung off the board
    x += (ux + -uz * 0.6) * dead * 4
    z += (uz + ux * 0.6) * dead * 4
    y += dead * 2.6
    lean = 4 * dead
    yaw = dead * 9
  } else {
    // dragged toward Zahhak and swallowed
    const pull = span(t, 0.66, 0.88)
    x -= ux * pull * 0.95
    z -= uz * pull * 0.95
    y += pull * 0.5
    wide = 1 - pull * 0.9
    squash = 1 - pull * 0.8
    yaw = pull * 5
  }
  return { x, y, z, lean, squash, wide, yaw, visible: t < 0.92 }
}
