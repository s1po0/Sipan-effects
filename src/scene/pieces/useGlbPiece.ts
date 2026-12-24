import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { PieceKind, Side } from '../../types'

/**
 * Optional user-supplied GLB models from /public/models/*.glb.
 * Drop a `manifest.json` there mapping piece codes (wk, bq, wp, ...) to filenames;
 * until then the procedural stone/gold/obsidian meshes are used unchanged.
 */
type PieceMap = Record<string, string>
let manifestPromise: Promise<PieceMap> | null = null
const templateCache = new Map<string, THREE.Group>()
const loader = new GLTFLoader()

function getManifest(): Promise<PieceMap> {
  if (!manifestPromise) {
    manifestPromise = fetch('/models/manifest.json')
      .then((r) => (r.ok ? r.json() : {}))
      .then((data: unknown) => {
        if (data && typeof data === 'object') {
          const obj = data as { pieces?: PieceMap } & PieceMap
          return (obj.pieces && typeof obj.pieces === 'object' ? obj.pieces : obj) as PieceMap
        }
        return {}
      })
      .catch(() => ({}))
  }
  return manifestPromise
}

function normalize(src: THREE.Group, height: number): THREE.Group {
  const root = new THREE.Group()
  const clone = src.clone(true)
  const box = new THREE.Box3().setFromObject(clone)
  const size = new THREE.Vector3()
  box.getSize(size)
  const scale = size.y > 0.001 ? height / size.y : 1
  clone.scale.multiplyScalar(scale)
  const scaledBox = new THREE.Box3().setFromObject(clone)
  const center = new THREE.Vector3()
  scaledBox.getCenter(center)
  clone.position.set(-center.x, -scaledBox.min.y, -center.z)
  clone.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      node.castShadow = true
      node.receiveShadow = true
    }
  })
  root.add(clone)
  return root
}

function getTemplate(url: string, height: number): Promise<THREE.Group> {
  const cached = templateCache.get(url)
  if (cached) return Promise.resolve(cached)
  return loader.loadAsync(url).then((gltf) => {
    const normalized = normalize(gltf.scene, height)
    templateCache.set(url, normalized)
    return normalized
  })
}

export function useGlbPiece(side: Side, type: PieceKind): THREE.Group | null {
  const [model, setModel] = useState<THREE.Group | null>(null)
  useEffect(() => {
    let alive = true
    const code = `${side === 'w' ? 'w' : 'b'}${type}`
    const long = `${side === 'w' ? 'white' : 'black'}-${type}`
    const height = type === 'p' ? 0.85 : type === 'k' ? 1.55 : type === 'q' ? 1.4 : 1.2
    getManifest().then((pieces) => {
      const url = pieces[code] || pieces[long] || pieces[`${side}-${type}`]
      if (!url) return undefined
      return getTemplate(url, height).then((tpl) => {
        if (alive) setModel(tpl.clone(true))
      })
    }).catch(() => {})
    return () => { alive = false }
  }, [side, type])
  return model
}
