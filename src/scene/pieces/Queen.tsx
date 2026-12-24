import * as THREE from 'three'
import type { Side } from '../../types'
import { cone, cyl, lathe, palette, pedestal, sphere, torus, cached } from './kit'

export function Queen({ side }: { side: Side }) {
  const p = palette(side)
  return (
    <group>
      <mesh geometry={pedestal('queen', 1)} material={p.body} castShadow receiveShadow />
      <mesh
        geometry={lathe('queen-gown', [
          [0, 0.2],
          [0.28, 0.2],
          [0.24, 0.34],
          [0.18, 0.52],
          [0.115, 0.66], // waist
          [0.17, 0.79], // shoulders
          [0.10, 0.85],
          [0, 0.86],
        ], 20)}
        material={p.body}
        castShadow
      />
      <mesh geometry={torus('queen-belt', 0.13, 0.022, 18)} material={p.trim} position={[0, 0.65, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={sphere('queen-head', 0.095, 12)} material={p.light} position={[0, 0.94, 0]} castShadow />
      {side === 'w' ? (
        // Mountain heroine: diadem of Zagros peaks
        <group position={[0, 1.01, 0]}>
          <mesh geometry={torus('queen-diadem', 0.10, 0.018, 16)} material={p.trim} rotation={[Math.PI / 2, 0, 0]} />
          {[-0.08, -0.04, 0, 0.04, 0.08].map((x, i) => (
            <mesh
              key={i}
              geometry={cone(`queen-peak-${i}`, 0.022, 0.09 + (i === 2 ? 0.05 : 0), 6)}
              material={i === 2 ? p.glow : p.trim}
              position={[x, 0.055 + (i === 2 ? 0.025 : 0), 0]}
            />
          ))}
        </group>
      ) : (
        // Sorceress: dark hood + levitating crimson orb
        <group>
          <mesh geometry={cone('queen-hood', 0.14, 0.22, 14)} material={p.body} position={[0, 1.04, 0]} castShadow />
          <mesh
            geometry={cached('queen-orb', () => new THREE.OctahedronGeometry(0.062, 0))}
            material={p.glow}
            position={[0.21, 0.98, 0]}
            rotation={[0.4, 0.4, 0]}
          />
          <mesh geometry={cyl('queen-spire', 0.015, 0.02, 0.16, 8)} material={p.trim} position={[-0.19, 0.62, 0]} />
        </group>
      )}
    </group>
  )
}
