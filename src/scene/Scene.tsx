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

const NORMAL_CAM = new THREE.Vector3(0, 9.6, 11.4)
const TOP_CAM = new THREE.Vector3(0, 15.2, 0.02)
const ORIGIN = new THREE.Vector3(0, 0, 0)

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree()
  const topView = useGameStore((s) => s.topView)
  const cameraCue = useGameStore((s) => s.cameraCue)
  const restoredPose = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null)
  const restoring = useRef(false)
  const zoomPos = useRef(new THREE.Vector3())
  const prevTop = useRef(topView)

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
      restoredPose.current = { pos: NORMAL_CAM.clone(), target: ORIGIN.clone() }
      restoring.current = true
    }
    prevTop.current = topView
  }, [cameraCue, topView, camera, controls])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const cue = useGameStore.getState().cameraCue
    const c = controls.current

    if (topView) {
      camera.position.lerp(TOP_CAM, 1 - Math.exp(-5 * dt))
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
        const bump = Math.sin(Math.PI * p) * 0.32
        const target = new THREE.Vector3(...cue.target)
        zoomPos.current.copy(camera.position).lerp(target.clone().add(new THREE.Vector3(0, 8.2, 9.0)), bump)
        camera.position.lerp(zoomPos.current, 0.45)
        if (c) {
          c.target.lerp(target.clone().multiplyScalar(0.38), bump * 0.5)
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
    if (camera.position.distanceTo(NORMAL_CAM) < 0.06) return
    if (c && !c.enabled) return
  })

  return null
}

export function Scene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const lowQuality = useGameStore((s) => s.lowQuality)
  const topView = useGameStore((s) => s.topView)
  const cameraCue = useGameStore((s) => s.cameraCue)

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
      camera={{ position: [0, 9.6, 11.4], fov: 42, near: 0.1, far: 220 }}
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
        maxPolarAngle={1.18}
        minAzimuthAngle={-0.95}
        maxAzimuthAngle={0.95}
        minDistance={8.5}
        maxDistance={18}
        target={[0, 0, 0]}
      />
      <CameraRig controls={controls} />
    </Canvas>
  )
}
