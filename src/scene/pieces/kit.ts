import * as THREE from 'three'
import type { Side } from '../../types'

const geoCache = new Map<string, THREE.BufferGeometry>()

export function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key)
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g as T
}

export function lathe(key: string, points: Array<[number, number]>, segments = 20) {
  return cached(key, () =>
    new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments),
  )
}

export function cyl(key: string, rt: number, rb: number, h: number, seg = 16) {
  return cached(key, () => new THREE.CylinderGeometry(rt, rb, h, seg))
}

export function box(key: string, w: number, h: number, d: number) {
  return cached(key, () => new THREE.BoxGeometry(w, h, d))
}

export function sphere(key: string, r: number, seg = 14) {
  return cached(key, () => new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)))
}

export function cone(key: string, r: number, h: number, seg = 12) {
  return cached(key, () => new THREE.ConeGeometry(r, h, seg))
}

export function torus(key: string, r: number, tube: number, seg = 20) {
  return cached(key, () => new THREE.TorusGeometry(r, tube, 8, seg))
}

export function extrude(key: string, shape: THREE.Shape, depth: number, bevel = 0.015) {
  return cached(key, () =>
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 8,
    }),
  )
}

export function tube(key: string, curve: THREE.Curve<THREE.Vector3>, radius: number, tubular = 16) {
  return cached(key, () => new THREE.TubeGeometry(curve, tubular, radius, 7, false))
}

// Shared material set — reused across every piece instance for draw-call efficiency.
const mats = {
  ivory: new THREE.MeshStandardMaterial({ color: '#e9dec8', roughness: 0.62, metalness: 0.08 }),
  ivoryLight: new THREE.MeshStandardMaterial({ color: '#f8f0de', roughness: 0.45, metalness: 0.05 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d6a141', roughness: 0.28, metalness: 0.78, emissive: '#4a2a05', emissiveIntensity: 0.28 }),
  goldGlow: new THREE.MeshStandardMaterial({ color: '#ffcf70', roughness: 0.2, metalness: 0.5, emissive: '#ff9c2a', emissiveIntensity: 1.1 }),
  // Glossy volcanic glass with deep crimson under-glow and clearcoat highlights
  // so carved details stay legible even in Zahhak's storm.
  obsidian: new THREE.MeshPhysicalMaterial({
    color: '#171420',
    roughness: 0.14,
    metalness: 0.58,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    emissive: '#3d0711',
    emissiveIntensity: 0.32,
  }),
  obsidianDark: new THREE.MeshPhysicalMaterial({
    color: '#0e0c14',
    roughness: 0.2,
    metalness: 0.5,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
    emissive: '#2a050c',
    emissiveIntensity: 0.28,
  }),
  crimson: new THREE.MeshStandardMaterial({ color: '#8e1d2c', roughness: 0.32, metalness: 0.55, emissive: '#b31224', emissiveIntensity: 0.55 }),
  crimsonGlow: new THREE.MeshStandardMaterial({ color: '#ff4b4b', roughness: 0.25, metalness: 0.2, emissive: '#ff1e32', emissiveIntensity: 1.5 }),
}

export interface PiecePalette {
  body: THREE.Material
  light: THREE.Material
  trim: THREE.Material
  glow: THREE.Material
  accent: THREE.Material
}

export function palette(side: Side): PiecePalette {
  return side === 'w'
    ? { body: mats.ivory, light: mats.ivoryLight, trim: mats.gold, glow: mats.goldGlow, accent: mats.gold }
    : { body: mats.obsidian, light: mats.obsidianDark, trim: mats.crimson, glow: mats.crimsonGlow, accent: mats.crimson }
}

/** Shared turned pedestal used by every piece — gives the army a unified silhouette. */
export function pedestal(key: string, scale = 1) {
  return lathe(`ped-${key}-${scale}`, [
    [0.0, 0.0],
    [0.31 * scale, 0.0],
    [0.33 * scale, 0.045 * scale],
    [0.30 * scale, 0.09 * scale],
    [0.25 * scale, 0.12 * scale],
    [0.24 * scale, 0.16 * scale],
    [0.27 * scale, 0.19 * scale],
    [0.22 * scale, 0.22 * scale],
    [0.0, 0.22 * scale],
  ], 24)
}

export function baseRing(key: string, radius: number, y: number) {
  return torus(`ring-${key}-${radius}-${y}`, radius, 0.018, 20)
}
