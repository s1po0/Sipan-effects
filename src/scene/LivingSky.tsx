import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useGameStore } from '../store/useGameStore'

const skyVertex = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const skyFragment = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uMid;
uniform vec3 uZenith;
uniform vec3 uSunColor;
uniform float uSunHeight;
uniform float uSunIntensity;
uniform float uStars;
uniform float uLightning;
uniform float uTime;
varying vec3 vWorldPos;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 dir = normalize(vWorldPos);
  float h = clamp(dir.y, -0.25, 1.0);
  vec3 col = mix(uHorizon, uMid, smoothstep(-0.08, 0.30, h));
  col = mix(col, uZenith, smoothstep(0.20, 0.88, h));
  vec3 sunDir = normalize(vec3(-0.42, uSunHeight, -0.80));
  float sun = max(dot(dir, sunDir), 0.0);
  col += uSunColor * pow(sun, 18.0) * uSunIntensity * 0.55;
  col += uSunColor * pow(sun, 220.0) * uSunIntensity * 1.8;
  if (uStars > 0.001 && h > 0.04) {
    vec3 cell = floor(dir * 175.0);
    float n = hash(cell);
    float star = step(0.9968, n) * smoothstep(0.04, 0.32, h);
    col += vec3(0.92, 0.94, 1.0) * star * uStars * (0.65 + 0.35 * sin(uTime * 2.1 + n * 70.0));
  }
  col += vec3(0.72, 0.82, 1.0) * uLightning * 0.5;
  gl_FragColor = vec4(col, 1.0);
}
`

interface Mood {
  horizon: THREE.Color
  mid: THREE.Color
  zenith: THREE.Color
  sunColor: THREE.Color
  sunHeight: number
  sunIntensity: number
  stars: number
  ambient: number
  sunLight: number
  fog: number
  fogColor: THREE.Color
  rockColor: THREE.Color
  snowColor: THREE.Color
  fireTarget: number
}

const DAWN: Mood = {
  horizon: new THREE.Color('#ffd693'),
  mid: new THREE.Color('#eda066'),
  zenith: new THREE.Color('#52769c'),
  sunColor: new THREE.Color('#ffe0a1'),
  sunHeight: 0.2,
  sunIntensity: 1.7,
  stars: 0.0,
  ambient: 1.0,
  sunLight: 3.1,
  fog: 0.0042,
  fogColor: new THREE.Color('#e9b786'),
  rockColor: new THREE.Color('#9a7660'),
  snowColor: new THREE.Color('#fff2dd'),
  fireTarget: 1,
}
const DUSK: Mood = {
  horizon: new THREE.Color('#f8ba76'),
  mid: new THREE.Color('#d0865f'),
  zenith: new THREE.Color('#405d80'),
  sunColor: new THREE.Color('#ffcf86'),
  sunHeight: 0.13,
  sunIntensity: 1.35,
  stars: 0.08,
  ambient: 0.92,
  sunLight: 2.6,
  fog: 0.006,
  fogColor: new THREE.Color('#c89573'),
  rockColor: new THREE.Color('#8a6a5c'),
  snowColor: new THREE.Color('#f9e7d2'),
  fireTarget: 0.58,
}
const STORM: Mood = {
  horizon: new THREE.Color('#5c2230'),
  mid: new THREE.Color('#241720'),
  zenith: new THREE.Color('#0a0810'),
  sunColor: new THREE.Color('#b83a46'),
  sunHeight: -0.04,
  sunIntensity: 0.2,
  stars: 0.15,
  ambient: 0.34,
  sunLight: 0.7,
  fog: 0.015,
  fogColor: new THREE.Color('#291620'),
  rockColor: new THREE.Color('#2e222a'),
  snowColor: new THREE.Color('#8a7480'),
  fireTarget: -0.1,
}

function mixMood(out: Mood, a: Mood, b: Mood, t: number) {
  out.horizon.copy(a.horizon).lerp(b.horizon, t)
  out.mid.copy(a.mid).lerp(b.mid, t)
  out.zenith.copy(a.zenith).lerp(b.zenith, t)
  out.sunColor.copy(a.sunColor).lerp(b.sunColor, t)
  out.fogColor.copy(a.fogColor).lerp(b.fogColor, t)
  out.rockColor.copy(a.rockColor).lerp(b.rockColor, t)
  out.snowColor.copy(a.snowColor).lerp(b.snowColor, t)
  out.sunHeight = THREE.MathUtils.lerp(a.sunHeight, b.sunHeight, t)
  out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t)
  out.stars = THREE.MathUtils.lerp(a.stars, b.stars, t)
  out.ambient = THREE.MathUtils.lerp(a.ambient, b.ambient, t)
  out.sunLight = THREE.MathUtils.lerp(a.sunLight, b.sunLight, t)
  out.fog = THREE.MathUtils.lerp(a.fog, b.fog, t)
  out.fireTarget = THREE.MathUtils.lerp(a.fireTarget, b.fireTarget, t)
}

interface Peak {
  x: number
  z: number
  height: number
  radius: number
  seed: number
  fireIndex: number
}

function makePeaks(): Peak[] {
  // A wide Zagros range behind the summit so snow caps and Newroz fires read
  // clearly above the board in portrait framing (16 peaks, one fire each).
  const heights = [6.2, 8.4, 7.1, 9.6, 7.8, 9.1, 6.9, 10.2, 7.4, 8.9, 6.6, 9.8, 7.2, 8.2, 9.4, 6.8]
  return heights.map((height, i) => {
    const angle = 0.08 + (i / (heights.length - 1)) * (Math.PI - 0.16)
    const row = i % 2 === 0 ? 0 : 1
    const dist = (row ? 36 : 27) + (i % 3) * 2.2
    return {
      x: Math.cos(angle) * dist,
      z: -Math.sin(angle) * dist,
      height: height + row * 1.4,
      radius: 3.1 + (i % 4) * 0.55,
      seed: i * 13 + 7,
      fireIndex: i,
    }
  })
}

const PANO_WARM = new THREE.Color('#ffd8a2')
const PANO_BRIGHT = new THREE.Color('#ffecbd')
const PANO_COLD = new THREE.Color('#8d3e48')

const panoramaVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const panoramaFragment = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec3 col = texture2D(uMap, vUv).rgb * uTint;
  float sideFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
  float bottomFade = smoothstep(0.08, 0.42, vUv.y);
  gl_FragColor = vec4(col, uOpacity * sideFade * bottomFade);
}
`

