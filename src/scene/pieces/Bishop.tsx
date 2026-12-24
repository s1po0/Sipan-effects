import type { Side } from '../../types'
import { baseRing, cyl, lathe, palette, pedestal, sphere, torus, cone } from './kit'

export function Bishop({ side }: { side: Side }) {
  const p = palette(side)
  return (
    <group>
      <mesh geometry={pedestal('bishop', 0.94)} material={p.body} castShadow receiveShadow />
      <mesh geometry={baseRing('bishop', 0.26, 0.185)} material={p.trim} position={[0, 0.185, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh
        geometry={lathe('bishop-robe', [
          [0, 0.2],
          [0.20, 0.2],
          [0.175, 0.36],
          [0.13, 0.56],
          [0.16, 0.68], // shoulders
          [0.105, 0.74],
          [0, 0.75],
        ], 18)}
        material={p.body}
        castShadow
      />
      <mesh geometry={sphere('bishop-head', 0.09, 12)} material={p.light} position={[0, 0.82, 0]} castShadow />
      {/* Wise elder's turban / hood */}
      <mesh geometry={torus('bishop-turban', 0.095, 0.035, 14)} material={p.trim} position={[0, 0.89, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={cone('bishop-cap', 0.09, 0.11, 12)} material={p.body} position={[0, 0.95, 0]} />
      {/* Staff with finial */}
      <mesh geometry={cyl('bishop-staff', 0.014, 0.014, 0.68, 8)} material={p.trim} position={[0.19, 0.52, 0.02]} rotation={[0, 0, -0.08]} />
      <mesh geometry={sphere('bishop-finial', 0.04, 10)} material={p.glow} position={[0.215, 0.87, 0.02]} />
    </group>
  )
}
