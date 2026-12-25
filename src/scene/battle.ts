/** Staged melee for captures: walk up, strike, counter, finishing blow, fall. */
export const BATTLE_MS = 3400
export const BATTLE_IMPACT = 0.7

type XZ = [number, number]
export interface BattlePose {
  x: number; y: number; z: number
  /** Lean along the attack axis: positive tips toward the attack direction. */
  lean: number
  squash: number
  visible: boolean
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
/** Eased 0..1 progress of t inside [a, b]. */
const span = (t: number, a: number, b: number) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k) }
/** 0 -> 1 -> 0 bump inside [a, b]. */
const bump = (t: number, a: number, b: number) => Math.sin(Math.PI * clamp((t - a) / (b - a)))

export function battleAttacker(t: number, from: XZ, victim: XZ, to: XZ, ux: number, uz: number, baseY: number): BattlePose {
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

export function battleDefender(t: number, victim: XZ, ux: number, uz: number, baseY: number): BattlePose {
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
