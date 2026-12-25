import { useEffect, useState } from 'react'
import * as THREE from 'three'
import type { PieceKind, Side } from '../../types'

/** World height of each figure; width follows the image's own aspect ratio. */
const HEIGHT: Record<PieceKind, number> = { k: 1.75, q: 1.62, b: 1.48, n: 1.3, r: 1.36, p: 1.08 }

interface SpriteAsset {
  material: THREE.SpriteMaterial
  aspect: number
  alphaAt: (u: number, v: number) => number
}

const cache = new Map<string, Promise<SpriteAsset>>()

function load(key: string): Promise<SpriteAsset> {
  let asset = cache.get(key)
  if (!asset) {
    asset = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}pieces/${key}.webp`).then((map) => {
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 4
      const img = map.image as HTMLImageElement
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0)
      const pixels = ctx.getImageData(0, 0, img.width, img.height).data
      return {
        material: new THREE.SpriteMaterial({ map, alphaTest: 0.35, transparent: true, toneMapped: false, fog: false }),
        aspect: img.width / img.height,
        alphaAt: (u, v) => {
          const x = Math.min(img.width - 1, Math.max(0, Math.floor(u * img.width)))
          const y = Math.min(img.height - 1, Math.max(0, Math.floor((1 - v) * img.height)))
          return pixels[(y * img.width + x) * 4 + 3]
        },
      }
    })
    cache.set(key, asset)
  }
  return asset
}

/** Painted figure that always faces the camera. Shows `fallback` until the image loads. */
export function SpritePiece({ side, type, fallback }: { side: Side; type: PieceKind; fallback: JSX.Element }) {
  const [asset, setAsset] = useState<SpriteAsset | null>(null)

  useEffect(() => {
    let alive = true
    setAsset(null)
    load(`${side}${type}`).then((a) => { if (alive) setAsset(a) }).catch(() => {})
    return () => { alive = false }
  }, [side, type])

  if (!asset) return fallback

  const height = HEIGHT[type]
  return (
    <sprite
      material={asset.material}
      center-x={0.5}
      center-y={0.07}
      scale={[height * asset.aspect, height, 1]}
      // Taps on the transparent padding go through to whatever is behind.
      raycast={function (this: THREE.Sprite, raycaster, hits) {
        const found: THREE.Intersection[] = []
        THREE.Sprite.prototype.raycast.call(this, raycaster, found)
        for (const hit of found) {
          if (hit.uv && asset.alphaAt(hit.uv.x, hit.uv.y) > 90) hits.push(hit)
        }
      }}
    />
  )
}
