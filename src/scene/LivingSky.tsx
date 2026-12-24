import { useMemo, useRef } from 'react'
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
  horizon: new THREE.Color('#ffb978'),
  mid: new THREE.Color('#d87d68'),
  zenith: new THREE.Color('#2c5688'),
  sunColor: new THREE.Color('#ffd58a'),
  sunHeight: 0.22,
  sunIntensity: 1.35,
  stars: 0.0,
  ambient: 0.85,
  sunLight: 2.6,
  fog: 0.014,
  fogColor: new THREE.Color('#d79a79'),
  rockColor: new THREE.Color('#7c6158'),
  snowColor: new THREE.Color('#ffe8cf'),
  fireTarget: 1,
}
const DUSK: Mood = {
  horizon: new THREE.Color('#a46a72'),
  mid: new THREE.Color('#4b4263'),
  zenith: new THREE.Color('#172138'),
  sunColor: new THREE.Color('#d99b8e'),
  sunHeight: 0.08,
  sunIntensity: 0.55,
  stars: 0.45,
  ambient: 0.55,
  sunLight: 1.5,
  fog: 0.022,
  fogColor: new THREE.Color('#3d3243'),
  rockColor: new THREE.Color('#544a55'),
  snowColor: new THREE.Color('#c9c4d4'),
  fireTarget: 0.42,
}
const STORM: Mood = {
  horizon: new THREE.Color('#4a1b26'),
  mid: new THREE.Color('#1d121b'),
  zenith: new THREE.Color('#07060b'),
  sunColor: new THREE.Color('#9c2b3b'),
  sunHeight: -0.05,
  sunIntensity: 0.12,
  stars: 0.15,
  ambient: 0.22,
  sunLight: 0.45,
  fog: 0.045,
  fogColor: new THREE.Color('#1b0d15'),
  rockColor: new THREE.Color('#241b22'),
  snowColor: new THREE.Color('#5c4a55'),
  fireTarget: 0.02,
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
  const heights = [7.5, 10.2, 8.4, 12.0, 9.1, 11.4, 8.8, 13.2, 9.6, 10.8, 7.9, 11.9, 8.5, 10.3, 12.5, 9.2]
  return heights.map((height, i) => {
    const angle = (i / heights.length) * Math.PI * 2 + (i % 2 ? 0.08 : -0.05)
    const dist = 16 + (i % 3) * 4.2
    return {
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      height,
      radius: 3.6 + (i % 4) * 0.7,
      seed: i * 13 + 7,
      fireIndex: i % 7,
    }
  })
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
  const fireOuterRefs = useRef<Array<THREE.Mesh | null>>(Array(7).fill(null))
  const fireInnerRefs = useRef<Array<THREE.Mesh | null>>(Array(7).fill(null))
  const fireThresholds = useMemo(() => Array.from({ length: 7 }, (_, i) => i / 7), [])

  const fog = useMemo(() => new THREE.FogExp2('#3d3243', 0.022), [])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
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
    u.uHorizon.value.lerp(targetMood.horizon, Math.min(1, dt * 2.2))
    u.uMid.value.lerp(targetMood.mid, Math.min(1, dt * 2.2))
    u.uZenith.value.lerp(targetMood.zenith, Math.min(1, dt * 2.2))
    u.uSunColor.value.lerp(targetMood.sunColor, Math.min(1, dt * 2.2))
    u.uSunHeight.value = THREE.MathUtils.damp(u.uSunHeight.value, targetMood.sunHeight, 1.2, dt)
    u.uSunIntensity.value = THREE.MathUtils.damp(u.uSunIntensity.value, targetMood.sunIntensity, 1.2, dt)
    u.uStars.value = THREE.MathUtils.damp(u.uStars.value, targetMood.stars, 1.2, dt)
    u.uLightning.value = st.lightning
    u.uTime.value += dt

    // Scene lighting & fog
    if (ambient.current) ambient.current.intensity = THREE.MathUtils.damp(ambient.current.intensity, targetMood.ambient, 1.5, dt)
    if (sun.current) {
      sun.current.intensity = THREE.MathUtils.damp(sun.current.intensity, targetMood.sunLight, 1.5, dt) + st.lightning * 2.2
      sun.current.color.lerp(targetMood.sunColor, Math.min(1, dt * 2))
      sun.current.position.set(-12, 7 + targetMood.sunHeight * 16, -20)
    }
    fog.color.lerp(targetMood.fogColor, Math.min(1, dt * 2))
    fog.density = THREE.MathUtils.damp(fog.density, targetMood.fog, 1.2, dt)
    if (scene.fog !== fog) scene.fog = fog
    rockMat.color.lerp(targetMood.rockColor, Math.min(1, dt * 2))
    snowMat.color.lerp(targetMood.snowColor, Math.min(1, dt * 2))

    // Peak-by-peak ignition
    let totalFire = 0
    for (let i = 0; i < 7; i++) {
      const outer = fireOuterRefs.current[i]
      const inner = fireInnerRefs.current[i]
      if (!outer || !inner) continue
      const peakOn = THREE.MathUtils.smoothstep(st.ignition, fireThresholds[i] - 0.08, fireThresholds[i] + 0.08)
      totalFire += peakOn
      const flicker = 0.88 + 0.12 * Math.sin(u.uTime.value * (7 + i) + i * 2.3)
      const scale = Math.max(0.001, peakOn * flicker)
      outer.scale.set(scale, scale * (1.15 + 0.1 * Math.sin(u.uTime.value * 9 + i)), scale)
      inner.scale.set(scale * 0.62, scale * 0.85, scale * 0.62)
      outer.visible = peakOn > 0.02
      inner.visible = peakOn > 0.02
    }
    fireOuter.opacity = 0.55 + 0.25 * Math.sin(u.uTime.value * 5)
    if (fireLight.current) {
      fireLight.current.intensity = THREE.MathUtils.damp(fireLight.current.intensity, (totalFire / 7) * 3.2, 2, dt)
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
      <pointLight ref={fireLight} position={[0, 4.5, 0]} color="#ff8a3c" intensity={1.2} distance={28} decay={1.8} />

      {/* Zagros mountain ring — rugged low-poly crags with snow caps and Newroz beacons */}
      {peaks.map((p, i) => (
        <group key={i} position={[p.x, -1.2, p.z]}>
          <mesh
            material={rockMat}
            position={[0, p.height * 0.5, 0]}
            rotation={[0, p.seed, 0]}
            scale={[1 + (p.seed % 3) * 0.12, 1, 0.8 + (p.seed % 4) * 0.1]}
            receiveShadow
          >
            <coneGeometry args={[p.radius, p.height, 6 + (i % 3)]} />
          </mesh>
          <mesh
            material={snowMat}
            position={[0, p.height * 0.78, 0]}
            rotation={[0, p.seed, 0]}
            scale={[1 + (p.seed % 3) * 0.12, 1, 0.8 + (p.seed % 4) * 0.1]}
          >
            <coneGeometry args={[p.radius * 0.29, p.height * 0.28, 6 + (i % 3)]} />
          </mesh>
          {/* Newroz fire on 7 of the peaks */}
          {p.fireIndex < 7 && (
            <group position={[0, p.height * 0.92, 0]}>
              <mesh
                ref={(m) => { fireOuterRefs.current[p.fireIndex] = m }}
                material={fireOuter}
              >
                <coneGeometry args={[0.42, 1.7, 7]} />
              </mesh>
              <mesh
                ref={(m) => { fireInnerRefs.current[p.fireIndex] = m }}
                material={fireInner}
                position={[0, -0.15, 0]}
              >
                <coneGeometry args={[0.24, 1.15, 7]} />
              </mesh>
            </group>
          )}
        </group>
      ))}

      {/* Summit plateau beneath the board */}
      <mesh position={[0, -0.75, 0]} receiveShadow material={rockMat}>
        <cylinderGeometry args={[8.5, 11.5, 1.1, 12]} />
      </mesh>
      <mesh position={[0, -2.4, 0]} material={rockMat}>
        <cylinderGeometry args={[11.2, 16, 3.2, 10]} />
      </mesh>
    </group>
  )
}