/** Soft radial ember glow used as a sprite above each lit Zagros peak. */
function fireGlowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62)
  g.addColorStop(0, 'rgba(255,248,210,1)')
  g.addColorStop(0.22, 'rgba(255,190,90,0.8)')
  g.addColorStop(0.55, 'rgba(255,105,32,0.32)')
  g.addColorStop(1, 'rgba(255,60,20,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function LivingSky() {
  const { scene } = useThree()
  const lowQuality = useGameStore((s) => s.lowQuality)
  const skyMat = useRef<THREE.ShaderMaterial>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const sun = useRef<THREE.DirectionalLight>(null)
  const fireLight = useRef<THREE.PointLight>(null)
  const rockMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#544a55', roughness: 0.95, flatShading: true }), [])
  const snowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c9c4d4', roughness: 0.8, flatShading: true }), [])
  const fireOuter = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff7a24', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), [])
  const fireInner = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), [])

  const uniforms = useMemo(() => ({
    uHorizon: { value: DUSK.horizon.clone() },
    uMid: { value: DUSK.mid.clone() },
    uZenith: { value: DUSK.zenith.clone() },
    uSunColor: { value: DUSK.sunColor.clone() },
    uSunHeight: { value: DUSK.sunHeight },
    uSunIntensity: { value: DUSK.sunIntensity },
    uStars: { value: DUSK.stars },
    uLightning: { value: 0 },
    uTime: { value: 0 },
  }), [])

  const current = useRef({
    score: 0,
    ignition: 0.35,
    lightning: 0,
    nextFlash: 4,
  })
  const targetMood = useMemo(() => ({
    horizon: new THREE.Color(), mid: new THREE.Color(), zenith: new THREE.Color(),
    sunColor: new THREE.Color(), fogColor: new THREE.Color(), rockColor: new THREE.Color(), snowColor: new THREE.Color(),
    sunHeight: 0, sunIntensity: 0, stars: 0, ambient: 0, sunLight: 0, fog: 0, fireTarget: 0,
  } as Mood), [])

  const peaks = useMemo(() => makePeaks(), [])
  const fireOuterRefs = useRef<Array<THREE.Mesh | null>>(Array(peaks.length).fill(null))
  const fireInnerRefs = useRef<Array<THREE.Mesh | null>>(Array(peaks.length).fill(null))
  const fireSpriteRefs = useRef<Array<THREE.Sprite | null>>(Array(peaks.length).fill(null))
  const fireThresholds = useMemo(() => Array.from({ length: peaks.length }, (_, i) => 0.05 + (i / peaks.length) * 0.7), [peaks.length])
  const glowTex = useMemo(() => fireGlowTexture(), [])

  // Optional user-supplied panorama at /public/background.jpg, tinted by the live evaluation.
  const [panorama, setPanorama] = useState<THREE.Texture | null>(null)
  const panoramaUniforms = useMemo(() => ({
    uMap: { value: null as THREE.Texture | null },
    uTint: { value: new THREE.Color('#ffd6a0') },
    uOpacity: { value: 0.72 },
  }), [])
  useEffect(() => {
    let alive = true
    new THREE.TextureLoader().load(
      '/background.jpg',
      (tex) => {
        if (!alive) { tex.dispose(); return }
        tex.colorSpace = THREE.SRGBColorSpace
        tex.wrapS = THREE.ClampToEdgeWrapping
        panoramaUniforms.uMap.value = tex
        setPanorama(tex)
      },
      undefined,
      () => { /* no panorama yet — the procedural Zagros sky remains */ },
    )
    return () => { alive = false }
  }, [panoramaUniforms])
  useEffect(() => () => { panorama?.dispose() }, [panorama])

  const fog = useMemo(() => new THREE.FogExp2('#c89573', 0.006), [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.4) // time-correct transitions even on low-fps devices
    const s = useGameStore.getState()
    const st = current.current

    // Engine evaluation is in White's perspective (-1..1).
    const gameOver = s.gameOver
    let targetScore = s.skyEnabled ? s.evalWhite : 0
    if (gameOver?.winner === 'w') targetScore = s.skyEnabled ? 1 : 0.35
    else if (gameOver?.winner === 'b') targetScore = s.skyEnabled ? -1 : 0.35
    if (!s.skyEnabled) targetScore = 0

    st.score = THREE.MathUtils.damp(st.score, targetScore, 1.1, dt)

    const t = (st.score + 1) / 2 // 0 = Zahhak storm, 0.5 = neutral dusk, 1 = Kawa dawn
    if (t < 0.5) mixMood(targetMood, STORM, DUSK, t * 2)
    else mixMood(targetMood, DUSK, DAWN, (t - 0.5) * 2)

    // Newroz fires follow Kawa's triumph / fade with Zahhak's; peak-by-peak cascade.
    let fireTarget = s.skyEnabled ? targetMood.fireTarget : 0.35
    if (gameOver?.kind === 'checkmate') fireTarget = gameOver.winner === 'w' ? 1 : 0
    else if (!s.skyEnabled) fireTarget = 0.35
    st.ignition = THREE.MathUtils.damp(st.ignition, fireTarget, gameOver ? 0.48 : 1.2, dt)

    // Lightning in Zahhak's storm
    if (s.skyEnabled && st.score < -0.22) {
      st.nextFlash -= dt
      if (st.nextFlash <= 0) {
        st.lightning = 0.8 + Math.random() * 0.6
        st.nextFlash = 2.5 + Math.random() * 5.5
      }
    }
    st.lightning = THREE.MathUtils.damp(st.lightning, 0, 7, dt)

    // Apply to sky shader
    const u = uniforms
    u.uHorizon.value.lerp(targetMood.horizon, (1 - Math.exp(-2.4 * dt)))
    u.uMid.value.lerp(targetMood.mid, (1 - Math.exp(-2.4 * dt)))
    u.uZenith.value.lerp(targetMood.zenith, (1 - Math.exp(-2.4 * dt)))
    u.uSunColor.value.lerp(targetMood.sunColor, (1 - Math.exp(-2.4 * dt)))
    u.uSunHeight.value = THREE.MathUtils.damp(u.uSunHeight.value, targetMood.sunHeight, 1.2, dt)
    u.uSunIntensity.value = THREE.MathUtils.damp(u.uSunIntensity.value, targetMood.sunIntensity, 1.2, dt)
    u.uStars.value = THREE.MathUtils.damp(u.uStars.value, targetMood.stars, 1.2, dt)
    u.uLightning.value = st.lightning
    u.uTime.value += dt

    // Scene lighting & fog
    if (ambient.current) ambient.current.intensity = THREE.MathUtils.damp(ambient.current.intensity, targetMood.ambient, 1.5, dt)
    if (sun.current) {
      sun.current.intensity = THREE.MathUtils.damp(sun.current.intensity, targetMood.sunLight, 1.5, dt) + st.lightning * 2.2
      sun.current.color.lerp(targetMood.sunColor, (1 - Math.exp(-2.2 * dt)))
      sun.current.position.set(-12, 7 + targetMood.sunHeight * 16, -20)
    }
    fog.color.lerp(targetMood.fogColor, (1 - Math.exp(-2.2 * dt)))
    fog.density = THREE.MathUtils.damp(fog.density, targetMood.fog, 1.2, dt)
    if (scene.fog !== fog) scene.fog = fog
    rockMat.color.lerp(targetMood.rockColor, (1 - Math.exp(-2.2 * dt)))
    snowMat.color.lerp(targetMood.snowColor, (1 - Math.exp(-2.2 * dt)))

    // Peak-by-peak ignition (one ref per peak, so every fire can go out)
    let totalFire = 0
    for (let i = 0; i < peaks.length; i++) {
      const outer = fireOuterRefs.current[i]
      const inner = fireInnerRefs.current[i]
      if (!outer || !inner) continue
      const peakOn = THREE.MathUtils.smoothstep(st.ignition, fireThresholds[i] - 0.08, fireThresholds[i] + 0.08)
      totalFire += peakOn
      const flicker = 0.88 + 0.12 * Math.sin(u.uTime.value * (7 + i) + i * 2.3)
      const scale = Math.max(0.001, peakOn * flicker)
      outer.scale.set(scale, scale * (1.15 + 0.1 * Math.sin(u.uTime.value * 9 + i)), scale)
      inner.scale.set(scale * 0.62, scale * 0.85, scale * 0.62)
      outer.visible = peakOn > 0.04
      inner.visible = peakOn > 0.04
      const sprite = fireSpriteRefs.current[i]
      if (sprite) {
        const s = Math.max(0.001, peakOn * (3.3 + 0.25 * Math.sin(u.uTime.value * 6 + i)))
        sprite.scale.set(s, s * 1.15, 1)
        ;(sprite.material as THREE.SpriteMaterial).opacity = peakOn * 0.58
        sprite.visible = peakOn > 0.04
      }
    }
    fireOuter.opacity = 0.65 + 0.2 * Math.sin(u.uTime.value * 5)
    if (panoramaUniforms.uMap.value) {
      panoramaUniforms.uTint.value
        .copy(PANO_WARM)
        .lerp(PANO_BRIGHT, Math.max(0, st.score) * 0.6)
        .lerp(PANO_COLD, Math.max(0, -st.score) * 0.85)
      panoramaUniforms.uOpacity.value = 0.55 + 0.25 * (1 - (st.score + 1) / 2)
    }
    if (fireLight.current) {
      fireLight.current.intensity = THREE.MathUtils.damp(fireLight.current.intensity, (totalFire / peaks.length) * 4.2, 2, dt)
    }
  })

  return (
    <group>
      <mesh scale={100}>
        <sphereGeometry args={[1, 32, 20]} />
        <shaderMaterial
          ref={skyMat}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
          uniforms={uniforms}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>

      <ambientLight ref={ambient} intensity={0.55} color="#ffe6cf" />
      <hemisphereLight args={['#ffdcb8', '#2c2030', 0.5]} />
      <directionalLight
        ref={sun}
        position={[-12, 10, -20]}
        intensity={1.5}
        color="#ffd2a0"
        castShadow={!lowQuality}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-camera-near={1}
        shadow-camera-far={60}
      />
      {/* Crimson rim lights pick out glossy obsidian details from behind Zahhak's army */}
      <directionalLight position={[11, 6.5, -22]} color="#ff3b4a" intensity={2.1} />
      <directionalLight position={[-13, 4.5, -19]} color="#ff6a3c" intensity={1.15} />
      <pointLight ref={fireLight} position={[0, 4.5, 0]} color="#ff8a3c" intensity={1.2} distance={28} decay={1.8} />

      {panorama && (
        <mesh position={[0, 11, 0]} renderOrder={-1}>
          <cylinderGeometry args={[92, 92, 62, 48, 1, true, Math.PI * 0.58, Math.PI * 0.84]} />
          <shaderMaterial
            vertexShader={panoramaVertex}
            fragmentShader={panoramaFragment}
            uniforms={panoramaUniforms}
            side={THREE.BackSide}
            transparent
            depthWrite={false}
            fog={false}
          />
        </mesh>
      )}

      {/* Grounded Zagros range — crags extend far below the horizon, with snow caps and Newroz beacons */}
      {peaks.map((p, i) => {
        const coneH = p.height + 18
        const baseRadius = p.radius * 3.8
        const slope = baseRadius / coneH
        const capH = p.height * 0.42
        const sx = 1 + (p.seed % 3) * 0.12
        const sz = 0.8 + (p.seed % 4) * 0.1
        return (
          <group key={i} position={[p.x, -1.2, p.z]}>
            <mesh
              material={rockMat}
              position={[0, p.height - coneH * 0.5, 0]}
              rotation={[0, p.seed, 0]}
              scale={[sx, 1, sz]}
              receiveShadow
            >
              <coneGeometry args={[baseRadius, coneH, 6 + (i % 3)]} />
            </mesh>
            <mesh
              material={snowMat}
              position={[0, p.height - capH * 0.5, 0]}
              rotation={[0, p.seed, 0]}
              scale={[sx, 1, sz]}
            >
              <coneGeometry args={[slope * capH * 1.04, capH, 6 + (i % 3)]} />
            </mesh>
            {/* Newroz fire beacon on each peak */}
            <group position={[0, p.height + 0.7, 0]}>
              <mesh
                ref={(m) => { fireOuterRefs.current[p.fireIndex] = m }}
                material={fireOuter}
              >
                <coneGeometry args={[0.72, 2.6, 7]} />
              </mesh>
              <mesh
                ref={(m) => { fireInnerRefs.current[p.fireIndex] = m }}
                material={fireInner}
                position={[0, -0.25, 0]}
              >
                <coneGeometry args={[0.4, 1.75, 7]} />
              </mesh>
              <sprite
                ref={(m) => { fireSpriteRefs.current[p.fireIndex] = m }}
                position={[0, 0.8, 0]}
                scale={[4.6, 5.5, 1]}
              >
                <spriteMaterial
                  map={glowTex}
                  color="#ffb35c"
                  transparent
                  opacity={0}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  fog={false}
                />
              </sprite>
            </group>
          </group>
        )
      })}

      {/* Summit plateau below the carved block — leaves the front face and kilim rugs visible */}
      <mesh position={[0, -2.3, 0]} receiveShadow material={rockMat}>
        <cylinderGeometry args={[8.5, 11.5, 1.1, 12]} />
      </mesh>
      <mesh position={[0, -3.45, 0]} material={rockMat}>
        <cylinderGeometry args={[11.2, 16, 3.2, 10]} />
      </mesh>
      {/* Broad mountain massif connecting summit to the distant peaks */}
      <mesh position={[0, -12.5, -14]} material={rockMat}>
        <cylinderGeometry args={[38, 58, 20, 16]} />
      </mesh>
    </group>
  )
}
