import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { playSound } from '../audio/sound'
import { useGameStore } from '../store/useGameStore'
import { duelPalette, getDuelMove, type DuelMove } from './duels'
import type { MoveAnimation } from '../types'
import { squarePos } from './coords'

const MAX_SHARDS = 28
const MAX_SPARKS = 48
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const seg = (u: number, a: number, b: number) => clamp01((u - a) / Math.max(0.001, b - a))

function seeded(seed: number, count: number) {
  // Deterministic pseudo-random particles for each numbered duel move.
  let s = (seed * 2654435761) >>> 0
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.42
    const sp = 0.65 + rand() * 2.05
    return {
      vx: Math.cos(a) * sp,
      vy: 0.9 + rand() * 2.5,
      vz: Math.sin(a) * sp,
      spin: 3 + rand() * 10,
      size: 0.04 + rand() * 0.07,
      delay: rand() * 0.16,
    }
  })
}

/**
 * Data-driven impact spectacle for all 100 Newroz capture choreographies.
 * Each duel selects its weapon arc, ground motif, shards, sparks and audio
 * from its catalogue entry (src/scene/duels.ts).
 */
function CaptureDuel({ anim, flipped, soundEnabled, move }: {
  anim: MoveAnimation
  flipped: boolean
  soundEnabled: boolean
  move: DuelMove
}) {
  const flashRef = useRef<THREE.Mesh>(null)
  const coreRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const ring2Ref = useRef<THREE.Mesh>(null)
  const runeRef = useRef<THREE.Mesh>(null)
  const discRef = useRef<THREE.Mesh>(null)
  const beamRef = useRef<THREE.Mesh>(null)
  const scorchRef = useRef<THREE.Mesh>(null)
  const boltRef = useRef<THREE.Group>(null)
  const slashRef = useRef<THREE.Group>(null)
  const lanceRef = useRef<THREE.Mesh>(null)
  const shardsRef = useRef<THREE.InstancedMesh>(null)
  const pillarsRef = useRef<THREE.InstancedMesh>(null)
  const sparksRef = useRef<THREE.Points>(null)
  const fired = useRef(false)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const { origin, dir, palette } = useMemo(() => {
    const [sx, , sz] = squarePos(anim.from, flipped)
    const [dx, , dz] = squarePos(anim.capturedSquare ?? anim.to, flipped)
    const vx = dx - sx
    const vz = dz - sz
    const d = Math.hypot(vx, vz) || 1
    return {
      origin: new THREE.Vector3(dx - (vx / d) * 0.22, 0.82, dz - (vz / d) * 0.22),
      dir: { x: vx / d, z: vz / d },
      palette: duelPalette(anim.color),
    }
  }, [anim.from, anim.to, anim.capturedSquare, anim.color, flipped])

  const shardSeeds = useMemo(() => seeded(move.id * 7 + 3, MAX_SHARDS), [move.id])
  const sparkSeeds = useMemo(() => seeded(move.id * 13 + 11, MAX_SPARKS), [move.id])
  const sparkPositions = useMemo(() => new Float32Array(MAX_SPARKS * 3), [])
  const shockDir = useMemo(() => Math.atan2(dir.x, dir.z), [dir.x, dir.z])

  const mats = useMemo(() => {
    const additive = (color: string) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    })
    return {
      flash: additive(palette.primary),
      core: additive(palette.core),
      ring: additive(palette.primary),
      ring2: additive(palette.secondary),
      rune: additive(palette.primary),
      disc: additive(palette.secondary),
      beam: additive(palette.core),
      bolt: additive(palette.core),
      slash: additive(palette.primary),
      slashCore: additive(palette.core),
      lance: additive(palette.core),
      scorch: new THREE.MeshBasicMaterial({
        color: anim.color === 'w' ? '#3a1e06' : '#2a0603',
        transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      }),
      shards: new THREE.MeshStandardMaterial({
        color: '#ffffff', roughness: 0.38, metalness: 0.28,
        emissive: anim.color === 'w' ? '#3a2208' : '#3a0802', emissiveIntensity: 0.55,
        transparent: true, opacity: 1,
      }),
      pillars: new THREE.MeshStandardMaterial({
        color: anim.color === 'w' ? '#cfa862' : '#3b2b33',
        emissive: palette.primary, emissiveIntensity: 0.55,
        roughness: 0.45, metalness: 0.3, transparent: true, opacity: 0,
      }),
      sparks: new THREE.PointsMaterial({
        color: palette.primary, size: 0.095, sizeAttenuation: true,
        transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      }),
    }
  }, [palette, anim.color])

  useEffect(() => {
    const shards = shardsRef.current
    if (!shards) return
    for (let i = 0; i < MAX_SHARDS; i++) {
      shards.setColorAt(i, palette.victim[i % palette.victim.length])
    }
    if (shards.instanceColor) shards.instanceColor.needsUpdate = true
  }, [palette])

  const iu = move.impactU
  const impactT = (u: number) => (u - iu) / Math.max(0.001, 1 - iu)
  const bladeMotion = ['slash', 'cleave', 'whirl'].includes(move.finisher)
  const lanceMotion = ['thrust', 'impale'].includes(move.finisher)
  const heavyMotion = ['smash', 'crush', 'stampede'].includes(move.finisher)
  const energyMotion = ['blast', 'beam'].includes(move.finisher)
  const motif = move.motif

  useFrame(() => {
    const u = clamp01((performance.now() - anim.startedAt) / anim.duration)
    if (!fired.current && u >= iu) {
      fired.current = true
      playSound(move.weapon, soundEnabled, 1, move.id)
      playSound('clash', soundEnabled, 0.55, move.id)
      if (['shatter', 'split', 'crumble', 'burst', 'collapse'].includes(move.defeat)) {
        playSound('shatter', soundEnabled, 0.85, move.id)
      }
    }
    const it = impactT(u)
    const active = it > 0 && it < 1

    // Weapon arc / lance streak / heavy wave just before and during impact
    const slash = slashRef.current
    const slashP = seg(u, iu - 0.11, iu + 0.10)
    if (slash) {
      slash.visible = slashP > 0 && slashP < 1 && (bladeMotion || motif === 'spiral' || motif === 'lightning')
      if (slash.visible) {
        const s = (0.35 + easeOut(slashP) * 0.95) * (move.finisher === 'cleave' ? 1.22 : 1)
        slash.position.copy(origin)
        const sweep = move.finisher === 'whirl' || motif === 'spiral' ? slashP * Math.PI * 3 : slashP * 2.9 - 1.45
        slash.rotation.set(heavyMotion ? 0.8 : 0.24, shockDir + sweep, -0.35)
        slash.scale.setScalar(s)
        mats.slash.opacity = Math.sin(Math.PI * slashP) * (bladeMotion ? 0.92 : 0.62)
        mats.slashCore.opacity = Math.sin(Math.PI * slashP) * 0.65
      }
    }
    const lance = lanceRef.current
    if (lance) {
      lance.visible = slashP > 0 && slashP < 1 && (lanceMotion || motif === 'lightning')
      if (lance.visible) {
        const s = Math.sin(Math.PI * slashP)
        lance.position.set(origin.x + dir.x * 0.25 * slashP, origin.y, origin.z + dir.z * 0.25 * slashP)
        lance.rotation.set(Math.PI / 2 - 0.18, 0, shockDir)
        lance.scale.set(0.1 + s * 0.24, 0.4 + s * 1.25, 0.1 + s * 0.24)
        mats.lance.opacity = s * 0.85
      }
    }

    // Impact flash + white-hot core
    const flash = flashRef.current
    const core = coreRef.current
    const fp = seg(u, iu - 0.03, iu + 0.18)
    const flashScale = motif === 'sunDisc' || motif === 'goldFlare' ? 1.35 : heavyMotion ? 1.05 : 0.82
    if (flash) {
      flash.visible = fp > 0 && fp < 1
      if (flash.visible) {
        flash.position.copy(origin)
        flash.scale.setScalar((0.18 + Math.sin(Math.PI * fp) * 0.72) * flashScale)
        mats.flash.opacity = Math.sin(Math.PI * fp) * 0.88
      }
    }
    if (core) {
      core.visible = fp > 0 && fp < 0.72
      if (core.visible) {
        core.position.copy(origin)
        core.scale.setScalar(0.08 + Math.sin(Math.PI * fp / 0.72) * (energyMotion ? 0.42 : 0.28))
        mats.core.opacity = Math.sin(Math.PI * fp / 0.72) * 0.95
      }
    }

    // Ground shockwave rings
    const ring = ringRef.current
    if (ring) {
      const p = seg(u, iu, iu + 0.36)
      ring.visible = p > 0 && p < 1
      if (ring.visible) {
        ring.position.set(origin.x, 0.295, origin.z)
        ring.scale.setScalar(0.16 + easeOut(p) * (motif === 'shockwave' || motif === 'crater' ? 2.05 : 1.55))
        mats.ring.opacity = Math.pow(1 - p, 1.5) * 0.82
      }
    }
    const ring2 = ring2Ref.current
    if (ring2) {
      const p = seg(u, iu + 0.06, iu + 0.48)
      const enabled = motif === 'shockwave' || motif === 'runeBurst' || motif === 'sunDisc' || motif === 'crater'
      ring2.visible = enabled && p > 0 && p < 1
      if (ring2.visible) {
        ring2.position.set(origin.x, 0.298, origin.z)
        ring2.scale.setScalar(0.25 + easeOut(p) * 1.85)
        mats.ring2.opacity = Math.pow(1 - p, 1.6) * 0.68
      }
    }

    // Rotating rune seal
    const rune = runeRef.current
    if (rune) {
      const p = seg(u, iu, iu + 0.56)
      const enabled = motif === 'runeBurst' || motif === 'spiral' || motif === 'lightning'
      rune.visible = enabled && p > 0 && p < 1
      if (rune.visible) {
        rune.position.set(origin.x, 0.278, origin.z)
        rune.rotation.z += 0.026
        rune.scale.setScalar(0.62 + p * (motif === 'spiral' ? 0.65 : 0.22))
        mats.rune.opacity = Math.pow(1 - p, 2) * 0.62
      }
    }

    // Solar / lava disc + vertical light column
    const disc = discRef.current
    if (disc) {
      const p = seg(u, iu, iu + 0.46)
      const enabled = motif === 'sunDisc' || motif === 'goldFlare' || motif === 'lavaWave'
      disc.visible = enabled && p > 0 && p < 1
      if (disc.visible) {
        disc.position.set(origin.x, 0.30, origin.z)
        disc.scale.setScalar(0.2 + easeOut(p) * (motif === 'sunDisc' ? 1.9 : 1.35))
        mats.disc.opacity = Math.pow(1 - p, 1.3) * 0.62
      }
    }
    const beam = beamRef.current
    if (beam) {
      const p = seg(u, iu - 0.02, iu + 0.36)
      const enabled = motif === 'sunDisc' || motif === 'lightning' || motif === 'emberRain' || energyMotion
      beam.visible = enabled && p > 0 && p < 1
      if (beam.visible) {
        beam.position.set(origin.x, 1.15, origin.z)
        const w = Math.sin(Math.PI * p)
        beam.scale.set(0.24 + w * 0.22, 0.35 + w * 0.85, 0.24 + w * 0.22)
        mats.beam.opacity = w * (motif === 'sunDisc' || motif === 'lightning' ? 0.26 : 0.18)
      }
    }

    // Scorched ground mark
    const scorch = scorchRef.current
    if (scorch) {
      const p = seg(u, iu, iu + 0.65)
      const enabled = motif === 'crater' || motif === 'lavaWave' || motif === 'stonePillars'
      scorch.visible = enabled && p > 0 && p < 1
      if (scorch.visible) {
        scorch.position.set(origin.x, 0.282, origin.z)
        scorch.scale.setScalar(0.25 + easeOut(p) * 1.05)
        mats.scorch.opacity = Math.pow(1 - p, 1.8) * 0.55
      }
    }

    // Lightning bolt cluster
    const bolt = boltRef.current
    if (bolt) {
      const p = seg(u, iu - 0.03, iu + 0.22)
      bolt.visible = motif === 'lightning' && p > 0 && p < 1
      if (bolt.visible) {
        bolt.position.copy(origin)
        bolt.rotation.y = shockDir + p * 0.4
        bolt.scale.setScalar(0.7 + Math.sin(Math.PI * p) * 0.6)
        mats.bolt.opacity = Math.sin(Math.PI * p) * 0.92
      }
    }

    // Rising stone pillars around the fallen figurine
    const pillars = pillarsRef.current
    if (pillars) {
      const p = seg(u, iu, iu + 0.50)
      const enabled = motif === 'stonePillars' || motif === 'crater'
      pillars.visible = enabled && p > 0 && p < 1
      if (pillars.visible) {
        const rise = Math.sin(Math.PI * p)
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + move.id * 0.37
          const r = 0.45 + easeOut(p) * 0.55
          dummy.position.set(origin.x + Math.cos(a) * r, 0.28 + rise * (0.45 + (i % 2) * 0.22), origin.z + Math.sin(a) * r)
          dummy.rotation.set((i % 2 ? 0.14 : -0.14) * p, a, (i % 3 - 1) * 0.12 * p)
          dummy.scale.set(0.10 + (i % 2) * 0.04, rise * 0.85, 0.10 + (i % 2) * 0.04)
          dummy.updateMatrix()
          pillars.setMatrixAt(i, dummy.matrix)
        }
        pillars.instanceMatrix.needsUpdate = true
        mats.pillars.opacity = Math.pow(1 - p, 1.3) * 0.85
      }
    }

    // Defeat-specific 3D shard physics
    const shards = shardsRef.current
    if (shards) {
      const sec = Math.max(0, it) * 0.95
      shards.visible = active
      if (active) {
        const low = ['crumble', 'collapse', 'topple', 'split'].includes(move.defeat)
        const high = ['launch', 'vaporize', 'incinerate', 'burst'].includes(move.defeat)
        for (let i = 0; i < MAX_SHARDS; i++) {
          const s = shardSeeds[i]
          if (i >= move.shards) {
            dummy.scale.setScalar(0)
            dummy.updateMatrix()
            shards.setMatrixAt(i, dummy.matrix)
            continue
          }
          const k = clamp01((it - s.delay * 0.35) / (1 - s.delay * 0.35))
          const fade = 1 - easeOut(k)
          dummy.position.set(
            origin.x + s.vx * sec * (low ? 0.7 : high ? 1.25 : 1),
            Math.max(0.28, origin.y + s.vy * sec * (low ? 0.35 : high ? 1.6 : 1) - 3.8 * sec * sec),
            origin.z + s.vz * sec * (low ? 0.7 : high ? 1.25 : 1),
          )
          dummy.rotation.set(s.spin * sec, s.spin * sec * 0.7, s.spin * sec * 1.2)
          dummy.scale.setScalar(s.size * (0.35 + fade * 0.95))
          dummy.updateMatrix()
          shards.setMatrixAt(i, dummy.matrix)
        }
        shards.instanceMatrix.needsUpdate = true
        mats.shards.opacity = clamp01((1 - it) * 1.6)
      }
    }

    // Additive sparks / ember rain
    const sparks = sparksRef.current
    if (sparks) {
      const sec = Math.max(0, it) * 0.95
      sparks.visible = active
      if (active) {
        const rain = motif === 'emberRain'
        for (let i = 0; i < MAX_SPARKS; i++) {
          const s = sparkSeeds[i]
          if (i >= move.sparks) {
            sparkPositions[i * 3] = origin.x
            sparkPositions[i * 3 + 1] = -10
            sparkPositions[i * 3 + 2] = origin.z
            continue
          }
          if (rain) {
            sparkPositions[i * 3] = origin.x + s.vx * 0.85 * sec
            sparkPositions[i * 3 + 1] = Math.max(0.28, 0.82 + 2.4 * (s.delay + 0.15) - 3.4 * sec * sec * (0.6 + s.delay))
            sparkPositions[i * 3 + 2] = origin.z + s.vz * 0.85 * sec
          } else {
            sparkPositions[i * 3] = origin.x + s.vx * 1.25 * sec
            sparkPositions[i * 3 + 1] = Math.max(0.28, origin.y + s.vy * 1.1 * sec - 3.1 * sec * sec)
            sparkPositions[i * 3 + 2] = origin.z + s.vz * 1.25 * sec
          }
        }
        const attr = sparks.geometry.attributes.position as THREE.BufferAttribute
        attr.needsUpdate = true
        mats.sparks.opacity = Math.pow(1 - it, 1.4)
      }
    }
  })

  return (
    <group>
      <mesh ref={flashRef} material={mats.flash} visible={false}><icosahedronGeometry args={[0.62, 1]} /></mesh>
      <mesh ref={coreRef} material={mats.core} visible={false}><sphereGeometry args={[0.5, 12, 10]} /></mesh>
      <mesh ref={ringRef} material={mats.ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}><ringGeometry args={[0.72, 0.92, 40]} /></mesh>
      <mesh ref={ring2Ref} material={mats.ring2} rotation={[-Math.PI / 2, 0, 0]} visible={false}><ringGeometry args={[0.52, 0.62, 36]} /></mesh>
      <mesh ref={runeRef} material={mats.rune} rotation={[-Math.PI / 2, 0, 0]} visible={false}><torusGeometry args={[0.46, 0.018, 6, 32]} /></mesh>
      <mesh ref={discRef} material={mats.disc} rotation={[-Math.PI / 2, 0, 0]} visible={false}><circleGeometry args={[0.62, 32]} /></mesh>
      <mesh ref={beamRef} material={mats.beam} visible={false}><cylinderGeometry args={[0.16, 0.28, 2.2, 12, 1, true]} /></mesh>
      <mesh ref={scorchRef} material={mats.scorch} rotation={[-Math.PI / 2, 0, 0]} visible={false}><circleGeometry args={[0.92, 28]} /></mesh>
      <group ref={boltRef} visible={false}>
        {[-0.18, 0, 0.18].map((off, i) => (
          <mesh key={i} material={mats.bolt} position={[off, 0.65 + (i % 2) * 0.25, off * 0.4]} rotation={[0.12 * i, 0, (i - 1) * 0.35]}>
            <cylinderGeometry args={[0.018, 0.045, 1.9, 4]} />
          </mesh>
        ))}
      </group>
      <group ref={slashRef} visible={false}>
        <mesh material={mats.slash}><torusGeometry args={[0.62, 0.032, 6, 28, Math.PI * 1.05]} /></mesh>
        <mesh material={mats.slashCore} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.58, 0.012, 5, 24, Math.PI * 0.9]} /></mesh>
      </group>
      <mesh ref={lanceRef} material={mats.lance} visible={false}><coneGeometry args={[0.3, 1.4, 8]} /></mesh>
      <instancedMesh ref={shardsRef} args={[undefined, undefined, MAX_SHARDS]} material={mats.shards} visible={false}>
        <tetrahedronGeometry args={[1, 0]} />
      </instancedMesh>
      <instancedMesh ref={pillarsRef} args={[undefined, undefined, 4]} material={mats.pillars} visible={false}>
        <coneGeometry args={[1, 1.6, 5]} />
      </instancedMesh>
      <points ref={sparksRef} visible={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkPositions, 3]} />
        </bufferGeometry>
        <primitive object={mats.sparks} attach="material" />
      </points>
    </group>
  )
}

export function FightFx() {
  const anim = useGameStore((s) => s.animation)
  const flipped = useGameStore((s) => s.flipped)
  const soundEnabled = useGameStore((s) => s.soundEnabled)
  if (!anim || !anim.isCapture || !anim.capturedSquare) return null
  const move = getDuelMove(anim.duelId)
  if (!move) return null
  return <CaptureDuel key={anim.id} anim={anim} flipped={flipped} soundEnabled={soundEnabled} move={move} />
}
