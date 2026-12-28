/**
 * Three.js renderer for the bundled low-poly people (people.glb).
 * One transparent WebGL canvas overlays the stage; poses come from the
 * deterministic physics in physics.ts, so preview and export agree.
 *
 * Body-part colours: the GLB carries a baked per-face `aCategory`
 * attribute (0 skin, 1 hair, 2 shirt, 3 pants, 4 shoes, 5 eyes). The
 * material is patched to repaint each category with the character's
 * chosen colour while keeping the texture's shading variation (and the
 * Waldo stripes when waldoPattern is on). Eyes are small 3D spheres
 * placed at the anchors stored in the GLB node extras.
 */
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { CharacterOverlay, Project } from '../types'
import { activeCharactersAt } from '../model/catalog'
import { characterHeightPct, characterPose } from './physics'

export interface PersonAssets {
  id: string
  geometry: THREE.BufferGeometry
  eyeL: THREE.Vector3
  eyeR: THREE.Vector3
  eyeRadius: number
  height: number
  width: number
  /** Shared atlas texture from the source mesh material. */
  map: THREE.Texture | null
}

let peoplePromise: Promise<Map<string, PersonAssets>> | null = null

export function loadPeople(): Promise<Map<string, PersonAssets>> {
  if (peoplePromise) return peoplePromise
  peoplePromise = (async () => {
    const url = `${import.meta.env.BASE_URL || '/'}models/people.glb`
    const gltf = await new GLTFLoader().loadAsync(url)
    const map = new Map<string, PersonAssets>()
    gltf.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const id = obj.name
      if (!id || map.has(id)) return
      obj.geometry.computeBoundingBox()
      // GLTFLoader lowercases unknown attribute names ('aCategory' ->
      // 'acategory'); restore the exact name the shader declares.
      const cat = obj.geometry.getAttribute('acategory') || obj.geometry.getAttribute('aCategory')
      if (cat) {
        obj.geometry.setAttribute('aCategory', cat)
        obj.geometry.deleteAttribute('acategory')
      }
      const bb = obj.geometry.boundingBox!
      const size = new THREE.Vector3()
      bb.getSize(size)
      const extras = (obj.userData || {}) as { eyeL?: number[]; eyeR?: number[]; eyeRadius?: number; height?: number }
      const mat = obj.material as THREE.MeshStandardMaterial
      map.set(id, {
        id,
        geometry: obj.geometry,
        eyeL: new THREE.Vector3(...(extras.eyeL ?? [0.03, 0.9, 0.08])),
        eyeR: new THREE.Vector3(...(extras.eyeR ?? [-0.03, 0.9, 0.08])),
        eyeRadius: extras.eyeRadius ?? 0.016,
        height: extras.height ?? size.y ?? 1,
        width: size.x || 0.3,
        map: mat?.map ?? null,
      })
    })
    return map
  })()
  peoplePromise.catch(() => { peoplePromise = null })
  return peoplePromise
}

interface PersonInstance {
  group: THREE.Group
  uniforms: Record<string, { value: THREE.Color | boolean }>
  eyeMat: THREE.MeshStandardMaterial
}

