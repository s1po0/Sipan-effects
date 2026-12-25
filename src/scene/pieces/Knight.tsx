import * as THREE from 'three'
import type { Side } from '../../types'
import { extrude, palette, pedestal, sphere } from './kit'

function horseShape(): THREE.Shape {
  const s = new THREE.Shape()
  // Silhouette in XY, facing +X (rotated to face the opponent in Piece dispatcher)
  s.moveTo(-0.18, 0.0)
  s.lineTo(0.14, 0.0)
  s.lineTo(0.13, 0.16)
  s.quadraticCurveTo(0.20, 0.30, 0.26, 0.44) // chest
  s.quadraticCurveTo(0.29, 0.55, 0.19, 0.66) // jaw
  s.lineTo(0.27, 0.72) // muzzle top
  s.lineTo(0.24, 0.78)
  s.lineTo(0.10, 0.75) // nose bridge
  s.quadraticCurveTo(0.03, 0.82, 0.02, 0.94) // forehead
  s.lineTo(0.06, 1.06) // ear
  s.lineTo(-0.02, 1.00)
  s.lineTo(-0.07, 1.07) // second ear
  s.lineTo(-0.10, 0.92)
  // Mane notches
  s.lineTo(-0.17, 0.86)
  s.lineTo(-0.13, 0.78)
  s.lineTo(-0.21, 0.71)
  s.lineTo(-0.16, 0.63)
  s.lineTo(-0.24, 0.56)
  s.lineTo(-0.18, 0.47)
  s.quadraticCurveTo(-0.23, 0.32, -0.18, 0.0)
  return s
}

export function Knight({ side }: { side: Side }) {
  const p = palette(side)
  return (
    <group>
      <mesh geometry={pedestal('knight', 0.92)} material={p.body} castShadow receiveShadow />
      <mesh
        geometry={extrude('knight-head', horseShape(), 0.17, 0.018)}
        material={p.body}
        position={[-0.02, 0.20, -0.085]}
        rotation={[0, 0, 0]}
        castShadow
      />
      <mesh geometry={sphere('knight-eye', 0.024, 8)} material={p.glow} position={[0.11, 0.84, 0.098]} />
      <mesh geometry={sphere('knight-eye2', 0.024, 8)} material={p.glow} position={[0.11, 0.84, -0.098]} />
      {/* Bridle / collar */}
      <mesh
        geometry={extrude('knight-collar', (() => {
          const sh = new THREE.Shape()
          sh.moveTo(-0.14, 0)
          sh.lineTo(0.15, 0)
          sh.lineTo(0.13, 0.065)
          sh.lineTo(-0.12, 0.065)
          sh.closePath()
          return sh
        })(), 0.20, 0.008)}
        material={p.trim}
        position={[0.04, 0.42, -0.10]}
      />
    </group>
  )
}
