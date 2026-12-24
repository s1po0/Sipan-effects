import { useMemo } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import type { Square } from 'chess.js'
import { useGameStore } from '../store/useGameStore'
import { boardPos, squareName } from './coords'
import { cached, cyl, torus } from './pieces/kit'
import { kilimRugTexture, kilimTexture, stoneTexture } from './textures'

const SQ = new THREE.MeshStandardMaterial({
  map: stoneTexture('light', '#e5d9c3', '#8d7a5c', 11),
  roughness: 0.78,
  metalness: 0.04,
})
const DQ = new THREE.MeshStandardMaterial({
  map: stoneTexture('dark', '#342d34', '#151217', 29),
  roughness: 0.7,
  metalness: 0.12,
})
const PLINTH = new THREE.MeshStandardMaterial({
  map: stoneTexture('plinth', '#4a3f3e', '#241c1d', 53),
  roughness: 0.85,
  metalness: 0.05,
})
const KILIM = new THREE.MeshStandardMaterial({
  map: kilimTexture(),
  roughness: 0.9,
  metalness: 0.02,
})
const RUG = new THREE.MeshStandardMaterial({
  map: kilimRugTexture(),
  roughness: 0.92,
  metalness: 0.02,
  side: THREE.DoubleSide,
})
const HIGHLIGHT_LAST = new THREE.MeshBasicMaterial({ color: '#d9a441', transparent: true, opacity: 0.24, depthWrite: false })
const HIGHLIGHT_SELECT = new THREE.MeshBasicMaterial({ color: '#ffca64', transparent: true, opacity: 0.42, depthWrite: false })
const HIGHLIGHT_CHECK = new THREE.MeshBasicMaterial({ color: '#ff2436', transparent: true, opacity: 0.45, depthWrite: false })
const DOT = new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.85, depthWrite: false })
const CAPTURE_RING = new THREE.MeshBasicMaterial({ color: '#ff9c5a', transparent: true, opacity: 0.9, depthWrite: false })
const GOLD_TRIM = new THREE.MeshStandardMaterial({ color: '#c9963c', roughness: 0.32, metalness: 0.72 })

const squareGeo = cached('board-square', () => new THREE.BoxGeometry(0.985, 0.14, 0.985))
const overlayGeo = cached('board-overlay', () => new THREE.PlaneGeometry(0.96, 0.96))
const dotGeo = cached('legal-dot', () => new THREE.CircleGeometry(0.13, 20))
const ringGeo = cached('legal-ring', () => new THREE.RingGeometry(0.34, 0.43, 28))
const selectRingGeo = cached('select-ring', () => new THREE.RingGeometry(0.41, 0.47, 32))

