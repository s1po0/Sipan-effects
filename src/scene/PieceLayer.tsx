import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Chess, type Square } from 'chess.js'
import { useGameStore } from '../store/useGameStore'
import { playStyle } from '../audio/sound'
import { BATTLE_IMPACT, BATTLE_MS, battleAttacker, battleDefender, battleStyle } from './battle'
import { getDuelMove, type DuelMove } from './duels'
import type { PieceKind, Side } from '../types'
import { squarePos } from './coords'
import { Piece } from './pieces/Piece'

const Y_BASE = 0.261

interface DisplayPiece {
  sq: Square
  type: PieceKind
  side: Side
}

interface Pose {
  x: number
  y: number
  z: number
  tiltX: number
  tiltZ: number
  yaw: number
  sx: number
  sy: number
  sz: number
  visible: boolean
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInCubic = (t: number) => t * t * t
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const seg = (u: number, a: number, b: number) => clamp01((u - a) / Math.max(0.001, b - a))

function newPose(x: number, z: number): Pose {
  return { x, y: Y_BASE, z, tiltX: 0, tiltZ: 0, yaw: 0, sx: 1, sy: 1, sz: 1, visible: true }
}

/** Approach trajectory: returns [along, lateral, height, lean, spinYaw] for q in 0..1. */
function approachCurve(move: DuelMove, q: number): [number, number, number, number, number] {
  const arc = move.arcHeight
  const lat = move.lateral
  switch (move.approach) {
    case 'charge':
      return [Math.pow(q, 1.35), 0, Math.sin(Math.PI * q) * arc * 0.35, 0.20 * q, 0]
    case 'leap':
      return [q, 0, Math.sin(Math.PI * q) * arc, 0.24 * Math.sin(Math.PI * q), 0]
    case 'flank':
      return [q, Math.sin(Math.PI * q) * lat * 2.2, Math.sin(Math.PI * q) * arc * 0.45, 0.12 * q, 0.22 * Math.sin(Math.PI * q)]
    case 'orbit':
      return [Math.pow(q, 1.15), Math.sin(Math.PI * q * 1.5) * lat * 1.8, Math.sin(Math.PI * q) * arc * 0.55, 0.10 * q, move.spin * q]
    case 'ambush': {
      const p = q < 0.55 ? Math.pow(q / 0.55, 2) * 0.18 : 0.18 + Math.pow((q - 0.55) / 0.45, 2) * 0.82
      return [p, 0, q < 0.55 ? -0.05 * Math.sin(Math.PI * q / 0.55) : Math.sin(Math.PI * (q - 0.55) / 0.45) * arc * 0.35, q < 0.55 ? -0.12 : 0.30, 0]
    }
    case 'stomp':
      return [Math.pow(q, 1.5), 0, Math.sin(Math.PI * q) * arc * 0.95, 0.28 * Math.pow(q, 2), 0]
    case 'dive':
      return [Math.pow(q, 1.08), Math.sin(Math.PI * q) * lat, Math.pow(1 - q, 1.5) * arc + Math.sin(Math.PI * q) * 0.14, 0.32 * q, 0]
    case 'spin':
      return [q, Math.sin(Math.PI * q) * lat, Math.sin(Math.PI * q) * arc * 0.6, 0.14 * Math.sin(Math.PI * q), move.spin * q]
    case 'dash': {
      const along = q < 0.34 ? easeOutCubic(q / 0.34) * 0.42 : q < 0.54 ? 0.42 : 0.42 + easeInCubic((q - 0.54) / 0.46) * 0.58
      return [along, Math.sin(Math.PI * q) * lat * 0.6, Math.sin(Math.PI * q) * 0.16, 0.18 * q, 0]
    }
    case 'rise':
      return [Math.pow(q, 1.25), 0, -0.12 * (1 - q) + Math.sin(Math.PI * q) * arc * 0.95, 0.16 * q, move.spin * q]
  }
}

/** Attacker pose for every phase of a duel. */
function attackerPose(
  move: DuelMove,
  u: number,
  from: [number, number],
  impact: [number, number],
  target: [number, number],
  ux: number,
  uz: number,
  knight: boolean,
): Pose {
  const iu = move.impactU
  const strikeEnd = Math.min(iu + 0.11, 0.60)
  const recoilEnd = Math.min(strikeEnd + 0.13, 0.77)
  const p = newPose(from[0], from[1])
  const hover = knight ? 0.35 : 0

  if (u < iu) {
    const q = clamp01(u / iu)
    const [along, lateral, height, lean, spinYaw] = approachCurve(move, q)
    const startX = lerp(from[0], impact[0], along)
    const startZ = lerp(from[1], impact[1], along)
    // Perpendicular vector for flanking / orbiting arcs
    p.x = startX - uz * lateral * 2.0
    p.z = startZ + ux * lateral * 2.0
    p.y = Y_BASE + height + Math.sin(Math.PI * q) * hover
    p.tiltX = lean
    p.yaw = spinYaw - ux * 0.25 * q
    return p
  }

  const impactX = impact[0]
  const impactZ = impact[1]
  if (u < strikeEnd) {
    const k = seg(u, iu, strikeEnd)
    const drive = easeInCubic(k)
    const shake = k < 0.55 ? Math.sin(u * 230) * move.tremor * 0.22 : 0
    p.x = impactX + ux * (drive * 0.24 - 0.10) - uz * shake
    p.z = impactZ + uz * (drive * 0.24 - 0.10) + ux * shake
    switch (move.finisher) {
      case 'slash':
      case 'cleave':
        p.y = Y_BASE + Math.sin(Math.PI * k) * 0.22
        p.tiltX = 0.36 * drive
        p.yaw = (move.finisher === 'cleave' ? -1 : 1) * (0.55 * drive)
        break
      case 'thrust':
      case 'impale':
        p.y = Y_BASE + 0.03
        p.tiltX = 0.48 * drive
        p.sx = p.sz = 1 - 0.05 * drive
        p.sy = 1 + 0.11 * drive
        break
      case 'smash':
      case 'crush':
      case 'stampede':
        p.y = Y_BASE + Math.sin(Math.PI * k) * 0.16 - 0.05 * drive
        p.tiltX = 0.50 * drive
        p.sx = p.sz = 1 + 0.10 * drive
        p.sy = 1 - 0.09 * drive
        break
      case 'whirl':
        p.y = Y_BASE + Math.sin(Math.PI * k) * 0.28
        p.yaw = Math.PI * 2 * drive
        p.tiltZ = 0.32 * Math.sin(Math.PI * k)
        break
      case 'blast':
      case 'beam':
        p.y = Y_BASE + Math.sin(Math.PI * k) * 0.12
        p.tiltX = -0.22 * Math.sin(Math.PI * k)
        p.sx = p.sy = p.sz = 1 + 0.13 * Math.sin(Math.PI * k)
        break
    }
    return p
  }

  if (u < recoilEnd) {
    const k = seg(u, strikeEnd, recoilEnd)
    const back = Math.sin(Math.PI * k) * (move.finisher === 'blast' || move.finisher === 'beam' ? 0.44 : 0.28)
    p.x = impactX + ux * (0.14 - back)
    p.z = impactZ + uz * (0.14 - back)
    p.y = Y_BASE + Math.sin(Math.PI * k) * 0.14
    p.tiltX = -0.18 * Math.sin(Math.PI * k)
    p.yaw = (move.finisher === 'whirl' ? Math.PI * 2 : 0.42) + Math.sin(Math.PI * k) * 0.32
    return p
  }

  const k = easeInOutCubic(seg(u, recoilEnd, 0.94))
  p.x = lerp(impactX + ux * 0.14, target[0], k)
  p.z = lerp(impactZ + uz * 0.14, target[1], k)
  p.y = Y_BASE + Math.sin(Math.PI * k) * (move.approach === 'leap' || move.approach === 'stomp' ? 0.30 : 0.18)
  p.yaw = (1 - k) * 0.28
  p.sx = p.sy = p.sz = 1 + 0.04 * Math.sin(Math.PI * k)
  return p
}

/** Defender pose: brace -> struck -> defeat physics unique to each of the 10 styles. */
function defenderPose(move: DuelMove, u: number, at: [number, number], ux: number, uz: number, sideSign: number): Pose {
  const iu = move.impactU
  const hitEnd = Math.min(iu + 0.25, 0.78)
  const p = newPose(at[0], at[1])

  if (u < iu) {
    const q = clamp01(u / iu)
    const brace = move.approach === 'ambush' || move.approach === 'charge' ? 0.07 : 0.04
    p.x = at[0] + ux * brace * q
    p.z = at[1] + uz * brace * q
    p.tiltX = -0.12 * Math.sin(Math.PI * q)
    p.yaw = ux * 0.18 * q * sideSign
    p.sx = p.sy = p.sz = 1 + 0.035 * q
    return p
  }

  const k = seg(u, iu, hitEnd)
  const knock = move.knockback
  switch (move.defeat) {
    case 'shatter':
      p.x = at[0] + ux * knock * easeOutCubic(k)
      p.z = at[1] + uz * knock * easeOutCubic(k)
      p.y = Y_BASE + Math.sin(Math.PI * k) * 0.78 - k * 0.24
      p.tiltX = -0.36 - k * 1.55
      p.tiltZ = ux * (0.28 + k * 0.75) * sideSign
      p.yaw = 0.42 + k * 1.35
      p.sx = p.sy = p.sz = Math.max(0.001, 1 - easeInCubic(k))
      break
    case 'crumble':
      p.x = at[0] + ux * knock * 0.45 * easeOutCubic(k) + Math.sin(k * 28) * 0.03
      p.z = at[1] + uz * knock * 0.45 * easeOutCubic(k)
      p.y = Y_BASE - k * 0.24
      p.tiltX = -0.16 * Math.sin(k * 14) * (1 - k)
      p.tiltZ = 0.16 * Math.cos(k * 16) * (1 - k)
      p.sx = p.sz = 1 + 0.08 * k
      p.sy = Math.max(0.001, 1 - 0.95 * easeInCubic(k))
      break
    case 'burst': {
      const swell = k < 0.28 ? 1 + (k / 0.28) * 0.28 : 1.28 * (1 - easeInCubic((k - 0.28) / 0.72))
      p.x = at[0] + ux * knock * 0.9 * easeOutCubic(k)
      p.z = at[1] + uz * knock * 0.9 * easeOutCubic(k)
      p.y = Y_BASE + Math.sin(Math.PI * k) * 0.95
      p.tiltX = -0.45 * k
      p.sx = p.sy = p.sz = Math.max(0.001, swell)
      break
    }
    case 'vaporize':
      p.x = at[0] + ux * knock * 0.35 * k
      p.z = at[1] + uz * knock * 0.35 * k
      p.y = Y_BASE + Math.sin(Math.PI * k) * 0.85 + k * 0.65
      p.tiltX = -0.12 * k
      p.yaw = k * 2.4
      p.sx = p.sz = Math.max(0.001, 1 - 0.92 * k)
      p.sy = 1 + 0.5 * k * (1 - k)
      break
    case 'topple':
      p.x = at[0] + ux * knock * 0.62 * easeOutCubic(k)
      p.z = at[1] + uz * knock * 0.62 * easeOutCubic(k)
      p.y = Y_BASE + 0.06 * Math.sin(Math.PI * k) - 0.12 * k
      p.tiltZ = (ux >= 0 ? 1 : -1) * 1.45 * easeOutCubic(k) * sideSign
      p.tiltX = -0.22 * k
      p.sx = p.sy = p.sz = Math.max(0.001, 1 - 0.78 * easeInCubic(k))
      break
    case 'launch':
      p.x = at[0] + ux * knock * 1.65 * easeOutCubic(k)
      p.z = at[1] + uz * knock * 1.65 * easeOutCubic(k)
      p.y = Y_BASE + 2.1 * Math.sin(Math.PI * k) - 0.32 * k
      p.tiltX = -0.35 - k * 2.1
      p.tiltZ = ux * 1.1 * k * sideSign
      p.yaw = Math.PI * 3 * k
      p.sx = p.sy = p.sz = Math.max(0.001, 1 - 0.55 * k * k)
      break
    case 'dissolve':
      p.x = at[0] + ux * knock * 0.4 * k
      p.z = at[1] + uz * knock * 0.4 * k
      p.y = Y_BASE - 0.26 * k
      p.yaw = Math.PI * 5 * k
      p.tiltZ = 0.35 * Math.sin(k * 16)
      p.sx = p.sy = p.sz = Math.max(0.001, 1 - easeInCubic(k))
      break
    case 'split':
      p.x = at[0] + ux * knock * 0.55 * k + Math.sin(k * 42) * 0.075 * (1 - k)
      p.z = at[1] + uz * knock * 0.55 * k + Math.cos(k * 37) * 0.06 * (1 - k)
      p.y = Y_BASE + 0.18 * Math.sin(Math.PI * k)
      p.tiltZ = 0.45 * Math.sin(k * 22) * (1 - k)
      p.sx = Math.max(0.001, 1 + 0.48 * k)
      p.sy = Math.max(0.001, 1 - 0.32 * k)
      p.sz = Math.max(0.001, 1 - 0.85 * easeInCubic(k))
      break
    case 'collapse':
      p.x = at[0] + ux * knock * 0.22 * k
      p.z = at[1] + uz * knock * 0.22 * k
      p.y = Y_BASE - 1.45 * k * k
      p.tiltX = -0.55 * k
      p.tiltZ = 0.26 * k * sideSign
      p.sx = p.sy = p.sz = Math.max(0.001, 1 - 0.45 * k)
      break
    case 'incinerate':
      p.x = at[0] + ux * knock * 0.3 * k + Math.sin(k * 25) * 0.03
      p.z = at[1] + uz * knock * 0.3 * k
      p.y = Y_BASE + 1.25 * k
      p.tiltX = -0.20 * Math.sin(k * 12) * (1 - k)
      p.yaw = Math.PI * k
      p.sx = p.sy = p.sz = Math.max(0.001, 1 + 0.22 * Math.sin(Math.PI * k) - 0.92 * k * k)
      break
  }
  if (k >= 0.995) p.visible = false
  return p
}

export function PieceLayer() {
  const chess = useGameStore((s) => s.chess)
  const animation = useGameStore((s) => s.animation)
  const flipped = useGameStore((s) => s.flipped)
  const checkSquare = useGameStore((s) => s.checkSquare)
  const finishAnimation = useGameStore.getState().finishAnimation
  const selectSquare = useGameStore.getState().selectSquare

  const handlePieceClick = (sq: Square) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta > 6) return // ignore camera drags
    selectSquare(sq)
  }

  const displayFen = animation ? animation.preMoveFen : chess.fen()
  const pieces = useMemo<DisplayPiece[]>(() => {
    const c = new Chess(displayFen)
    const out: DisplayPiece[] = []
    c.board().forEach((row) => {
      row.forEach((p) => {
        if (p) out.push({ sq: p.square, type: p.type, side: p.color })
      })
    })
    return out
  }, [displayFen])

  const refs = useRef(new Map<string, THREE.Group>())

  const finale = useRef<{ key: string; start: number } | null>(null)

  useFrame(() => {
    const now = performance.now()
    const anim = useGameStore.getState().animation
    const orient = useGameStore.getState().flipped
    const check = useGameStore.getState().checkSquare
    const t = anim ? clamp01((now - anim.startedAt) / anim.duration) : 0
    const eased = easeInOutCubic(t)
    const orientSign = orient ? -1 : 1
    const duel = anim ? getDuelMove(anim.duelId) : null

    // Geometry shared by attacker and defender for this capture.
    let battle: {
      from: [number, number]
      impact: [number, number]
      target: [number, number]
      ux: number
      uz: number
    } | null = null
    if (anim && duel && anim.isCapture && anim.capturedSquare) {
      const [ax, , az] = squarePos(anim.from, orient)
      const [dx, , dz] = squarePos(anim.capturedSquare, orient)
      const [tx, , tz] = squarePos(anim.to, orient)
      const vx = dx - ax
      const vz = dz - az
      const dist = Math.hypot(vx, vz) || 1
      battle = {
        from: [ax, az],
        impact: [dx - (vx / dist) * 0.26, dz - (vz / dist) * 0.26],
        target: [tx, tz],
        ux: vx / dist,
        uz: vz / dist,
      }
    }

    // Checkmate: the winning king walks over and finishes the other one.
    const state = useGameStore.getState()
    const over = state.gameOver
    let mate: { win: string; lose: string; style: 'hammer' | 'serpent'; t: number } | null = null
    if (!anim && over?.kind === 'checkmate' && over.winner && over.reason !== 'resign') {
      const win = pieces.find((p) => p.type === 'k' && p.side === over.winner)
      const lose = pieces.find((p) => p.type === 'k' && p.side !== over.winner)
      if (win && lose) {
        const style = over.winner === 'w' ? 'hammer' : 'serpent'
        const key = state.chess.fen()
        if (finale.current?.key !== key) {
          finale.current = { key, start: now }
          playStyle(style, BATTLE_MS * BATTLE_IMPACT, state.soundEnabled)
          const [cx, , cz] = squarePos(lose.sq, false)
          useGameStore.setState({ cameraCue: { id: now, target: [cx, 0.55, orient ? -cz : cz], startedAt: now, duration: BATTLE_MS + 500, impactU: BATTLE_IMPACT, tremor: 0.16 } })
        }
        mate = { win: win.sq, lose: lose.sq, style, t: Math.min(1, (now - finale.current.start) / BATTLE_MS) }
      }
    } else if (!over) finale.current = null

    refs.current.forEach((group, sq) => {
      if (mate && (sq === mate.win || sq === mate.lose)) {
        const a = squarePos(mate.win, orient), d = squarePos(mate.lose, orient)
        const len = Math.hypot(d[0] - a[0], d[2] - a[2]) || 1
        const ux = (d[0] - a[0]) / len, uz = (d[2] - a[2]) / len
        const b = sq === mate.win
          ? battleAttacker(mate.style, mate.t, [a[0], a[2]], [d[0], d[2]], [a[0], a[2]], ux, uz, Y_BASE)
          : battleDefender(mate.style, mate.t, [d[0], d[2]], ux, uz, Y_BASE)
        const size = 1.4, wide = size * (b.wide ?? 1)
        group.visible = b.visible
        group.position.set(b.x, b.y, b.z)
        group.scale.set(wide, size * b.squash, wide)
        group.rotation.set(uz * b.lean, (orient ? Math.PI : 0) + (b.yaw ?? 0), -ux * b.lean * (orient ? -1 : 1))
        return
      }
      const [bx, , bz] = squarePos(sq, orient)
      const p = newPose(bx, bz)

      const fighter = sq === anim?.from ? 'a' : sq === anim?.capturedSquare ? 'd' : null
      if (anim && battle && fighter) {
        const f = squarePos(anim.from, orient), v = squarePos(anim.capturedSquare!, orient), to = squarePos(anim.to, orient)
        const style = battleStyle(anim.piece, anim.color)
        const b = fighter === 'a'
          ? battleAttacker(style, t, [f[0], f[2]], [v[0], v[2]], [to[0], to[2]], battle.ux, battle.uz, Y_BASE)
          : battleDefender(style, t, [v[0], v[2]], battle.ux, battle.uz, Y_BASE)
        group.visible = b.visible
        group.position.set(b.x, b.y, b.z)
        // Fighters are drawn larger so the exchange reads on a phone.
        const size = 1 + 0.35 * Math.min(1, t / 0.2, Math.max(0, (1 - t) / 0.14))
        const wide = size * (b.wide ?? 1)
        group.scale.set(wide, size * b.squash, wide)
        group.rotation.set(battle.uz * b.lean, (orient ? Math.PI : 0) + (b.yaw ?? 0), -battle.ux * b.lean * orientSign)
        return
      }
      if (anim && duel && battle) {
        if (sq === anim.from) {
          const a = attackerPose(duel, t, battle.from, battle.impact, battle.target, battle.ux, battle.uz, anim.isKnight)
          Object.assign(p, a)
        } else if (sq === anim.capturedSquare) {
          const d = defenderPose(duel, t, [battle.impact[0] + battle.ux * 0.26, battle.impact[1] + battle.uz * 0.26], battle.ux, battle.uz, orientSign)
          Object.assign(p, d)
        } else if (anim.rookFrom === sq && anim.rookTo) {
          const [tx, , tz] = squarePos(anim.rookTo, orient)
          p.x = lerp(bx, tx, eased)
          p.z = lerp(bz, tz, eased)
          p.y = Y_BASE + Math.sin(Math.PI * t) * 0.12
        }
      } else if (anim) {
        if (anim.capturedSquare === sq) {
          p.visible = t < 0.62
          if (p.visible) {
            p.x += Math.sin(t * 70) * 0.025
            p.sx = p.sy = p.sz = 1 - t * 0.22
          }
        }
        if (anim.from === sq) {
          const [tx, , tz] = squarePos(anim.to, orient)
          p.x = bx + (tx - bx) * eased
          p.z = bz + (tz - bz) * eased
          p.y = Y_BASE + Math.sin(Math.PI * t) * (anim.isKnight ? 1.15 : anim.isCapture ? 0.32 : 0.13)
          if (anim.isKnight) p.tiltX = Math.sin(Math.PI * t) * 0.22
        }
        if (anim.rookFrom === sq && anim.rookTo) {
          const [tx, , tz] = squarePos(anim.rookTo, orient)
          p.x = lerp(bx, tx, eased)
          p.z = lerp(bz, tz, eased)
          p.y = Y_BASE + Math.sin(Math.PI * t) * 0.12
        }
      }

      const pulse = check === sq ? 1 + Math.sin(now * 0.011) * 0.055 : 1
      group.visible = p.visible
      group.position.set(p.x, p.y, p.z)
      group.rotation.set(p.tiltX * orientSign, (orient ? Math.PI : 0) + p.yaw, p.tiltZ * orientSign)
      group.scale.set(p.sx * pulse, p.sy * pulse, p.sz * pulse)
    })

    if (anim && t >= 1) finishAnimation()
  })

  return (
    <group>
      {pieces.map((p) => (
        <group
          key={p.sq}
          ref={(g) => {
            if (g) refs.current.set(p.sq, g)
            else refs.current.delete(p.sq)
          }}
          position={[...squarePos(p.sq, flipped).map((v, i) => (i === 1 ? Y_BASE : v))] as [number, number, number]}
          rotation={[0, flipped ? Math.PI : 0, 0]}
          onClick={handlePieceClick(p.sq)}
        >
          <Piece type={p.type} side={p.side} check={checkSquare === p.sq} />
        </group>
      ))}
    </group>
  )
}
