import * as THREE from 'three'
import type { Side } from '../../types'
import { box, cone, cyl, lathe, palette, pedestal, sphere, torus, tube, cached } from './kit'

export function King({ side, check = false }: { side: Side; check?: boolean }) {
  const p = palette(side)
  return (
    <group>
      <mesh geometry={pedestal('king', 1.06)} material={p.body} castShadow receiveShadow />
      <mesh geometry={torus('king-ring', 0.285, 0.022, 20)} material={p.trim} position={[0, 0.195, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh
        geometry={lathe('king-torso', [
          [0, 0.2],
          [0.25, 0.2],
          [0.22, 0.42],
          [0.19, 0.68],
          [0.24, 0.86], // broad shoulders
          [0.14, 0.94],
          [0, 0.95],
        ], 20)}
        material={p.body}
        castShadow
      />
      <mesh geometry={box('king-pauldron', 0.54, 0.10, 0.24)} material={p.trim} position={[0, 0.87, 0]} castShadow />
      <mesh geometry={sphere('king-head', 0.105, 14)} material={p.light} position={[0, 1.05, 0]} castShadow />
      <mesh geometry={torus('king-crown', 0.112, 0.026, 16)} material={p.trim} position={[0, 1.13, 0]} rotation={[Math.PI / 2, 0, 0]} />
      {side === 'w' ? (
        // Kawa the Blacksmith: raised hammer
        <group position={[0.26, 0.92, 0.02]} rotation={[0, 0, -0.32]}>
          <mesh geometry={cyl('kawa-handle', 0.022, 0.025, 0.48, 8)} material={p.trim} position={[0, 0.24, 0]} castShadow />
          <mesh geometry={box('kawa-hammer', 0.26, 0.13, 0.14)} material={p.body} position={[0, 0.48, 0]} castShadow />
          <mesh geometry={box('kawa-hammer-band', 0.28, 0.035, 0.155)} material={p.glow} position={[0, 0.48, 0]} />
        </group>
      ) : (
        // Zahhak: two shoulder serpents with glowing eyes
        <group>
          {[-1, 1].map((dir) => (
            <group key={dir}>
              <mesh
                geometry={tube(`zahhak-neck-${dir}`, new THREE.CatmullRomCurve3([
                  new THREE.Vector3(dir * 0.22, 0.88, 0),
                  new THREE.Vector3(dir * 0.34, 1.02, 0.04),
                  new THREE.Vector3(dir * 0.27, 1.20, -0.02),
                  new THREE.Vector3(dir * 0.36, 1.32, 0.05),
                ]), 0.038, 14)}
                material={p.body}
                castShadow
              />
              <mesh
                geometry={cone('zahhak-serpent-head', 0.065, 0.15, 8)}
                material={p.accent}
                position={[dir * 0.38, 1.34, 0.06]}
                rotation={[0, 0, dir * -0.5]}
              />
              <mesh geometry={sphere('zahhak-eye', 0.018, 8)} material={p.glow} position={[dir * 0.40, 1.35, 0.11]} />
            </group>
          ))}
        </group>
      )}
      {check && (
        <group position={[0, 0.78, 0]}>
          <mesh
            geometry={cached('check-aura', () => new THREE.SphereGeometry(0.46, 16, 12))}
          >
            <meshBasicMaterial color="#ff2d3d" transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          <pointLight color="#ff2b3a" intensity={2.4} distance={2.4} />
        </group>
      )}
    </group>
  )
}
