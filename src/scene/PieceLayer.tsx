import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Chess, type Square } from 'chess.js'
import { useGameStore } from '../store/useGameStore'
import type { PieceKind, Side } from '../types'
import { squarePos } from './coords'
import { Piece } from './pieces/Piece'

const Y_BASE = 0.261

interface DisplayPiece {
  sq: Square
  type: PieceKind
  side: Side
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export function PieceLayer() {
  const chess = useGameStore((s) => s.chess)
  const animation = useGameStore((s) => s.animation)
  const flipped = useGameStore((s) => s.flipped)
  const checkSquare = useGameStore((s) => s.checkSquare)
  const finishAnimation = useGameStore((s) => s.finishAnimation)
  const selectSquare = useGameStore((s) => s.selectSquare)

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

  useFrame(() => {
    const now = performance.now()
    const anim = useGameStore.getState().animation
    const orient = useGameStore.getState().flipped
    const check = useGameStore.getState().checkSquare
    const t = anim ? Math.min(1, (now - anim.startedAt) / anim.duration) : 0
    const eased = easeInOutCubic(t)

    refs.current.forEach((group, sq) => {
      const [bx, , bz] = squarePos(sq, orient)
      let x = bx
      let z = bz
      let y = Y_BASE
      let visible = true
      let tilt = 0
      let scale = 1

      if (anim) {
        if (anim.capturedSquare === sq) {
          visible = t < 0.62
          if (visible) {
            const shake = Math.sin(t * 70) * 0.025
            x += shake
            scale = 1 - t * 0.22
          }
        }
        if (anim.from === sq) {
          const [tx, , tz] = squarePos(anim.to, orient)
          x = bx + (tx - bx) * eased
          z = bz + (tz - bz) * eased
          y = Y_BASE + Math.sin(Math.PI * t) * (anim.isKnight ? 1.15 : anim.isCapture ? 0.32 : 0.13)
          if (anim.isKnight) tilt = Math.sin(Math.PI * t) * 0.22
        }
        if (anim.rookFrom === sq && anim.rookTo) {
          const [tx, , tz] = squarePos(anim.rookTo, orient)
          x = bx + (tx - bx) * eased
          z = bz + (tz - bz) * eased
          y = Y_BASE + Math.sin(Math.PI * t) * 0.12
        }
      }

      if (check === sq) {
        scale *= 1 + Math.sin(now * 0.011) * 0.055
      }

      group.visible = visible
      group.position.set(x, y, z)
      group.rotation.set(tilt, orient ? Math.PI : 0, 0)
      group.scale.setScalar(scale)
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