export function Board() {
  const flipped = useGameStore((s) => s.flipped)
  const selected = useGameStore((s) => s.selected)
  const legalTargets = useGameStore((s) => s.legalTargets)
  const lastMove = useGameStore((s) => s.lastMove)
  const checkSquare = useGameStore((s) => s.checkSquare)
  const selectSquare = useGameStore((s) => s.selectSquare)
  const chess = useGameStore((s) => s.chess)

  const squares = useMemo(() => {
    const out: Array<{ sq: Square; file: number; rank: number; light: boolean; pos: [number, number, number] }> = []
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        out.push({
          sq: squareName(file, rank) as Square,
          file,
          rank,
          light: (file + rank) % 2 === 1,
          pos: boardPos(file, rank, flipped),
        })
      }
    }
    return out
  }, [flipped])

  const handleClick = (sq: Square) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    selectSquare(sq)
  }

  const targetSet = useMemo(() => new Set(legalTargets), [legalTargets])

  return (
    <group>
      {/* Carved Zagros stone block beneath the board */}
      <mesh position={[0, -0.72, 0]} receiveShadow castShadow material={PLINTH}>
        <boxGeometry args={[10.0, 1.55, 10.0]} />
      </mesh>
      <mesh position={[0, -0.2, 0]} receiveShadow castShadow material={PLINTH}>
        <boxGeometry args={[10.16, 0.14, 10.16]} />
      </mesh>
      <mesh position={[0, -1.62, 0]} receiveShadow castShadow material={PLINTH}>
        <boxGeometry args={[10.6, 0.34, 10.6]} />
      </mesh>
      <mesh position={[0, 0.115, 0]} receiveShadow material={PLINTH}>
        <boxGeometry args={[9.1, 0.08, 9.1]} />
      </mesh>
      {/* Recessed gold edge trim */}
      <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]} material={GOLD_TRIM}>
        <ringGeometry args={[5.95, 6.02, 4]} />
      </mesh>
      {/* Carved gold relief band & hanging kilim rugs over the front face */}
      <mesh position={[0, -0.15, 5.09]} material={GOLD_TRIM}>
        <boxGeometry args={[10.05, 0.08, 0.06]} />
      </mesh>
      {[-3.15, 0, 3.15].map((x, i) => (
        <group key={`rug-${i}`} position={[x, -0.82, 5.06]} rotation={[0.08, 0, 0]}>
          <mesh material={RUG} castShadow receiveShadow>
            <planeGeometry args={[2.95, 1.66]} />
          </mesh>
          <mesh position={[0, 0.86, 0.01]} material={GOLD_TRIM}>
            <boxGeometry args={[3.02, 0.06, 0.06]} />
          </mesh>
        </group>
      ))}

      {/* Kilim border — four woven bands around the board */}
      {[
        { pos: [0, 0.135, 4.66] as [number, number, number], rot: [-Math.PI / 2, 0, 0] as [number, number, number], repeat: 8 },
        { pos: [0, 0.135, -4.66] as [number, number, number], rot: [-Math.PI / 2, 0, Math.PI] as [number, number, number], repeat: 8 },
        { pos: [4.66, 0.135, 0] as [number, number, number], rot: [-Math.PI / 2, 0, Math.PI / 2] as [number, number, number], repeat: 8 },
        { pos: [-4.66, 0.135, 0] as [number, number, number], rot: [-Math.PI / 2, 0, -Math.PI / 2] as [number, number, number], repeat: 8 },
      ].map((b, i) => (
        <mesh key={i} position={b.pos} rotation={b.rot} material={KILIM}>
          <planeGeometry args={[9.4, 0.52]} />
        </mesh>
      ))}

      {/* Corner kilim rosettes */}
      {[[-4.66, 4.66], [4.66, 4.66], [-4.66, -4.66], [4.66, -4.66]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.136, z]} rotation={[-Math.PI / 2, 0, 0]} material={GOLD_TRIM}>
          <circleGeometry args={[0.16, 8]} />
        </mesh>
      ))}

      {/* Playable squares */}
      {squares.map(({ sq, pos, light }) => (
        <group key={sq} position={pos}>
          <mesh
            geometry={squareGeo}
            material={light ? SQ : DQ}
            position={[0, 0.19, 0]}
            receiveShadow
            onClick={handleClick(sq)}
          />
          {lastMove && (lastMove.from === sq || lastMove.to === sq) && (
            <mesh geometry={overlayGeo} material={HIGHLIGHT_LAST} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.262, 0]} />
          )}
          {selected === sq && (
            <>
              <mesh geometry={overlayGeo} material={HIGHLIGHT_SELECT} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.263, 0]} />
              <mesh geometry={selectRingGeo} material={CAPTURE_RING} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.265, 0]} />
            </>
          )}
          {checkSquare === sq && (
            <mesh geometry={overlayGeo} material={HIGHLIGHT_CHECK} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.264, 0]} />
          )}
          {targetSet.has(sq) && (
            chess.get(sq) ? (
              <mesh geometry={ringGeo} material={CAPTURE_RING} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.266, 0]} />
            ) : (
              <mesh geometry={dotGeo} material={DOT} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.266, 0]} />
            )
          )}
        </group>
      ))}
    </group>
  )
}
