import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useGameStore } from '../store/useGameStore'
import { Board } from './Board'
import { Effects } from './Effects'
import { LivingSky } from './LivingSky'
import { PieceLayer } from './PieceLayer'

const ORIGIN = new THREE.Vector3(0, 0, 0)

export function framing(aspect: number) {
  // Portrait phones: fit the entire board + kilim border horizontally and frame
  // the Zagros horizon in the top third by aiming slightly above the board.
  if (aspect < 0.78) {
    // Lower portrait-first camera: Zagros horizon in the top third,
    // entire carved block + kilim board in the middle.
    return {
      fov: 55,
      cam: new THREE.Vector3(0, 19.35, 14.6),
      target: new THREE.Vector3(0, 1.9, 0),
      top: new THREE.Vector3(0, 19.5, 0.02),
      maxDistance: 36,
    }
  }
  return {
    fov: 46,
    cam: new THREE.Vector3(0, 10.6, 13.4),
    target: new THREE.Vector3(0, 2.0, 0),
    top: new THREE.Vector3(0, 15.2, 0.02),
    maxDistance: 26,
  }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera, size } = useThree()
  const aspect = size.width / Math.max(1, size.height)
  const { fov, cam: normalCam, target: normalTarget, top: topCam } = framing(aspect)
  const topView = useGameStore((s) => s.topView)
  const cameraCue = useGameStore((s) => s.cameraCue)
  const restoredPose = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null)
  const restoring = useRef(false)
  const zoomPos = useRef(new THREE.Vector3())
  const prevTop = useRef(topView)

  useEffect(() => {
    const pc = camera as THREE.PerspectiveCamera
    if (pc.fov !== fov) {
      pc.fov = fov
      pc.updateProjectionMatrix()
    }
    if (controls.current && !useGameStore.getState().topView && !useGameStore.getState().cameraCue) {
      controls.current.target.copy(normalTarget)
      controls.current.update()
    }
  }, [fov, camera, controls, normalTarget])

  useEffect(() => {
    if (cameraCue) {
      if (controls.current) {
        restoredPose.current = {
          pos: camera.position.clone(),
          target: controls.current.target.clone(),
        }
      }
      restoring.current = false
    } else if (restoredPose.current) {
      restoring.current = true
    }
    if (prevTop.current && !topView) {
      restoredPose.current = { pos: normalCam.clone(), target: normalTarget.clone() }
      restoring.current = true
    }
    prevTop.current = topView
  }, [cameraCue, topView, camera, controls, normalCam, normalTarget])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const cue = useGameStore.getState().cameraCue
    const c = controls.current

    if (topView) {
      camera.position.lerp(topCam, 1 - Math.exp(-5 * dt))
      if (c) {
        c.target.lerp(ORIGIN, 1 - Math.exp(-5 * dt))
        c.update()
      }
      return
    }

    if (cue) {
      const elapsed = performance.now() - cue.startedAt
      if (elapsed > cue.duration) {
        useGameStore.getState().dismissCameraCue()
      } else {
        const p = elapsed / cue.duration
        // Move in close, hold through the fight, then pull back.
        const bump = Math.max(0, Math.min(1, p / 0.18, (1 - p) / 0.14)) * 0.85
        // Impact tremor synchronized with the selected duel's exact clash beat.
        const impactU = cue.impactU ?? 0.4
        const sp = Math.max(0, Math.min(1, (p - (impactU - 0.04)) / 0.18))
        const shake = sp > 0 && sp < 1 ? Math.sin(Math.PI * sp) * (cue.tremor ?? 0.085) : 0
        const target = new THREE.Vector3(...cue.target)
        zoomPos.current.copy(camera.position).lerp(target.clone().add(new THREE.Vector3(0, 6.2, 6.8)), bump)
        zoomPos.current.x += Math.sin(elapsed * 0.09) * shake
        zoomPos.current.y += Math.cos(elapsed * 0.11) * shake * 0.7
        camera.position.lerp(zoomPos.current, 0.45)
        if (c) {
          c.target.lerp(target, bump * 0.6)
          c.update()
        }
        return
      }
    }

    if (restoring.current && restoredPose.current) {
      camera.position.lerp(restoredPose.current.pos, 1 - Math.exp(-6 * dt))
      if (c) {
        c.target.lerp(restoredPose.current.target, 1 - Math.exp(-6 * dt))
        c.update()
      }
      if (camera.position.distanceTo(restoredPose.current.pos) < 0.05) {
        restoring.current = false
        restoredPose.current = null
      }
      return
    }

    // Smoothly return to the default framing when leaving top view
    if (camera.position.distanceTo(normalCam) < 0.06) return
    if (c && !c.enabled) return
  })

  return null
}

export function Scene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const lowQuality = useGameStore((s) => s.lowQuality)
  const topView = useGameStore((s) => s.topView)
  const cameraCue = useGameStore((s) => s.cameraCue)
  const initial = framing((typeof window !== 'undefined' ? window.innerWidth : 430) /
    Math.max(1, typeof window !== 'undefined' ? window.innerHeight : 932))

  return (
    <Canvas
      className="absolute inset-0 touch-none"
      shadows={!lowQuality}
      dpr={lowQuality ? [1, 1.25] : [1, 2]}
      gl={{
        antialias: !lowQuality,
        powerPreference: 'high-performance',
        alpha: false,
      }}
      camera={{ position: initial.cam.toArray(), fov: initial.fov, near: 0.1, far: 220 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.08
      }}
    >
      <LivingSky />
      <Board />
      <PieceLayer />
      <Effects />
      <OrbitControls
        ref={controls}
        enabled={!topView && !cameraCue}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minPolarAngle={0.18}
        maxPolarAngle={1.22}
        minAzimuthAngle={-0.95}
        maxAzimuthAngle={0.95}
        minDistance={8.5}
        maxDistance={initial.maxDistance}
        target={initial.target.toArray()}
      />
      <CameraRig controls={controls} />
    </Canvas>
  )
}
