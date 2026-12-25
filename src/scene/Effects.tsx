import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '../store/useGameStore'
import type { EmberBurst } from '../types'
import { squarePos } from './coords'
import { FightFx } from './FightFx'

const COUNT = 26

function EmberBurstMesh({ burst, flipped }: { burst: EmberBurst; flipped: boolean }) {
  const pointsRef = useRef<THREE.Points>(null)
  const matRef = useRef<THREE.PointsMaterial>(null)
  const { positions, velocities } = useMemo(() => {
    const positions = new Float32Array(COUNT * 3)
    const velocities = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2
      const speed = 0.5 + Math.random() * 1.5
      velocities[i * 3] = Math.cos(a) * speed
      velocities[i * 3 + 1] = 0.9 + Math.random() * 2.2
      velocities[i * 3 + 2] = Math.sin(a) * speed
    }
    return { positions, velocities }
  }, [])

  const origin = useMemo(() => {
    const [x, , z] = squarePos(burst.square, flipped)
    return new THREE.Vector3(x, 0.62, z)
  }, [burst.square, flipped])

  const geoRef = useRef<THREE.BufferGeometry>(null)

  useFrame(() => {
    const elapsed = (performance.now() - burst.startedAt) / 1000
    if (elapsed < 0) {
      if (pointsRef.current) pointsRef.current.visible = false
      return
    }
    if (pointsRef.current) pointsRef.current.visible = true
    if (elapsed > 1.25) {
      useGameStore.getState().removeBurst(burst.id)
      return
    }
    const pos = geoRef.current?.attributes.position as THREE.BufferAttribute | undefined
    if (!pos) return
    for (let i = 0; i < COUNT; i++) {
      const vx = velocities[i * 3]
      const vy = velocities[i * 3 + 1]
      const vz = velocities[i * 3 + 2]
      pos.setXYZ(
        i,
        origin.x + vx * elapsed,
        origin.y + vy * elapsed - 2.6 * elapsed * elapsed,
        origin.z + vz * elapsed,
      )
    }
    pos.needsUpdate = true
    if (matRef.current) matRef.current.opacity = Math.max(0, 1 - elapsed / 1.25)
  })

  return (
    <points ref={pointsRef}>
      <bufferGeometry ref={geoRef}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={matRef}
        color={burst.color === 'w' ? '#ffcf73' : '#ff5b3a'}
        size={0.11}
        sizeAttenuation
        transparent
        opacity={1}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

export function Effects() {
  const bursts = useGameStore((s) => s.bursts)
  const flipped = useGameStore((s) => s.flipped)
  return (
    <group>
      {bursts.map((b) => <EmberBurstMesh key={b.id} burst={b} flipped={flipped} />)}
      <FightFx />
    </group>
  )
}
