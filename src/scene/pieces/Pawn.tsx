import type { Side } from '../../types'
import { baseRing, cyl, lathe, palette, pedestal, sphere, cone } from './kit'

export function Pawn({ side }: { side: Side }) {
  const p = palette(side)
  return (
    <group>
      <mesh geometry={pedestal('pawn', 0.78)} material={p.body} castShadow receiveShadow />
      <mesh geometry={baseRing('pawn', 0.245, 0.185)} material={p.trim} position={[0, 0.185, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh
        geometry={lathe('pawn-body', [
          [0, 0.2],
          [0.16, 0.2],
          [0.13, 0.3],
          [0.105, 0.42],
          [0.13, 0.47],
          [0.09, 0.5],
          [0, 0.5],
        ], 16)}
        material={p.body}
        castShadow
      />
      <mesh geometry={sphere('pawn-head', 0.085, 12)} material={p.light} position={[0, 0.575, 0]} castShadow />
      {/* Youth holding a torch */}
      <mesh geometry={cyl('pawn-torch', 0.016, 0.016, 0.34, 8)} material={p.trim} position={[0.15, 0.52, 0]} rotation={[0, 0, -0.16]} />
      <mesh geometry={cone('pawn-flame', 0.05, 0.13, 8)} material={p.glow} position={[0.18, 0.73, 0]} />
      <mesh geometry={sphere('pawn-flame-core', 0.03, 8)} material={p.glow} position={[0.18, 0.69, 0]} />
    </group>
  )
}
