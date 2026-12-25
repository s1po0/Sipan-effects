import { memo } from 'react'
import type { PieceKind, Side } from '../../types'
import { Bishop } from './Bishop'
import { King } from './King'
import { Knight } from './Knight'
import { Pawn } from './Pawn'
import { Queen } from './Queen'
import { Rook } from './Rook'
import { SpritePiece } from './SpritePiece'
import { useGlbPiece } from './useGlbPiece'

export interface PieceProps {
  type: PieceKind
  side: Side
  check?: boolean
}

/**
 * One component per piece so each can later be swapped for a GLB model
 * without touching board, animation or gameplay logic.
 */
export const Piece = memo(function Piece({ type, side, check }: PieceProps) {
  const glb = useGlbPiece(side, type)
  const procedural = () => {
    switch (type) {
      case 'k': return <King side={side} check={check} />
      case 'q': return <Queen side={side} />
      case 'b': return <Bishop side={side} />
      case 'n': return <Knight side={side} />
      case 'r': return <Rook side={side} />
      case 'p': return <Pawn side={side} />
    }
  }
  // Painted figure first; GLB or built-in shape while it loads or if it fails.
  const content = <SpritePiece side={side} type={type} fallback={glb ? <primitive object={glb} /> : procedural()} />
  // White army faces toward -Z (Black's side); Black faces +Z.
  return <group rotation={[0, side === 'w' ? 0 : Math.PI, 0]}>{content}</group>
})