/** Build one character's mesh group (body + eye spheres) with repaintable colours. */
function buildPerson(assets: PersonAssets): PersonInstance {
  const uniforms: PersonInstance['uniforms'] = {
    uSkin: { value: new THREE.Color('#f1c27d') },
    uHair: { value: new THREE.Color('#232323') },
    uShirt: { value: new THREE.Color('#e02424') },
    uPants: { value: new THREE.Color('#1f2937') },
    uShoes: { value: new THREE.Color('#111111') },
    uPattern: { value: false },
  }
  const mat = new THREE.MeshStandardMaterial({
    map: assets.map ?? undefined,
    roughness: 0.85,
    metalness: 0,
    transparent: true,
  })
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'attribute float aCategory;\nvarying float vCat;\n' + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvCat = aCategory;',
    )
    shader.fragmentShader =
      'uniform vec3 uSkin;\nuniform vec3 uHair;\nuniform vec3 uShirt;\nuniform vec3 uPants;\nuniform vec3 uShoes;\nuniform bool uPattern;\nvarying float vCat;\n' +
      shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 catCol = uSkin;
        if (vCat > 3.5) catCol = uShoes;
        else if (vCat > 2.5) catCol = uPants;
        else if (vCat > 1.5) catCol = uShirt;
        else if (vCat > 0.5) catCol = uHair;
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        vec3 painted = catCol * (0.78 + 0.55 * lum);
        if (uPattern && vCat > 1.5 && vCat < 2.5) painted = diffuseColor.rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, painted, 0.97);
      }`,
    )
  }
  const body = new THREE.Mesh(assets.geometry, mat)
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#20242a', roughness: 0.25, metalness: 0, transparent: true })
  const eyeGeo = new THREE.SphereGeometry(assets.eyeRadius, 12, 10)
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat)
  eyeL.position.copy(assets.eyeL)
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat)
  eyeR.position.copy(assets.eyeR)
  const group = new THREE.Group()
  group.add(body, eyeL, eyeR)
  group.userData.mat = mat
  return { group, uniforms, eyeMat }
}

function applyColors(inst: PersonInstance, c: CharacterOverlay): void {
  ;(inst.uniforms.uSkin.value as THREE.Color).set(c.skin)
  ;(inst.uniforms.uHair.value as THREE.Color).set(c.hair)
  ;(inst.uniforms.uShirt.value as THREE.Color).set(c.shirt)
  ;(inst.uniforms.uPants.value as THREE.Color).set(c.pants)
  ;(inst.uniforms.uShoes.value as THREE.Color).set(c.shoes)
  inst.uniforms.uPattern.value = c.waldoPattern
  inst.eyeMat.color.set(c.eyes)
}

export class CharacterRenderer {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.OrthographicCamera
  private instances = new Map<string, PersonInstance & { personId: string }>()
  private assets: Map<string, PersonAssets> | null = null
  private projW = 1280
  private projH = 720

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    this.renderer.setClearColor(0x000000, 0)
    this.camera = new THREE.OrthographicCamera(-640, 640, 360, -360, 0.1, 100)
    this.camera.position.set(0, 0, 20)
    this.camera.lookAt(0, 0, 0)
    const amb = new THREE.AmbientLight(0xffffff, 1.05)
    const key = new THREE.DirectionalLight(0xffffff, 1.5)
    key.position.set(4, 7, 9)
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5)
    fill.position.set(-6, 2, 7)
    this.scene.add(amb, key, fill)
  }

  async ensureLoaded(): Promise<void> {
    if (!this.assets) this.assets = await loadPeople()
  }

  setSize(w: number, h: number, projW: number, projH: number): void {
    this.projW = projW
    this.projH = projH
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setSize(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), false)
    this.camera.left = -projW / 2
    this.camera.right = projW / 2
    this.camera.top = projH / 2
    this.camera.bottom = -projH / 2
    this.camera.updateProjectionMatrix()
  }

  render(project: Project, time: number): void {
    if (!this.assets) return
    const active = project.tracks?.characters === false ? [] : activeCharactersAt(project, time)
    const seen = new Set<string>()
    for (const c of active) {
      seen.add(c.id)
      const assets = this.assets.get(c.personId) || [...this.assets.values()][0]
      if (!assets) continue
      let inst = this.instances.get(c.id)
      if (!inst || inst.personId !== assets.id) {
        if (inst) this.disposeInstance(inst)
        inst = { ...buildPerson(assets), personId: assets.id }
        this.instances.set(c.id, inst)
        this.scene.add(inst.group)
      }
      applyColors(inst, c)
      const heightWorld = (characterHeightPct(c) / 100) * this.projH
      const widthWorld = heightWorld * (assets.width / Math.max(0.01, assets.height))
      const halfWidthPct = (widthWorld / this.projW) * 50
      const pose = characterPose(c, time, halfWidthPct)
      const s = heightWorld / Math.max(0.01, assets.height)
      const flipped = c.flipX !== pose.facingLeft
      inst.group.scale.set(flipped ? -s : s, s, s)
      inst.group.position.set((pose.x / 100 - 0.5) * this.projW, (0.5 - pose.y / 100) * this.projH, 0)
      inst.group.rotation.set(0, -0.28, (-pose.rotation * Math.PI) / 180)
      inst.group.visible = pose.visible
      const mat = inst.group.userData.mat as THREE.MeshStandardMaterial
      mat.opacity = pose.opacity
      inst.eyeMat.opacity = pose.opacity
    }
    for (const [id, inst] of [...this.instances]) {
      if (!seen.has(id)) {
        this.disposeInstance(inst)
        this.instances.delete(id)
      }
    }
    this.renderer.render(this.scene, this.camera)
  }

  private disposeInstance(inst: PersonInstance): void {
    this.scene.remove(inst.group)
    const mat = inst.group.userData.mat as THREE.Material | undefined
    mat?.dispose()
    inst.eyeMat.dispose()
    // Body geometry is shared between instances — only dispose the
    // per-instance eye-sphere geometry.
    inst.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === inst.eyeMat) o.geometry.dispose()
    })
  }

  dispose(): void {
    for (const inst of this.instances.values()) this.disposeInstance(inst)
    this.instances.clear()
    this.renderer.dispose()
  }
}

/* ---------------- person thumbnails for the picker ---------------- */

const thumbCache = new Map<string, string>()
let thumbRenderer: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera } | null = null

export async function personThumbnail(personId: string, colors: Partial<CharacterOverlay>): Promise<string> {
  const key = `${personId}|${colors.skin}|${colors.hair}|${colors.shirt}|${colors.pants}|${colors.shoes}|${colors.eyes}|${colors.waldoPattern}`
  const hit = thumbCache.get(key)
  if (hit) return hit
  const assets = (await loadPeople()).get(personId)
  if (!assets) return ''
  if (!thumbRenderer) {
    const canvas = document.createElement('canvas')
    canvas.width = 180
    canvas.height = 220
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true })
    renderer.setClearColor(0x000000, 0)
    const scene = new THREE.Scene()
    scene.add(new THREE.AmbientLight(0xffffff, 1.05))
    const key_light = new THREE.DirectionalLight(0xffffff, 1.5)
    key_light.position.set(4, 7, 9)
    scene.add(key_light)
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.62, -0.62, 0.1, 100)
    camera.position.set(0, 0.48, 20)
    camera.lookAt(0, 0.48, 0)
    thumbRenderer = { renderer, scene, camera }
  }
  const inst = buildPerson(assets)
  const full: CharacterOverlay = {
    id: 'thumb', personId, start: 0, duration: 1, x: 50, y: 50, scale: 1, mode: 'still',
    vx: 0, vy: 0, gravity: 0, bounce: 0, spin: 0, groundY: 96, flipX: false, opacity: 1,
    skin: colors.skin ?? '#f1c27d', hair: colors.hair ?? '#232323', shirt: colors.shirt ?? '#e02424',
    pants: colors.pants ?? '#1f2937', shoes: colors.shoes ?? '#111111', eyes: colors.eyes ?? '#20242a',
    waldoPattern: colors.waldoPattern ?? false,
  }
  applyColors(inst, full)
  inst.group.rotation.y = -0.28
  thumbRenderer.scene.add(inst.group)
  thumbRenderer.renderer.render(thumbRenderer.scene, thumbRenderer.camera)
  const url = (thumbRenderer.renderer.domElement as HTMLCanvasElement).toDataURL()
  thumbRenderer.scene.remove(inst.group)
  thumbCache.set(key, url)
  return url
}
