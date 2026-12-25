import type { Side } from '../../types'
import { box, cyl, lathe, palette, pedestal } from './kit'

export function Rook({ side }: { side: Side }) {
  const p = palette(side)
  // Erbil Citadel: broad tell (mound) + crenellated round tower
  return (
    <group>
      <mesh geometry={pedestal('rook', 1)} material={p.body} castShadow receiveShadow />
      <mesh
        geometry={lathe('rook-mound', [
          [0, 0.2],
          [0.30, 0.2],
          [0.28, 0.28],
          [0.23, 0.35],
          [0.21, 0.38],
          [0, 0.38],
        ], 16)}
        material={p.body}
        castShadow
      />
      <mesh geometry={cyl('rook-tower', 0.185, 0.215, 0.38, 10)} material={p.body} position={[0, 0.56, 0]} castShadow />
      <mesh geometry={cyl('rook-band', 0.205, 0.205, 0.045, 10)} material={p.trim} position={[0, 0.70, 0]} />
      <mesh geometry={cyl('rook-crown-base', 0.225, 0.195, 0.09, 10)} material={p.body} position={[0, 0.79, 0]} castShadow />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2
        return (
          <mesh
            key={i}
            geometry={box('rook-merlon', 0.085, 0.095, 0.07)}
            material={p.body}
            position={[Math.cos(a) * 0.19, 0.88, Math.sin(a) * 0.19]}
            rotation={[0, -a, 0]}
            castShadow
          />
        )
      })}
      {/* Arrow slits */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <mesh
            key={i}
            geometry={box('rook-slit', 0.025, 0.11, 0.02)}
            material={p.trim}
            position={[Math.cos(a) * 0.198, 0.56, Math.sin(a) * 0.198]}
            rotation={[0, -a, 0]}
          />
        )
      })}
      <mesh geometry={cyl('rook-finial', 0.05, 0.05, 0.04, 10)} material={p.glow} position={[0, 0.86, 0]} />
    </group>
  )
}
