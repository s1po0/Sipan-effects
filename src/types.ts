/** Sipan Effects — shared project model.
 *  The same JSON shape is used by the web studio (this app) AND by the
 *  MCP server (mcp-server/core.mjs), so an AI agent and the user always
 *  edit exactly the same project. */

export type ClipKind = 'demo' | 'video' | 'image'
export type DemoScene = 'zagros-dawn' | 'zagros-sunset' | 'zagros-night' | 'erbil-skyline'
export type TransitionId = 'none' | 'fade' | 'slide' | 'zoom' | 'blur'
export type TextAnimation = 'none' | 'fade' | 'pop' | 'slide' | 'typewriter'
export type TextAlign = 'center' | 'right' | 'left'
export type MaskId = 'none' | 'ellipse' | 'diamond' | 'triangle' | 'heart' | 'star'
export type ClipFit = 'cover' | 'contain'
export type CaptionStyle = 'pill' | 'karaoke' | 'bold' | 'minimal'

/** One animation keyframe (OpenCut-style): absolute timeline time, any subset of animated values. */
export interface ClipKeyframe {
  id: string
  time: number
  opacity?: number
  scale?: number
  x?: number
  y?: number
  rotation?: number
}

export interface ClipCrop { top: number; right: number; bottom: number; left: number }

export interface Marker { id: string; time: number; label: string; color: string }

export interface TrackVisibility { video: boolean; texts: boolean; captions: boolean; characters?: boolean }

export interface Clip {
  id: string
  name: string
  kind: ClipKind
  /** Demo scene id when kind === 'demo'. */
  scene: DemoScene
  /** Object URL (web) or remote URL (set by an agent via MCP) for video/image clips. */
  sourceUrl?: string
  /** Position on the timeline (seconds). */
  start: number
  duration: number
  trimStart: number
  trimEnd: number
  speed: number
  volume: number // 0..1
  opacity: number // 0..1
  scale: number // 0.5..2
  x: number // % offset from centre, -50..50
  y: number
  transition: TransitionId
  transitionDuration: number // seconds (entrance; also used for exit)
  /** Exit animation at the end of the clip. */
  animationOut: TransitionId
  rotation: number // degrees
  flipX: boolean
  fit: ClipFit
  crop: ClipCrop // % cropped from each side
  /** Blurred copy of the clip as the stage background (for contain/portrait). */
  backgroundBlur: boolean
  mask: MaskId
  keyframes: ClipKeyframe[]
  /** Audio peak amplitudes 0..1 for the timeline waveform (~56 buckets). */
  waveform?: number[]
}

export interface TextOverlay {
  id: string
  content: string
  start: number
  duration: number
  x: number // % of stage width
  y: number // % of stage height
  /** Font size at a 1280px-wide reference stage. */
  fontSize: number
  color: string
  background: string // '' = transparent plate
  fontWeight: number
  animation: TextAnimation
  align: TextAlign
  opacity: number
  borderWidth: number // px at 1280 stage width, 0 = no outline
  borderColor: string
  shadow: number // 0..1, 0 = off
}

export type CharacterMode = 'drop' | 'walk' | 'still'

/** A 3D low-poly person placed on the stage (from public/models/people.glb).
 *  Physics is deterministic in timeline time: given start/x/y/vx/vy/gravity/
 *  bounce the pose at any t is recomputed, so scrubbing and export match. */
export interface CharacterOverlay {
  id: string
  /** Person variant id in PEOPLE (catalog) / people.glb node name. */
  personId: string
  start: number
  duration: number
  /** Centre of the person, % of stage (x of width, y of height). For
   *  'drop' mode this is the release position; feet fall to groundY. */
  x: number
  y: number
  scale: number // person height ~= scale * 88% of stage height
  mode: CharacterMode
  vx: number // %/s horizontal (walk speed / throw velocity)
  vy: number // %/s initial vertical velocity, down positive (drop mode)
  gravity: number // %/s^2 (drop mode)
  bounce: number // restitution 0..0.95 (drop mode)
  spin: number // deg/s while airborne (drop mode)
  groundY: number // % line where the feet land (drop mode)
  flipX: boolean
  opacity: number // 0..1
  /** Body-part colours (hex). Eyes are 3D spheres tinted with `eyes`. */
  skin: string
  hair: string
  shirt: string
  pants: string
  shoes: string
  eyes: string
  /** Keep the original Waldo red/white stripes on the shirt. */
  waldoPattern: boolean
}

export interface Caption {
  id: string
  text: string
  start: number
  end: number
}

export interface Adjustments {
  brightness: number // 1 = neutral
  contrast: number
  saturation: number
  hue: number // degrees
  grayscale: number // 0..1
  sepia: number // 0..1
  blur: number // px
}

export interface EffectState {
  enabled: boolean
  intensity: number // 0..1
}

export interface ProjectAudio {
  music: string | null
  volume: number // 0..1
  muted: boolean
}

export interface Project {
  id: string
  name: string
  width: number
  height: number
  fps: number
  /** Incremented by the MCP server on every agent edit — the web UI polls this. */
  revision: number
  updatedAt: string
  clips: Clip[]
  texts: TextOverlay[]
  characters: CharacterOverlay[]
  captions: Caption[]
  filterId: string
  filterIntensity: number // 0..1
  adjustments: Adjustments
  effects: Record<string, EffectState>
  audio: ProjectAudio
  captionStyle: CaptionStyle
  tracks: TrackVisibility
  markers: Marker[]
}

export interface FilterSpec {
  id: string
  nameKu: string
  /** Identity = 1/1/1/0/0/0. Values are the full-strength target. */
  b: number; c: number; s: number; h: number; g: number; sep: number
  /** Representative gradient for the picker thumbnail. */
  thumb: string
  ffmpeg: string
}

export interface EffectSpec {
  id: string
  nameKu: string
  descKu: string
}

export interface PresetSpec {
  id: string
  nameKu: string
  descKu: string
  filterId: string
  filterIntensity: number
  adjustments: Partial<Adjustments>
  effects: string[]
}
