/**
 * Sipan Effects — MCP core (pure JS, no I/O).
 *
 * One project model shared by:
 *   1. the web studio (src/types.ts + src/model/catalog.ts) — the human UI
 *   2. this MCP server — AI agents fully control the video through tools
 *
 * Tools let an agent: create/reset/import projects, add/update/split/
 * duplicate/move/remove clips, add/update/remove Kurdish text overlays
 * and captions, set filters / adjustments / effects / transitions /
 * audio, apply presets, render an SVG preview frame, produce an ffmpeg
 * export manifest, save/load snapshots, validate, and undo/redo.
 *
 * Transport layers (index.mjs stdio/HTTP, mcp-vercel/api/mcp.mjs) only
 * adapt JSON-RPC onto callTool() below.
 */

let counter = 0
const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${(++counter).toString(36)}${Math.random().toString(36).slice(2, 6)}`
const clone = (v) => JSON.parse(JSON.stringify(v))
const num = (v, fb) => (typeof v === 'number' && Number.isFinite(v) ? v : fb)
const clamp = (v, min, max, fb) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb)
const pick = (obj, keys) => { for (const k of keys) if (obj && obj[k] !== undefined) return obj[k]; return undefined }

export const FILTERS = [
  { id: 'none', nameKu: 'هیچ', b: 1, c: 1, s: 1, h: 0, g: 0, sep: 0, ffmpeg: 'null' },
  { id: 'cinematic', nameKu: 'سینەمایی', b: 1.02, c: 1.22, s: 0.92, h: -6, g: 0, sep: 0.12, ffmpeg: 'eq=contrast=1.22:saturation=0.92,sepia=0.12' },
  { id: 'teal-orange', nameKu: 'تیل و پرتەقاڵی', b: 1.05, c: 1.18, s: 1.25, h: 14, g: 0, sep: 0.05, ffmpeg: 'eq=contrast=1.18:saturation=1.25,hue=14' },
  { id: 'sunset-newroz', nameKu: 'غروبی نەورۆز', b: 1.08, c: 1.1, s: 1.35, h: -10, g: 0, sep: 0.22, ffmpeg: 'eq=saturation=1.35,sepia=0.22,hue=-10' },
  { id: 'warm-gold', nameKu: 'گەرم و ئاڵتوونی', b: 1.1, c: 1.05, s: 1.15, h: -4, g: 0, sep: 0.3, ffmpeg: 'eq=saturation=1.15,sepia=0.3' },
  { id: 'cold-mountain', nameKu: 'ساردی شاخ', b: 0.96, c: 1.12, s: 0.85, h: 12, g: 0, sep: 0, ffmpeg: 'eq=contrast=1.12:saturation=0.85,hue=12' },
  { id: 'vivid', nameKu: 'زیندوو و ڕەنگین', b: 1.06, c: 1.15, s: 1.55, h: 0, g: 0, sep: 0, ffmpeg: 'eq=contrast=1.15:saturation=1.55' },
  { id: 'mono', nameKu: 'ڕەش و سپی', b: 1.05, c: 1.25, s: 1, h: 0, g: 1, sep: 0, ffmpeg: 'eq=contrast=1.25,hue=s=0' },
  { id: 'vintage', nameKu: 'ڤینتاژ', b: 1.05, c: 0.95, s: 0.75, h: 0, g: 0, sep: 0.55, ffmpeg: 'eq=saturation=0.75,sepia=0.55' },
  { id: 'drama', nameKu: 'دراما', b: 0.92, c: 1.4, s: 1.05, h: 0, g: 0.15, sep: 0.08, ffmpeg: 'eq=contrast=1.4:brightness=-0.08,hue=s=0.85' },
  { id: 'soft', nameKu: 'نەرم و خۆشەویست', b: 1.12, c: 0.92, s: 1.1, h: 0, g: 0, sep: 0.08, ffmpeg: 'eq=contrast=0.92,gblur=sigma=1' },
  { id: 'night-zagros', nameKu: 'شەوی زاگرۆس', b: 0.9, c: 1.2, s: 1.2, h: 24, g: 0, sep: 0, ffmpeg: 'eq=contrast=1.2:saturation=1.2,hue=24' },
]
export const filterById = (id) => FILTERS.find((f) => f.id === id) || FILTERS[0]

export const EFFECTS = [
  { id: 'vignette', nameKu: 'ڤینیێت' },
  { id: 'grain', nameKu: 'دەنکۆکی فیلم' },
  { id: 'glow', nameKu: 'درەوشانەوەی شنە' },
  { id: 'letterbox', nameKu: 'شریتی سینەما' },
  { id: 'shake', nameKu: 'لەرزەی جیگیر' },
  { id: 'sparkles', nameKu: 'ئەستێرە بچووکەکان' },
]

export const TRANSITIONS = ['none', 'fade', 'zoom', 'slide', 'blur']
export const MASKS = [
  { id: 'none', nameKu: 'هیچ' }, { id: 'ellipse', nameKu: 'هێلکەیی' }, { id: 'diamond', nameKu: 'ئەڵماس' },
  { id: 'triangle', nameKu: 'سێگۆشە' }, { id: 'heart', nameKu: 'دڵ' }, { id: 'star', nameKu: 'ئەستێرە' },
]
export const CAPTION_STYLES = ['pill', 'karaoke', 'bold', 'minimal']
export const DEMO_SCENES = ['zagros-dawn', 'zagros-sunset', 'zagros-night', 'erbil-skyline']
export const MUSIC_OPTIONS = ['ناسازی نەورۆزی', 'هەڵپەڕکێی کوردی', 'دەنگی سرووشتی شاخەکان', 'ڕیتمی هەولێر', 'ئامبیێنتی شاری سلێمانی', 'کلاسیکی کوردی (ویۆلۆن)']

export const PRESETS = [
  { id: 'kurdish-sunset', nameKu: 'غروبی کوردی', filterId: 'sunset-newroz', filterIntensity: 0.85, adjustments: { saturation: 1.15, contrast: 1.08 }, effects: ['vignette'] },
  { id: 'cinematic-film', nameKu: 'فیلمی سینەمایی', filterId: 'cinematic', filterIntensity: 0.9, adjustments: { contrast: 1.1 }, effects: ['letterbox', 'grain', 'vignette'] },
  { id: 'social-vivid', nameKu: 'ڤیدیۆی سۆشیال میدیا', filterId: 'vivid', filterIntensity: 0.8, adjustments: { brightness: 1.06, saturation: 1.2 }, effects: ['sparkles', 'glow'] },
  { id: 'documentary', nameKu: 'دۆکیومێنتاری', filterId: 'teal-orange', filterIntensity: 0.45, adjustments: {}, effects: [] },
  { id: 'love-soft', nameKu: 'نەرمی خۆشەویستی', filterId: 'soft', filterIntensity: 0.8, adjustments: { brightness: 1.08 }, effects: ['glow', 'sparkles'] },
  { id: 'mono-art', nameKu: 'هونەری ڕەش و سپی', filterId: 'mono', filterIntensity: 1, adjustments: { contrast: 1.15 }, effects: ['grain', 'vignette'] },
]

export const DEFAULT_ADJUSTMENTS = { brightness: 1, contrast: 1, saturation: 1, hue: 0, grayscale: 0, sepia: 0, blur: 0 }
const defaultEffects = () => Object.fromEntries(EFFECTS.map((e) => [e.id, { enabled: false, intensity: 0.5 }]))

function makeClip(partial = {}) {
  const duration = clamp(num(partial.duration, 5), 0.2, 600, 5)
  const trimStart = clamp(num(partial.trimStart, 0), 0, 3600, 0)
  return {
    id: partial.id || uid('clip'),
    name: partial.name || 'کلێپی نوێ',
    kind: ['demo', 'video', 'image'].includes(partial.kind) ? partial.kind : 'demo',
    scene: DEMO_SCENES.includes(partial.scene) ? partial.scene : 'zagros-dawn',
    sourceUrl: partial.sourceUrl || undefined,
    start: clamp(num(partial.start, 0), 0, 3600, 0),
    duration,
    trimStart,
    trimEnd: clamp(num(partial.trimEnd, trimStart + duration), trimStart + 0.2, 7200, trimStart + duration),
    speed: clamp(num(partial.speed, 1), 0.25, 3, 1),
    volume: clamp(num(partial.volume, 1), 0, 1, 1),
    opacity: clamp(num(partial.opacity, 1), 0, 1, 1),
    scale: clamp(num(partial.scale, 1), 0.3, 3, 1),
    x: clamp(num(partial.x, 0), -60, 60, 0),
    y: clamp(num(partial.y, 0), -60, 60, 0),
    transition: TRANSITIONS.includes(partial.transition) ? partial.transition : 'none',
    transitionDuration: clamp(num(partial.transitionDuration, 0.6), 0.1, 3, 0.6),
    animationOut: TRANSITIONS.includes(partial.animationOut) ? partial.animationOut : 'none',
    rotation: clamp(num(partial.rotation, 0), -180, 180, 0),
    flipX: !!partial.flipX,
    fit: partial.fit === 'contain' ? 'contain' : 'cover',
    crop: normalizeCrop(partial.crop),
    backgroundBlur: !!partial.backgroundBlur,
    mask: MASKS.some((m) => m.id === partial.mask) ? partial.mask : 'none',
    keyframes: Array.isArray(partial.keyframes) ? partial.keyframes.map(normalizeKeyframe).filter(Boolean) : [],
    waveform: Array.isArray(partial.waveform) && partial.waveform.length ? partial.waveform.filter((v) => typeof v === 'number').slice(0, 96) : undefined,
  }
}

export function normalizeCrop(raw) {
  return {
    top: clamp(num(raw?.top, 0), 0, 80, 0),
    right: clamp(num(raw?.right, 0), 0, 80, 0),
    bottom: clamp(num(raw?.bottom, 0), 0, 80, 0),
    left: clamp(num(raw?.left, 0), 0, 80, 0),
  }
}

export function normalizeKeyframe(raw) {
  if (!raw || typeof raw !== 'object') return null
  const kf = { id: typeof raw.id === 'string' ? raw.id : uid('kf'), time: clamp(num(raw.time, 0), 0, 7200, 0) }
  for (const k of ['opacity', 'scale', 'x', 'y', 'rotation']) {
    if (typeof raw[k] === 'number' && Number.isFinite(raw[k])) kf[k] = raw[k]
  }
  return kf
}

export function normalizeMarker(raw) {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: typeof raw.id === 'string' ? raw.id : uid('marker'),
    time: clamp(num(raw.time, 0), 0, 7200, 0),
    label: typeof raw.label === 'string' ? raw.label : 'مارکەر',
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#f5c542',
  }
}

/** Effective animatable clip values at time t (keyframe interpolation, smoothstep). */
export function clipValuesAt(clip, t) {
  const base = { opacity: clip.opacity, scale: clip.scale, x: clip.x, y: clip.y, rotation: clip.rotation || 0 }
  const kfs = (clip.keyframes || []).filter((k) => k.time >= clip.start - 0.001 && k.time <= clip.start + clip.duration + 0.001)
  if (!kfs.length) return base
  const out = { ...base }
  for (const prop of ['opacity', 'scale', 'x', 'y', 'rotation']) {
    const defined = kfs.filter((k) => typeof k[prop] === 'number').sort((a, b) => a.time - b.time)
    if (!defined.length) continue
    if (t <= defined[0].time) { out[prop] = defined[0][prop]; continue }
    if (t >= defined[defined.length - 1].time) { out[prop] = defined[defined.length - 1][prop]; continue }
    for (let i = 1; i < defined.length; i++) {
      if (t <= defined[i].time) {
        const a = defined[i - 1], b = defined[i]
        let k = (t - a.time) / Math.max(0.001, b.time - a.time)
        k = k * k * (3 - 2 * k)
        out[prop] = a[prop] + (b[prop] - a[prop]) * k
        break
      }
    }
  }
  return out
}

function makeText(partial = {}) {
  return {
    id: partial.id || uid('text'),
    content: partial.content ?? 'دەق',
    start: clamp(num(partial.start, 0), 0, 3600, 0),
    duration: clamp(num(partial.duration, 3), 0.3, 120, 3),
    x: clamp(num(partial.x, 50), 0, 100, 50),
    y: clamp(num(partial.y, 50), 0, 100, 50),
    fontSize: clamp(num(pick(partial, ['fontSize', 'font_size']), 48), 12, 220, 48),
    color: partial.color || '#ffffff',
    background: partial.background ?? '',
    fontWeight: clamp(num(partial.fontWeight, 700), 400, 900, 700),
    animation: ['none', 'fade', 'pop', 'slide', 'typewriter'].includes(partial.animation) ? partial.animation : 'fade',
    align: ['center', 'right', 'left'].includes(partial.align) ? partial.align : 'center',
    opacity: clamp(num(partial.opacity, 1), 0, 1, 1),
    borderWidth: clamp(num(partial.borderWidth, 0), 0, 20, 0),
    borderColor: partial.borderColor || '#ffffff',
    shadow: clamp(num(partial.shadow, 0), 0, 1, 0),
  }
}

function makeCaption(partial = {}) {
  const start = clamp(num(partial.start, 0), 0, 3600, 0)
  return {
    id: partial.id || uid('cap'),
    text: partial.text ?? '',
    start,
    end: clamp(num(partial.end, start + 3), start + 0.3, 7200, start + 3),
  }
}


/* 3D low-poly people (public/models/people.glb). Part colours repaint the
 * baked per-face categories (skin/hair/shirt/pants/shoes); eyes are 3D
 * spheres. Keep ids/defaults in sync with src/model/catalog.ts PEOPLE. */
export const PEOPLE = [
  { id: 'waldo', nameKu: 'والدۆ', skin: '#f6d2b3', hair: '#8a4b2a', shirt: '#e02424', pants: '#009ddb', shoes: '#96613f', eyes: '#20242a', waldoPattern: true },
  { id: 'man71', nameKu: 'پیاو ١', skin: '#e8b08a', hair: '#232323', shirt: '#374151', pants: '#1f2937', shoes: '#111111', eyes: '#3b2314', waldoPattern: false },
  { id: 'woman215', nameKu: 'خانم بە چاویلکە', skin: '#f1c6a5', hair: '#5b3a1e', shirt: '#0f766e', pants: '#111827', shoes: '#7c2d12', eyes: '#1d4ed8', waldoPattern: false },
  { id: 'man226', nameKu: 'پیاوی درێژ', skin: '#caa173', hair: '#111111', shirt: '#7f1d1d', pants: '#292524', shoes: '#000000', eyes: '#365314', waldoPattern: false },
  { id: 'man278', nameKu: 'پیاوی کیفدار', skin: '#dcb083', hair: '#4a2f1d', shirt: '#1e3a5f', pants: '#374151', shoes: '#92400e', eyes: '#92400e', waldoPattern: false },
  { id: 'woman210', nameKu: 'خانم ٢', skin: '#f6d7c4', hair: '#111827', shirt: '#be185d', pants: '#312e81', shoes: '#111111', eyes: '#047857', waldoPattern: false },
  { id: 'man161', nameKu: 'پیاوی گەورە', skin: '#b97f56', hair: '#0a0a0a', shirt: '#14532d', pants: '#451a03', shoes: '#1c1917', eyes: '#7c2d12', waldoPattern: false },
  { id: 'man66', nameKu: 'پیاو ٣', skin: '#e5b78f', hair: '#6b4423', shirt: '#b45309', pants: '#1e3a5f', shoes: '#44403c', eyes: '#1e40af', waldoPattern: false },
]
const personById = (id) => PEOPLE.find((x) => x.id === id) || PEOPLE[0]
const HEX_RE = /^#[0-9a-f]{6}$/i
const hexOr = (v, fb) => (typeof v === 'string' && HEX_RE.test(v) ? v : fb)

export function makeCharacter(partial = {}) {
  const d = personById(String(partial.personId || 'waldo'))
  return {
    id: partial.id || uid('char'),
    personId: d.id,
    start: clamp(num(partial.start, 0), 0, 3600, 0),
    duration: clamp(num(partial.duration, 4), 0.3, 600, 4),
    x: clamp(num(partial.x, 50), -20, 120, 50),
    y: clamp(num(partial.y, 55), -20, 120, 55),
    scale: clamp(num(partial.scale, 0.55), 0.1, 2, 0.55),
    mode: partial.mode === 'walk' || partial.mode === 'still' ? partial.mode : 'drop',
    vx: clamp(num(partial.vx, 0), -120, 120, 0),
    vy: clamp(num(partial.vy, 0), -300, 200, 0),
    gravity: clamp(num(partial.gravity, 220), 0, 600, 220),
    bounce: clamp(num(partial.bounce, 0.55), 0, 0.95, 0.55),
    spin: clamp(num(partial.spin, 0), -720, 720, 0),
    groundY: clamp(num(partial.groundY, 96), 10, 110, 96),
    flipX: partial.flipX === true,
    opacity: clamp(num(partial.opacity, 1), 0, 1, 1),
    skin: hexOr(partial.skin, d.skin),
    hair: hexOr(partial.hair, d.hair),
    shirt: hexOr(partial.shirt, d.shirt),
    pants: hexOr(partial.pants, d.pants),
    shoes: hexOr(partial.shoes, d.shoes),
    eyes: hexOr(partial.eyes, d.eyes),
    waldoPattern: typeof partial.waldoPattern === 'boolean' ? partial.waldoPattern : d.waldoPattern,
  }
}

function applyCharacterPatch(c, args) {
  const pid = pick(args, ['personId', 'person'])
  if (pid !== undefined && !PEOPLE.some((x) => x.id === pid)) throw new Error(`Unknown person: ${pid}. People: ${PEOPLE.map((x) => x.id).join(', ')}`)
  const setNum = (key, min, max) => { if (args[key] !== undefined) c[key] = clamp(num(args[key], c[key]), min, max, c[key]) }
  if (pid !== undefined) c.personId = pid
  setNum('start', 0, 3600); setNum('duration', 0.3, 600)
  setNum('x', -20, 120); setNum('y', -20, 120); setNum('scale', 0.1, 2)
  const mode = pick(args, ['mode'])
  if (mode && ['drop', 'walk', 'still'].includes(mode)) c.mode = mode
  setNum('vx', -120, 120); setNum('vy', -300, 200); setNum('gravity', 0, 600)
  setNum('bounce', 0, 0.95); setNum('spin', -720, 720); setNum('groundY', 10, 110)
  const colors = pick(args, ['colors'])
  const colSrc = colors && typeof colors === 'object' ? { ...args, ...colors } : args
  for (const k of ['skin', 'hair', 'shirt', 'pants', 'shoes', 'eyes']) {
    if (colSrc[k] !== undefined) c[k] = hexOr(colSrc[k], c[k])
  }
  if (args.opacity !== undefined) c.opacity = clamp(num(args.opacity, c.opacity), 0, 1, c.opacity)
  const flip = pick(args, ['flipX', 'flip_x', 'flip'])
  if (flip !== undefined) c.flipX = !!flip
  if (args.waldoPattern !== undefined) c.waldoPattern = !!args.waldoPattern
  return c
}

export function blankProject(args = {}) {
  return {
    id: uid('project'),
    name: typeof args.name === 'string' && args.name.trim() ? args.name : 'پڕۆژەی نوێ',
    width: clamp(num(args.width, 1280), 160, 3840, 1280),
    height: clamp(num(args.height, 720), 160, 3840, 720),
    fps: clamp(num(args.fps, 30), 12, 120, 30),
    revision: 1,
    updatedAt: new Date().toISOString(),
    clips: [], texts: [], captions: [], characters: [],
    filterId: 'none', filterIntensity: 1,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    effects: defaultEffects(),
    audio: { music: null, volume: 0.8, muted: false },
    captionStyle: 'pill',
    tracks: { video: true, texts: true, captions: true, characters: true },
    markers: [],
  }
}

export function demoProject() {
  const p = blankProject({ name: 'ڤیدیۆی زاگرۆس — دیمۆ' })
  p.id = 'sipan-demo'
  p.clips = [
    makeClip({ id: 'clip-dawn', name: 'بەیانی زاگرۆس', kind: 'demo', scene: 'zagros-dawn', start: 0, duration: 5, trimStart: 0, trimEnd: 5, transition: 'fade', transitionDuration: 0.8 }),
    makeClip({ id: 'clip-sunset', name: 'غروبی زاگرۆس', kind: 'demo', scene: 'zagros-sunset', start: 5, duration: 4, trimStart: 0, trimEnd: 4, transition: 'zoom', transitionDuration: 0.7 }),
    makeClip({ id: 'clip-night', name: 'شەوی ئەستێرەدار', kind: 'demo', scene: 'zagros-night', start: 9, duration: 5, trimStart: 2, trimEnd: 7, transition: 'fade', transitionDuration: 0.9 }),
  ]
  p.texts = [
    makeText({ id: 'text-title', content: 'سیپان ئیفێکتس', start: 0.4, duration: 4.2, x: 50, y: 30, fontSize: 92, color: '#ffffff', fontWeight: 900, animation: 'pop' }),
    makeText({ id: 'text-sub', content: 'بەخێربێن بۆ کوردستان', start: 5.2, duration: 3.4, x: 50, y: 68, fontSize: 54, color: '#ffe9b8', background: 'rgba(30,10,20,0.45)', fontWeight: 800, animation: 'slide' }),
    makeText({ id: 'text-ai', content: 'دەستکاری ڤیدیۆ بە کۆنترۆڵی AI', start: 9.3, duration: 4, x: 50, y: 26, fontSize: 56, color: '#7ef0d4', fontWeight: 800, animation: 'fade' }),
  ]
  p.captions = [
    makeCaption({ id: 'cap-1', text: 'لە لووتکەی چیاکانی زاگرۆسەوە دەست پێدەکەین', start: 0.4, end: 4.4 }),
    makeCaption({ id: 'cap-2', text: 'غروبێکی پر ئاڵتوونی و پەمەیی', start: 5.2, end: 8.8 }),
    makeCaption({ id: 'cap-3', text: 'ئێستا AI agent دەتوانێت هەموو ئەم ڤیدیۆیە کۆنترۆڵ بکات', start: 9.3, end: 13.4 }),
  ]
  p.filterId = 'sunset-newroz'
  p.filterIntensity = 0.8
  p.adjustments = { ...DEFAULT_ADJUSTMENTS, saturation: 1.12 }
  p.effects.vignette = { enabled: true, intensity: 0.55 }
  p.effects.grain = { enabled: true, intensity: 0.35 }
  p.audio = { music: 'ناسازی نەورۆزی', volume: 0.65, muted: false }
  p.markers = [
    { id: 'marker-1', time: 5, label: 'غروب', color: '#ff8a3d' },
    { id: 'marker-2', time: 9, label: 'شەو', color: '#818cf8' },
  ]
  return p
}

export function normalizeProject(raw) {
  const base = demoProject()
  if (!raw || typeof raw !== 'object') return base
  const p = blankProject(raw)
  p.id = typeof raw.id === 'string' ? raw.id : base.id
  p.revision = num(raw.revision, 1)
  p.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  p.clips = Array.isArray(raw.clips) ? raw.clips.map((c) => makeClip(c || {})) : base.clips
  p.texts = Array.isArray(raw.texts) ? raw.texts.map((t) => makeText(t || {})) : base.texts
  p.captions = Array.isArray(raw.captions) ? raw.captions.map((c) => makeCaption(c || {})) : base.captions
  p.characters = Array.isArray(raw.characters) ? raw.characters.map((c) => makeCharacter(c || {})) : []
  p.filterId = filterById(String(raw.filterId || '')).id
  p.filterIntensity = clamp(num(raw.filterIntensity, 1), 0, 1, 1)
  const aIn = raw.adjustments && typeof raw.adjustments === 'object' ? raw.adjustments : {}
  p.adjustments = {
    brightness: clamp(num(aIn.brightness, 1), 0.2, 2.5, 1),
    contrast: clamp(num(aIn.contrast, 1), 0.2, 2.5, 1),
    saturation: clamp(num(aIn.saturation, 1), 0, 3, 1),
    hue: clamp(num(aIn.hue, 0), -180, 180, 0),
    grayscale: clamp(num(aIn.grayscale, 0), 0, 1, 0),
    sepia: clamp(num(aIn.sepia, 0), 0, 1, 0),
    blur: clamp(num(aIn.blur, 0), 0, 12, 0),
  }
  const eIn = raw.effects && typeof raw.effects === 'object' ? raw.effects : {}
  p.effects = defaultEffects()
  for (const e of EFFECTS) {
    const got = eIn[e.id]
    if (got) p.effects[e.id] = { enabled: !!got.enabled, intensity: clamp(num(got.intensity, 0.5), 0, 1, 0.5) }
  }
  if (raw.audio && typeof raw.audio === 'object') {
    p.audio = {
      music: typeof raw.audio.music === 'string' ? raw.audio.music : null,
      volume: clamp(num(raw.audio.volume, 0.8), 0, 1, 0.8),
      muted: !!raw.audio.muted,
    }
  }
  p.captionStyle = CAPTION_STYLES.includes(raw.captionStyle) ? raw.captionStyle : 'pill'
  p.tracks = {
    video: raw.tracks?.video !== false,
    texts: raw.tracks?.texts !== false,
    captions: raw.tracks?.captions !== false,
    characters: raw.tracks?.characters !== false,
  }
  p.markers = Array.isArray(raw.markers) ? raw.markers.map(normalizeMarker).filter(Boolean) : []
  return p
}

export function projectDuration(p) {
  const ends = [
    ...p.clips.map((c) => c.start + c.duration),
    ...p.texts.map((t) => t.start + t.duration),
    ...p.captions.map((c) => c.end),
    ...(p.characters || []).map((c) => c.start + c.duration),
  ]
  return Math.max(6, ...ends, 0)
}

export function projectSummary(p) {
  return {
    name: p.name,
    revision: p.revision,
    updatedAt: p.updatedAt,
    width: p.width, height: p.height, fps: p.fps,
    aspect: p.height >= p.width ? 'portrait' : p.width === p.height ? 'square' : 'landscape',
    duration: round2(projectDuration(p)),
    clips: p.clips.length,
    texts: p.texts.length,
    characters: (p.characters || []).map((c) => ({ id: c.id, personId: c.personId, start: round2(c.start), duration: round2(c.duration), x: c.x, y: c.y, scale: c.scale, mode: c.mode })),
    captions: p.captions.length,
    filter: `${p.filterId} (${filterById(p.filterId).nameKu}) @${Math.round(p.filterIntensity * 100)}%`,
    effectsEnabled: EFFECTS.filter((e) => p.effects[e.id]?.enabled).map((e) => e.id),
    audio: p.audio,
    timeline: p.clips.map((c) => ({
      id: c.id, name: c.name, kind: c.kind, scene: c.scene,
      start: round2(c.start), duration: round2(c.duration),
      trim: `${round2(c.trimStart)}→${round2(c.trimEnd)}s`, speed: c.speed,
      transition: c.transition, animationOut: c.animationOut,
      mask: c.mask, keyframes: (c.keyframes || []).length,
    })),
  }
}

const round2 = (v) => Math.round(v * 100) / 100
const lastClipEnd = (p) => p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)

/* ---------------- session / history ---------------- */

export function createSession(initial = null, onChange = null) {
  const project = initial?.project ? normalizeProject(initial.project) : demoProject()
  return {
    project,
    snapshots: initial?.snapshots && typeof initial.snapshots === 'object' ? initial.snapshots : {},
    past: [],
    future: [],
    onChange,
  }
}

export function serializeSession(session) {
  return { project: session.project, snapshots: session.snapshots }
}

function touch(session, afterRevision = -1) {
  // Monotonic: even undo/redo (which restore older project snapshots) must
  // bump past every revision clients have already seen, so live-sync detects them.
  session.project.revision = Math.max((session.project.revision || 0) + 1, (afterRevision || 0) + 1)
  session.project.updatedAt = new Date().toISOString()
  if (session.onChange) {
    try { session.onChange(serializeSession(session)) } catch { /* persistence is best-effort */ }
  }
}

function commit(session, mutator) {
  session.past.push(clone(session.project))
  if (session.past.length > 40) session.past.shift()
  session.future = []
  mutator(session.project)
  touch(session)
}

function loadInto(session, project) {
  session.past.push(clone(session.project))
  if (session.past.length > 40) session.past.shift()
  session.future = []
  session.project = normalizeProject(project)
  touch(session)
}

/* ---------------- patch helpers ---------------- */

function applyClipPatch(c, args) {
  if (args.name !== undefined) c.name = String(args.name)
  const kind = pick(args, ['kind'])
  if (kind && ['demo', 'video', 'image'].includes(kind)) c.kind = kind
  const scene = pick(args, ['scene'])
  if (scene && DEMO_SCENES.includes(scene)) c.scene = scene
  const sourceUrl = pick(args, ['sourceUrl', 'source_url', 'url'])
  if (sourceUrl !== undefined) c.sourceUrl = sourceUrl || undefined
  if (args.start !== undefined) c.start = clamp(num(args.start, c.start), 0, 3600, c.start)
  const trimStart = pick(args, ['trimStart', 'trim_start'])
  const trimEnd = pick(args, ['trimEnd', 'trim_end'])
  if (trimStart !== undefined) c.trimStart = clamp(num(trimStart, c.trimStart), 0, 3600, c.trimStart)
  if (trimEnd !== undefined) c.trimEnd = clamp(num(trimEnd, c.trimEnd), c.trimStart + 0.2, 7200, c.trimEnd)
  if (trimStart !== undefined || trimEnd !== undefined) c.duration = Math.max(0.2, c.trimEnd - c.trimStart)
  if (args.duration !== undefined) {
    c.duration = clamp(num(args.duration, c.duration), 0.2, 600, c.duration)
    c.trimEnd = c.trimStart + c.duration
  }
  const setNum = (keys, min, max, apply) => {
    const v = pick(args, keys)
    if (v !== undefined) apply(clamp(num(v, NaN), min, max, NaN))
  }
  setNum(['speed'], 0.25, 3, (v) => { if (Number.isFinite(v)) c.speed = v })
  setNum(['volume'], 0, 1, (v) => { if (Number.isFinite(v)) c.volume = v })
  setNum(['opacity'], 0, 1, (v) => { if (Number.isFinite(v)) c.opacity = v })
  setNum(['scale'], 0.3, 3, (v) => { if (Number.isFinite(v)) c.scale = v })
  setNum(['x'], -60, 60, (v) => { if (Number.isFinite(v)) c.x = v })
  setNum(['y'], -60, 60, (v) => { if (Number.isFinite(v)) c.y = v })
  const transition = pick(args, ['transition'])
  if (transition && TRANSITIONS.includes(transition)) c.transition = transition
  setNum(['transitionDuration', 'transition_duration'], 0.1, 3, (v) => { if (Number.isFinite(v)) c.transitionDuration = v })
  const animationOut = pick(args, ['animationOut', 'animation_out', 'exitAnimation'])
  if (animationOut && TRANSITIONS.includes(animationOut)) c.animationOut = animationOut
  setNum(['rotation'], -180, 180, (v) => { if (Number.isFinite(v)) c.rotation = v })
  const flipX = pick(args, ['flipX', 'flip_x', 'flip'])
  if (flipX !== undefined) c.flipX = !!flipX
  const fit = pick(args, ['fit'])
  if (fit === 'cover' || fit === 'contain') c.fit = fit
  const bgBlur = pick(args, ['backgroundBlur', 'background_blur'])
  if (bgBlur !== undefined) c.backgroundBlur = !!bgBlur
  const mask = pick(args, ['mask'])
  if (mask && MASKS.some((m) => m.id === mask)) c.mask = mask
  else if (mask) throw new Error(`Unknown mask: ${mask}. Masks: ${MASKS.map((m) => m.id).join(', ')}`)
  const cropObj = pick(args, ['crop'])
  if (cropObj && typeof cropObj === 'object') c.crop = normalizeCrop({ ...c.crop, ...cropObj })
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const v = pick(args, [`crop${side[0].toUpperCase()}${side.slice(1)}`, `crop_${side}`])
    if (v !== undefined) c.crop[side] = clamp(num(v, c.crop[side]), 0, 80, c.crop[side])
  }
  const kfs = pick(args, ['keyframes'])
  if (Array.isArray(kfs)) c.keyframes = kfs.map(normalizeKeyframe).filter(Boolean)
  return c
}

function applyTextPatch(t, args) {
  if (args.content !== undefined) t.content = String(args.content)
  if (args.text !== undefined) t.content = String(args.text)
  if (args.start !== undefined) t.start = clamp(num(args.start, t.start), 0, 3600, t.start)
  if (args.duration !== undefined) t.duration = clamp(num(args.duration, t.duration), 0.3, 120, t.duration)
  if (args.x !== undefined) t.x = clamp(num(args.x, t.x), 0, 100, t.x)
  if (args.y !== undefined) t.y = clamp(num(args.y, t.y), 0, 100, t.y)
  const fs = pick(args, ['fontSize', 'font_size', 'size'])
  if (fs !== undefined) t.fontSize = clamp(num(fs, t.fontSize), 12, 220, t.fontSize)
  if (args.color !== undefined) t.color = String(args.color)
  if (args.background !== undefined) t.background = String(args.background)
  if (args.fontWeight !== undefined) t.fontWeight = clamp(num(args.fontWeight, t.fontWeight), 400, 900, t.fontWeight)
  if (args.animation && ['none', 'fade', 'pop', 'slide', 'typewriter'].includes(args.animation)) t.animation = args.animation
  if (args.align && ['center', 'right', 'left'].includes(args.align)) t.align = args.align
  if (args.opacity !== undefined) t.opacity = clamp(num(args.opacity, t.opacity), 0, 1, t.opacity)
  const bw = pick(args, ['borderWidth', 'border_width'])
  if (bw !== undefined) t.borderWidth = clamp(num(bw, t.borderWidth), 0, 20, t.borderWidth)
  const bc = pick(args, ['borderColor', 'border_color'])
  if (bc !== undefined) t.borderColor = String(bc)
  if (args.shadow !== undefined) t.shadow = clamp(num(args.shadow, t.shadow), 0, 1, t.shadow)
  return t
}

function mustFind(list, id, what) {
  const found = list.find((x) => x.id === id)
  if (!found) throw new Error(`${what} not found: ${id}. Call get_project to see current ids.`)
  return found
}

/* ---------------- tool dispatch ---------------- */

export function callTool(session, name, args = {}) {
  const p = session.project
  switch (name) {
    case 'get_project':
      return {
        project: p,
        catalog: {
          filters: FILTERS.map((f) => f.id),
          effects: EFFECTS.map((e) => e.id),
          transitions: TRANSITIONS,
          masks: MASKS.map((m) => m.id),
          captionStyles: CAPTION_STYLES,
          scenes: DEMO_SCENES,
          presets: PRESETS.map((x) => x.id),
          music: MUSIC_OPTIONS,
          people: PEOPLE.map((x) => x.id),
        },
        hint: 'Edit with add_clip/update_clip/add_text/set_filter/apply_preset… then the web studio pulls via get_project or live-sync.',
      }
    case 'get_summary':
      return { ...projectSummary(p), revision: p.revision }
    case 'list_catalog':
      return { filters: FILTERS, effects: EFFECTS, transitions: TRANSITIONS, masks: MASKS, captionStyles: CAPTION_STYLES, demoScenes: DEMO_SCENES, presets: PRESETS, musicOptions: MUSIC_OPTIONS, people: PEOPLE }
    case 'create_project': {
      const fresh = args.demo ? demoProject() : blankProject(args)
      if (args.demo && args.name) fresh.name = String(args.name)
      loadInto(session, fresh)
      return { ok: true, revision: session.project.revision, project: session.project }
    }
    case 'reset_project': {
      loadInto(session, demoProject())
      return { ok: true, revision: session.project.revision, summary: projectSummary(session.project) }
    }
    case 'set_meta': {
      commit(session, (draft) => {
        if (args.name !== undefined) draft.name = String(args.name)
        if (args.width !== undefined) draft.width = clamp(num(args.width, draft.width), 160, 3840, draft.width)
        if (args.height !== undefined) draft.height = clamp(num(args.height, draft.height), 160, 3840, draft.height)
        if (args.fps !== undefined) draft.fps = clamp(num(args.fps, draft.fps), 12, 120, draft.fps)
      })
      return { ok: true, revision: p.revision, name: p.name, width: p.width, height: p.height, fps: p.fps }
    }
    case 'import_project': {
      if (!args.project || typeof args.project !== 'object') throw new Error('import_project requires {project: {...}} — get it from the studio JSON export or get_project.')
      loadInto(session, args.project)
      return { ok: true, revision: session.project.revision, name: session.project.name, summary: projectSummary(session.project) }
    }
    case 'add_clip': {
      const sourceUrl = pick(args, ['sourceUrl', 'source_url', 'url'])
      let kind = pick(args, ['kind'])
      if (!kind && sourceUrl) {
        const ext = String(sourceUrl).split('?')[0].split('.').pop().toLowerCase()
        kind = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) ? 'image' : 'video'
      }
      const clip = makeClip({
        ...args,
        kind: kind || 'demo',
        scene: pick(args, ['scene']) || 'zagros-dawn',
        sourceUrl,
        start: args.start !== undefined ? args.start : lastClipEnd(p),
        duration: args.duration !== undefined ? args.duration : kind === 'image' ? 4 : 5,
      })
      commit(session, (draft) => { draft.clips.push(clip) })
      return { ok: true, revision: p.revision, clip }
    }
    case 'update_clip': {
      const id = pick(args, ['id', 'clipId'])
      if (!id) throw new Error('update_clip requires id')
      commit(session, (draft) => { applyClipPatch(mustFind(draft.clips, id, 'Clip'), args) })
      return { ok: true, revision: p.revision, clip: mustFind(p.clips, id, 'Clip') }
    }
    case 'remove_clip': {
      const id = pick(args, ['id', 'clipId'])
      mustFind(p.clips, id, 'Clip')
      commit(session, (draft) => { draft.clips = draft.clips.filter((c) => c.id !== id) })
      return { ok: true, revision: p.revision, remaining: p.clips.length }
    }
    case 'duplicate_clip': {
      const id = pick(args, ['id', 'clipId'])
      const src = mustFind(p.clips, id, 'Clip')
      const copy = makeClip({ ...clone(src), id: uid('clip'), name: `${src.name} (کۆپی)`, start: lastClipEnd(p) })
      commit(session, (draft) => { draft.clips.push(copy) })
      return { ok: true, revision: p.revision, clip: copy }
    }
    case 'move_clip': {
      const id = pick(args, ['id', 'clipId'])
      mustFind(p.clips, id, 'Clip')
      commit(session, (draft) => {
        const sorted = [...draft.clips].sort((a, b) => a.start - b.start)
        const from = sorted.findIndex((c) => c.id === id)
        let to = from
        const dir = pick(args, ['direction', 'dir'])
        if (dir === 'left') to = from - 1
        else if (dir === 'right') to = from + 1
        const idx = pick(args, ['toIndex', 'index'])
        if (idx !== undefined) to = clamp(num(idx, from), 0, sorted.length - 1, from)
        if (to < 0 || to >= sorted.length || to === from) return
        const [item] = sorted.splice(from, 1)
        sorted.splice(to, 0, item)
        // Ripple: re-lay clips end-to-end (preserving the first clip's start).
        let cursor = sorted[0] ? sorted[0].start : 0
        for (const c of sorted) { c.start = cursor; cursor += c.duration }
      })
      return { ok: true, revision: p.revision, timeline: projectSummary(p).timeline }
    }
    case 'split_clip': {
      const id = pick(args, ['id', 'clipId'])
      const at = num(pick(args, ['at', 'time']), NaN)
      const src = mustFind(p.clips, id, 'Clip')
      if (!Number.isFinite(at) || at <= src.start + 0.15 || at >= src.start + src.duration - 0.15) {
        throw new Error(`split_clip at must be inside the clip (${src.start + 0.15}..${src.start + src.duration - 0.15})`)
      }
      commit(session, (draft) => {
        const c = mustFind(draft.clips, id, 'Clip')
        const local = at - c.start
        const second = makeClip({
          ...clone(c), id: uid('clip'), name: `${c.name} (بەش ٢)`,
          start: at, duration: c.duration - local,
          trimStart: c.trimStart + local * c.speed, transition: 'fade',
        })
        c.duration = local
        c.trimEnd = c.trimStart + local * c.speed
        draft.clips.splice(draft.clips.findIndex((x) => x.id === c.id) + 1, 0, second)
      })
      return { ok: true, revision: p.revision, timeline: projectSummary(p).timeline }
    }
    case 'add_text': {
      if (!String(pick(args, ['content', 'text']) || '').trim()) throw new Error('add_text requires content')
      const text = makeText({ ...args, content: pick(args, ['content', 'text']) })
      commit(session, (draft) => { draft.texts.push(text) })
      return { ok: true, revision: p.revision, text }
    }
    case 'update_text': {
      const id = pick(args, ['id', 'textId'])
      if (!id) throw new Error('update_text requires id')
      commit(session, (draft) => { applyTextPatch(mustFind(draft.texts, id, 'Text'), args) })
      return { ok: true, revision: p.revision, text: mustFind(p.texts, id, 'Text') }
    }
    case 'remove_text': {
      const id = pick(args, ['id', 'textId'])
      mustFind(p.texts, id, 'Text')
      commit(session, (draft) => { draft.texts = draft.texts.filter((t) => t.id !== id) })
      return { ok: true, revision: p.revision, remaining: p.texts.length }
    }
    case 'list_people':
      return { people: PEOPLE }
    case 'add_character': {
      const pid = pick(args, ['personId', 'person']) || 'waldo'
      const character = makeCharacter({ ...args, personId: pid, start: args.start !== undefined ? args.start : 0 })
      commit(session, (draft) => { draft.characters.push(character) })
      return { ok: true, revision: p.revision, character }
    }
    case 'update_character': {
      const id = pick(args, ['id', 'characterId'])
      if (!id) throw new Error('update_character requires id')
      commit(session, (draft) => { applyCharacterPatch(mustFind(draft.characters, id, 'Character'), args) })
      return { ok: true, revision: p.revision, character: mustFind(p.characters, id, 'Character') }
    }
    case 'remove_character': {
      const id = pick(args, ['id', 'characterId'])
      mustFind(p.characters, id, 'Character')
      commit(session, (draft) => { draft.characters = draft.characters.filter((c) => c.id !== id) })
      return { ok: true, revision: p.revision, remaining: p.characters.length }
    }
    case 'add_caption': {
      const text = pick(args, ['text', 'content'])
      if (!String(text || '').trim()) throw new Error('add_caption requires text')
      const lastEnd = p.captions.reduce((m, c) => Math.max(m, c.end), 0)
      const start = args.start !== undefined ? num(args.start, lastEnd) : lastEnd
      const caption = makeCaption({ text: String(text), start, end: args.end !== undefined ? args.end : start + num(args.duration, 3) })
      commit(session, (draft) => { draft.captions.push(caption); draft.captions.sort((a, b) => a.start - b.start) })
      return { ok: true, revision: p.revision, caption }
    }
    case 'update_caption': {
      const id = pick(args, ['id', 'captionId'])
      if (!id) throw new Error('update_caption requires id')
      commit(session, (draft) => {
        const c = mustFind(draft.captions, id, 'Caption')
        if (args.text !== undefined) c.text = String(args.text)
        if (args.start !== undefined) c.start = clamp(num(args.start, c.start), 0, 3600, c.start)
        if (args.end !== undefined) c.end = clamp(num(args.end, c.end), c.start + 0.3, 7200, c.end)
        draft.captions.sort((a, b) => a.start - b.start)
      })
      return { ok: true, revision: p.revision, caption: mustFind(p.captions, id, 'Caption') }
    }
    case 'remove_caption': {
      const id = pick(args, ['id', 'captionId'])
      mustFind(p.captions, id, 'Caption')
      commit(session, (draft) => { draft.captions = draft.captions.filter((c) => c.id !== id) })
      return { ok: true, revision: p.revision, remaining: p.captions.length }
    }
    case 'set_filter': {
      const fid = pick(args, ['filterId', 'filter', 'id'])
      const f = filterById(String(fid || ''))
      if (fid && !FILTERS.some((x) => x.id === fid)) throw new Error(`Unknown filter: ${fid}. Filters: ${FILTERS.map((x) => x.id).join(', ')}`)
      commit(session, (draft) => {
        draft.filterId = f.id
        const inten = pick(args, ['intensity', 'filterIntensity'])
        if (inten !== undefined) draft.filterIntensity = clamp(num(inten, 1), 0, 1, 1)
      })
      return { ok: true, revision: p.revision, filterId: p.filterId, filterNameKu: filterById(p.filterId).nameKu, intensity: p.filterIntensity }
    }
    case 'set_adjustments': {
      const input = args.adjustments && typeof args.adjustments === 'object' ? args.adjustments : args
      commit(session, (draft) => {
        if (args.reset === true) draft.adjustments = { ...DEFAULT_ADJUSTMENTS }
        for (const k of ['brightness', 'contrast', 'saturation', 'hue', 'grayscale', 'sepia', 'blur']) {
          if (input[k] !== undefined) {
            const lim = { brightness: [0.2, 2.5], contrast: [0.2, 2.5], saturation: [0, 3], hue: [-180, 180], grayscale: [0, 1], sepia: [0, 1], blur: [0, 12] }[k]
            draft.adjustments[k] = clamp(num(input[k], draft.adjustments[k]), lim[0], lim[1], draft.adjustments[k])
          }
        }
      })
      return { ok: true, revision: p.revision, adjustments: p.adjustments }
    }
    case 'set_effect': {
      const eid = pick(args, ['effectId', 'effect', 'id'])
      if (!eid || !EFFECTS.some((e) => e.id === eid)) throw new Error(`Unknown effect: ${eid}. Effects: ${EFFECTS.map((e) => e.id).join(', ')}`)
      commit(session, (draft) => {
        const cur = draft.effects[eid] || { enabled: false, intensity: 0.5 }
        draft.effects[eid] = {
          enabled: args.enabled !== undefined ? !!args.enabled : args.toggle === true ? !cur.enabled : cur.enabled,
          intensity: args.intensity !== undefined ? clamp(num(args.intensity, cur.intensity), 0, 1, cur.intensity) : cur.intensity,
        }
      })
      return { ok: true, revision: p.revision, effectId: eid, state: p.effects[eid] }
    }
    case 'set_transition': {
      const id = pick(args, ['clipId', 'id'])
      const transition = pick(args, ['transition', 'transitionId'])
      if (!TRANSITIONS.includes(transition)) throw new Error(`transition must be one of: ${TRANSITIONS.join(', ')}`)
      commit(session, (draft) => {
        const c = mustFind(draft.clips, id, 'Clip')
        c.transition = transition
        const d = pick(args, ['duration', 'transitionDuration'])
        if (d !== undefined) c.transitionDuration = clamp(num(d, c.transitionDuration), 0.1, 3, c.transitionDuration)
      })
      return { ok: true, revision: p.revision, clip: mustFind(p.clips, id, 'Clip') }
    }
    case 'set_audio': {
      commit(session, (draft) => {
        if ('music' in args) draft.audio.music = args.music ? String(args.music) : null
        if (args.volume !== undefined) draft.audio.volume = clamp(num(args.volume, draft.audio.volume), 0, 1, draft.audio.volume)
        if (args.muted !== undefined) draft.audio.muted = !!args.muted
      })
      return { ok: true, revision: p.revision, audio: p.audio }
    }
    case 'apply_preset': {
      const pid = pick(args, ['presetId', 'preset', 'id'])
      const preset = PRESETS.find((x) => x.id === pid)
      if (!preset) throw new Error(`Unknown preset: ${pid}. Presets: ${PRESETS.map((x) => x.id).join(', ')}`)
      commit(session, (draft) => {
        draft.filterId = preset.filterId
        draft.filterIntensity = preset.filterIntensity
        draft.adjustments = { ...DEFAULT_ADJUSTMENTS, ...preset.adjustments }
        for (const eid of Object.keys(draft.effects)) {
          draft.effects[eid] = { ...draft.effects[eid], enabled: preset.effects.includes(eid) }
        }
      })
      return { ok: true, revision: p.revision, presetId: preset.id, nameKu: preset.nameKu }
    }
    case 'set_keyframe': {
      const clipId = pick(args, ['clipId', 'id'])
      const src = mustFind(p.clips, clipId, 'Clip')
      const time = num(pick(args, ['time', 'at']), NaN)
      if (!Number.isFinite(time) || time < src.start || time > src.start + src.duration) {
        throw new Error(`set_keyframe time must be inside the clip (${src.start}..${src.start + src.duration})`)
      }
      const provided = {}
      for (const k of ['opacity', 'scale', 'x', 'y', 'rotation']) {
        if (args[k] !== undefined) provided[k] = num(args[k], src[k === 'rotation' ? 'rotation' : k])
      }
      const values = Object.keys(provided).length ? provided : clipValuesAt(src, time)
      let saved = null
      commit(session, (draft) => {
        const c = mustFind(draft.clips, clipId, 'Clip')
        const t = Math.round(time * 100) / 100
        const i = c.keyframes.findIndex((k) => Math.abs(k.time - t) < 0.05)
        if (i >= 0) {
          saved = { ...c.keyframes[i], ...provided }
          c.keyframes[i] = saved
        } else {
          saved = { id: uid('kf'), time: t, ...values }
          c.keyframes.push(saved)
        }
        c.keyframes = c.keyframes.map(normalizeKeyframe).filter(Boolean).sort((a, b) => a.time - b.time)
        saved = c.keyframes.find((k) => Math.abs(k.time - t) < 0.05 && (!args.keyframeId || k.id === args.keyframeId)) || saved
      })
      return { ok: true, revision: p.revision, keyframe: saved, clipKeyframes: mustFind(p.clips, clipId, 'Clip').keyframes }
    }
    case 'remove_keyframe': {
      const clipId = pick(args, ['clipId', 'id'])
      const c0 = mustFind(p.clips, clipId, 'Clip')
      const kid = pick(args, ['keyframeId', 'keyframe_id'])
      const kt = pick(args, ['time', 'at'])
      const target = kid ? c0.keyframes.find((k) => k.id === kid) : c0.keyframes.find((k) => Math.abs(k.time - num(kt, NaN)) < 0.05)
      if (!target) throw new Error(`Keyframe not found (id=${kid || ''} time=${kt ?? ''}). Call list_keyframes.`)
      commit(session, (draft) => {
        const c = mustFind(draft.clips, clipId, 'Clip')
        c.keyframes = c.keyframes.filter((k) => k.id !== target.id)
      })
      return { ok: true, revision: p.revision, removed: target.id, remaining: mustFind(p.clips, clipId, 'Clip').keyframes.length }
    }
    case 'list_keyframes': {
      const clipId = pick(args, ['clipId', 'id'])
      const c = mustFind(p.clips, clipId, 'Clip')
      return {
        clipId: c.id, clipName: c.name,
        baseValues: { opacity: c.opacity, scale: c.scale, x: c.x, y: c.y, rotation: c.rotation || 0 },
        range: [c.start, c.start + c.duration],
        keyframes: c.keyframes,
      }
    }
    case 'set_caption_style': {
      const style = pick(args, ['style', 'captionStyle', 'id'])
      if (!CAPTION_STYLES.includes(style)) throw new Error(`captionStyle must be one of: ${CAPTION_STYLES.join(', ')} (pill | karaoke word-highlight | bold | minimal)`)
      commit(session, (draft) => { draft.captionStyle = style })
      return { ok: true, revision: p.revision, captionStyle: style }
    }
    case 'set_track_visibility': {
      const rawTrack = String(pick(args, ['track', 'name']) || '').toLowerCase()
      const map = { video: 'video', text: 'texts', texts: 'texts', caption: 'captions', captions: 'captions' }
      const track = map[rawTrack]
      if (!track) throw new Error(`track must be one of: video, texts, captions`)
      commit(session, (draft) => {
        if (args.visible !== undefined) draft.tracks[track] = !!args.visible
        else if (args.toggle === true) draft.tracks[track] = !draft.tracks[track]
      })
      return { ok: true, revision: p.revision, tracks: p.tracks }
    }
    case 'add_marker': {
      const time = clamp(num(pick(args, ['time', 'at']), 0), 0, 7200, 0)
      const marker = {
        id: uid('marker'), time: Math.round(time * 10) / 10,
        label: String(pick(args, ['label', 'name']) || `مارکەر ${p.markers.length + 1}`),
        color: String(pick(args, ['color']) || '#f5c542'),
      }
      commit(session, (draft) => { draft.markers.push(marker); draft.markers.sort((a, b) => a.time - b.time) })
      return { ok: true, revision: p.revision, marker }
    }
    case 'update_marker': {
      const id = pick(args, ['id', 'markerId'])
      const m0 = mustFind(p.markers, id, 'Marker')
      commit(session, (draft) => {
        const m = mustFind(draft.markers, id, 'Marker')
        if (args.label !== undefined) m.label = String(args.label)
        if (args.time !== undefined) m.time = Math.round(clamp(num(args.time, m.time), 0, 7200, m.time) * 10) / 10
        if (args.color !== undefined) m.color = String(args.color)
        draft.markers.sort((a, b) => a.time - b.time)
      })
      return { ok: true, revision: p.revision, marker: mustFind(p.markers, id, 'Marker') }
    }
    case 'remove_marker': {
      const id = pick(args, ['id', 'markerId'])
      mustFind(p.markers, id, 'Marker')
      commit(session, (draft) => { draft.markers = draft.markers.filter((m) => m.id !== id) })
      return { ok: true, revision: p.revision, remaining: p.markers.length }
    }
    case 'render_preview': {
      const t = clamp(num(pick(args, ['time', 'at']), 0), 0, projectDuration(p), 0)
      const svg = renderPreviewSvg(p, t)
      return { time: round2(t), svg, summary: frameSummary(p, t), revision: p.revision }
    }
    case 'export_manifest': {
      const format = args.format === 'mp4' ? 'mp4' : 'webm'
      return { ok: true, format, ...buildExportManifest(p, format), revision: p.revision }
    }
    case 'save_snapshot': {
      const name = String(pick(args, ['name']) || `snapshot-r${p.revision}`)
      session.snapshots[name] = clone(p)
      touch(session)
      return { ok: true, revision: p.revision, snapshot: name, snapshots: Object.keys(session.snapshots) }
    }
    case 'list_snapshots':
      return {
        snapshots: Object.entries(session.snapshots).map(([name, snap]) => ({
          name, revision: snap.revision, updatedAt: snap.updatedAt, clips: snap.clips?.length || 0,
        })),
      }
    case 'load_snapshot': {
      const name = String(pick(args, ['name', 'id']) || '')
      if (!session.snapshots[name]) throw new Error(`Snapshot not found: ${name}. Stored: ${Object.keys(session.snapshots).join(', ') || '(none)'}`)
      loadInto(session, session.snapshots[name])
      return { ok: true, revision: session.project.revision, loaded: name }
    }
    case 'validate_project':
      return { ok: true, revision: p.revision, ...validateProject(p) }
    case 'undo': {
      if (!session.past.length) return { ok: false, revision: p.revision, message: 'Nothing to undo' }
      const before = p.revision
      session.future.unshift(clone(p))
      session.project = normalizeProject(session.past.pop())
      touch(session, before)
      return { ok: true, revision: session.project.revision, summary: projectSummary(session.project) }
    }
    case 'redo': {
      if (!session.future.length) return { ok: false, revision: p.revision, message: 'Nothing to redo' }
      const before = p.revision
      session.past.push(clone(p))
      session.project = normalizeProject(session.future.shift())
      touch(session, before)
      return { ok: true, revision: session.project.revision, summary: projectSummary(session.project) }
    }
    default:
      throw new Error(`Unknown tool: ${name}. Tools: ${TOOLS.map((t) => t.name).join(', ')}`)
  }
}

function validateProject(p) {
  const errors = []
  const warnings = []
  if (!p.clips.length) warnings.push('Project has no clips — add_clip first.')
  const sorted = [...p.clips].sort((a, b) => a.start - b.start)
  for (let i = 1; i < sorted.length; i++) {
    const prevEnd = sorted[i - 1].start + sorted[i - 1].duration
    if (sorted[i].start < prevEnd - 0.01) warnings.push(`Clips overlap: "${sorted[i].name}" starts before "${sorted[i - 1].name}" ends.`)
  }
  for (const c of p.clips) {
    if (!(c.duration > 0)) errors.push(`Clip "${c.name}" has non-positive duration.`)
    if (c.kind === 'video' && !c.sourceUrl) warnings.push(`Video clip "${c.name}" has no sourceUrl (in the web studio it was probably an uploaded blob).`)
  }
  for (const t of p.texts) if (!String(t.content).trim()) warnings.push('A text overlay is empty.')
  return {
    valid: errors.length === 0,
    errors, warnings,
    stats: { duration: round2(projectDuration(p)), clips: p.clips.length, texts: p.texts.length, captions: p.captions.length },
  }
}

function frameSummary(p, t) {
  const clip = p.clips.find((c) => t >= c.start && t < c.start + c.duration) || null
  return {
    time: round2(t),
    activeClip: clip ? { id: clip.id, name: clip.name, kind: clip.kind, scene: clip.scene } : null,
    activeTexts: p.texts.filter((x) => t >= x.start && t < x.start + x.duration).map((x) => x.content),
    activeCaption: (p.captions.find((c) => t >= c.start && t < c.end) || {}).text || null,
    filter: p.filterId,
    effectsEnabled: EFFECTS.filter((e) => p.effects[e.id]?.enabled).map((e) => e.id),
  }
}

/* ---------------- SVG preview + export manifest ---------------- */

const SCENE_SVG = {
  'zagros-dawn': { sky: ['#f9a8d4', '#fdba74', '#312e81'], sun: '#fff3d6', far: '#7c5cbf', mid: '#4c3485', near: '#241040' },
  'zagros-sunset': { sky: ['#7c2d52', '#fb923c', '#1e1b4b'], sun: '#ffd9a0', far: '#8a3b63', mid: '#4a1e4d', near: '#220a33' },
  'zagros-night': { sky: ['#0c0a2e', '#4338ca', '#0f172a'], sun: '#e0e7ff', far: '#3730a3', mid: '#1e1b4b', near: '#0b0620' },
  'erbil-skyline': { sky: ['#38bdf8', '#fda4af', '#312e81'], sun: '#fff7ed', far: '#7c6cc9', mid: '#46337d', near: '#1d1140' },
}

const esc = (s) => String(s).replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[ch]))

function ridgePoints(w, h, base, amp, seed) {
  const pts = [`0,${h}`]
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * w
    const y = base - Math.abs(Math.sin(i * 1.7 + seed) * amp) - Math.sin(i * 0.6 + seed * 2) * amp * 0.35
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`)
  }
  pts.push(`${w},${h}`)
  return pts.join(' ')
}

export function renderPreviewSvg(p, t) {
  const w = 960
  const h = Math.round((960 * p.height) / p.width)
  const clip = p.clips.find((c) => t >= c.start && t < c.start + c.duration)
  const scene = clip?.scene && DEMO_SCENES.includes(clip.scene) ? clip.scene : 'zagros-dawn'
  const spec = SCENE_SVG[scene]
  const local = clip ? clip.trimStart + (t - clip.start) * clip.speed : t
  const sunX = w * (0.22 + 0.55 * Math.min(1, Math.max(0, local / 9)))
  const sunY = h * (scene === 'zagros-night' ? 0.22 : 0.52 - 0.2 * Math.min(1, Math.max(0, local / 9)))
  const texts = p.tracks?.texts === false ? [] : p.texts.filter((x) => t >= x.start && t < x.start + x.duration)
  const caption = p.tracks?.captions === false ? null : p.captions.find((c) => t >= c.start && t < c.end)
  const vals = clip ? clipValuesAt(clip, t) : null
  const textEls = texts.map((tx) => {
    const fs = Math.max(11, (tx.fontSize * w) / 1280)
    const x = (tx.x / 100) * w, y = (tx.y / 100) * h
    const content = esc(tx.content)
    const plate = tx.background
      ? `<rect x="${x - tx.content.length * fs * 0.42 - 10}" y="${y - fs * 0.78}" width="${Math.max(40, tx.content.length * fs * 0.84 + 20)}" height="${fs * 1.56}" rx="${fs * 0.3}" fill="${esc(tx.background)}"/>`
      : ''
    const stroke = (tx.borderWidth || 0) > 0 ? ` stroke="${esc(tx.borderColor || '#ffffff')}" stroke-width="${Math.max(0.6, ((tx.borderWidth || 0) * w) / 1280)}" paint-order="stroke"` : ''
    const shadowStyle = (tx.shadow || 0) > 0 ? ` style="filter: drop-shadow(0 ${(4 + tx.shadow * 6).toFixed(1)}px ${(6 + tx.shadow * 10).toFixed(1)}px rgba(0,0,0,${(0.75 * tx.shadow).toFixed(2)}))"` : ''
    return `${plate}<text x="${x}" y="${y}" font-family="'Noto Sans Arabic',sans-serif" font-size="${fs}" font-weight="${tx.fontWeight}" fill="${esc(tx.color)}" text-anchor="middle" dominant-baseline="middle"${stroke}${shadowStyle}>${content}</text>`
  }).join('')
  // Clip transform from keyframes + mask/crop clip-path for the scene group.
  const gAttrs = []
  let clipDef = ''
  if (clip && vals) {
    const cx = w / 2 + (vals.x / 100) * w
    const cy = h / 2 + (vals.y / 100) * h
    const sxv = (clip.flipX ? -1 : 1) * vals.scale
    gAttrs.push(`opacity="${vals.opacity.toFixed(3)}"`)
    gAttrs.push(`transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${vals.rotation.toFixed(1)}) scale(${sxv.toFixed(3)} ${vals.scale.toFixed(3)}) translate(${(-w / 2).toFixed(1)} ${(-h / 2).toFixed(1)})"`)
    const mask = clip.mask && clip.mask !== 'none' ? clip.mask : null
    const crop = clip.crop && (clip.crop.top > 0 || clip.crop.right > 0 || clip.crop.bottom > 0 || clip.crop.left > 0) ? clip.crop : null
    if (mask || crop) {
      let shape = ''
      if (mask === 'ellipse' || mask === 'heart') shape = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w * 0.42}" ry="${h * 0.42}"/>`
      else if (mask === 'diamond') shape = `<polygon points="${w / 2},${h * 0.02} ${w * 0.98},${h / 2} ${w / 2},${h * 0.98} ${w * 0.02},${h / 2}"/>`
      else if (mask === 'triangle') shape = `<polygon points="${w / 2},${h * 0.03} ${w * 0.97},${h * 0.97} ${w * 0.03},${h * 0.97}"/>`
      else if (mask === 'star') {
        const pts = []
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 0.48 : 0.2
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          pts.push(`${(w / 2 + Math.cos(a) * r * w).toFixed(1)},${(h / 2 + Math.sin(a) * r * h).toFixed(1)}`)
        }
        shape = `<polygon points="${pts.join(' ')}"/>`
      } else if (crop) {
        shape = `<rect x="${(crop.left / 100) * w}" y="${(crop.top / 100) * h}" width="${w * (1 - (crop.left + crop.right) / 100)}" height="${h * (1 - (crop.top + crop.bottom) / 100)}"/>`
      }
      clipDef = `<clipPath id="sipan-clip">${shape}</clipPath>`
      gAttrs.push('clip-path="url(#sipan-clip)"')
    }
  }
  const stars = scene === 'zagros-night'
    ? Array.from({ length: 60 }, (_, i) => `<circle cx="${((Math.sin(i * 127.1) * 0.5 + 0.5) * w).toFixed(1)}" cy="${((Math.cos(i * 269.5) * 0.5 + 0.5) * h * 0.5).toFixed(1)}" r="1.4" fill="#fff" opacity="0.8"/>`).join('')
    : ''
  const sceneGroup = `<rect width="${w}" height="${h}" fill="url(#sky)"/>${stars}`
    + `<circle cx="${sunX.toFixed(1)}" cy="${sunY.toFixed(1)}" r="${scene === 'zagros-night' ? 20 : 30}" fill="${spec.sun}"/>`
    + `<polygon points="${ridgePoints(w, h, h * 0.62, h * 0.16, 1.3)}" fill="${spec.far}"/>`
    + `<polygon points="${ridgePoints(w, h, h * 0.74, h * 0.15, 4.1)}" fill="${spec.mid}"/>`
    + `<polygon points="${ridgePoints(w, h, h * 0.88, h * 0.13, 7.7)}" fill="${spec.near}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`
    + `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${spec.sky[0]}"/><stop offset="0.55" stop-color="${spec.sky[1]}"/><stop offset="1" stop-color="${spec.sky[2]}"/></linearGradient>${clipDef}</defs>`
    + (p.tracks?.video === false ? `<rect width="${w}" height="${h}" fill="#000"/>` : `<g ${gAttrs.join(' ')}>${sceneGroup}</g>`)
    + (p.effects.vignette?.enabled ? `<rect width="${w}" height="${h}" fill="none"/>` : '')
    + textEls
    + (caption ? `<rect x="${w * 0.18}" y="${h * 0.86}" width="${w * 0.64}" height="${Math.max(26, h * 0.055)}" rx="12" fill="rgba(0,0,0,0.62)"/><text x="${w / 2}" y="${h * 0.86 + Math.max(13, h * 0.027)}" font-family="'Noto Sans Arabic',sans-serif" font-size="${Math.max(13, w * 0.026)}" fill="#fff" text-anchor="middle" dominant-baseline="middle">${esc(caption.text)}</text>` : '')
    + (p.effects.letterbox?.enabled ? `<rect width="${w}" height="${h * 0.09}" fill="#000"/><rect y="${h * 0.91}" width="${w}" height="${h * 0.09}" fill="#000"/>` : '')
    + `<text x="10" y="${h - 8}" font-family="monospace" font-size="11" fill="rgba(255,255,255,0.55)">${esc(p.filterId)} · ${round2(t)}s · ${esc(clip ? clip.name : 'no clip')}</text>`
    + `</svg>`
}

export function buildExportManifest(p, format = 'webm') {
  const vf = filterById(p.filterId).ffmpeg
  const segments = [...p.clips].sort((a, b) => a.start - b.start).map((c) => ({
    name: c.name, kind: c.kind, scene: c.scene,
    source: c.kind === 'demo' ? `sipan-demo:${c.scene}` : c.sourceUrl || '(uploaded file — provide locally for ffmpeg)',
    timelineIn: round2(c.start), timelineOut: round2(c.start + c.duration),
    trimIn: round2(c.trimStart), trimOut: round2(c.trimEnd),
    speed: c.speed, volume: p.audio.muted ? 0 : round2(c.volume * p.audio.volume),
    transition: c.transition, transitionDuration: c.transitionDuration, animationOut: c.animationOut,
    rotation: c.rotation, flipX: c.flipX, fit: c.fit, crop: c.crop, mask: c.mask,
    backgroundBlur: c.backgroundBlur, keyframes: c.keyframes,
  }))
  const inputs = segments.map((s, i) => `  -i "${s.source}" # [${i}] ${s.name}`).join('\n')
  const ffmpegCommand = [
    `# Sipan Effects — render "${p.name}" (${p.width}x${p.height} @ ${p.fps}fps, ${projectDuration(p).toFixed(1)}s)`,
    '# Demo scenes are drawn by the studio; export them from the web UI (هەناردەکردن) or record the stage.',
    'ffmpeg \\',
    inputs,
    `  -filter_complex "[0:v]${vf},setpts=PTS/${segments[0]?.speed || 1}[v0];[v0]format=yuv420p[v]" \\`,
    `  -map "[v]" -c:v ${format === 'mp4' ? 'libx264 -preset medium -crf 18' : 'libvpx-vp9 -b:v 0 -crf 30'} -r ${p.fps} "sipan-export.${format}"`,
  ].join('\n')
  return {
    projectName: p.name,
    format: p.width + 'x' + p.height + '@' + p.fps,
    duration: round2(projectDuration(p)),
    filter: { id: p.filterId, nameKu: filterById(p.filterId).nameKu, intensity: p.filterIntensity, ffmpeg: vf },
    adjustments: p.adjustments,
    effects: Object.entries(p.effects).filter(([, v]) => v.enabled).map(([k, v]) => ({ id: k, intensity: v.intensity })),
    audio: p.audio,
    captionStyle: p.captionStyle, tracks: p.tracks, markers: p.markers,
    segments,
    texts: p.texts,
    captions: p.captions,
    ffmpegCommand,
    note: 'In the web studio, هەناردەکردن renders demo scenes, uploaded videos, texts, captions, filters and effects to a downloadable video file.',
  }
}

/* ---------------- tool catalog (shared by HTTP + remote) ---------------- */

const S = (description) => ({ type: 'string', description })
const N = (description) => ({ type: 'number', description })
const B = (description) => ({ type: 'boolean', description })
const O = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}) })

export const TOOLS = [
  { name: 'get_project', description: 'Get the FULL current Sipan Effects video project (clips, texts, captions, filter, effects, audio) plus catalog ids. Start here to see what an agent controls.', inputSchema: O({}) },
  { name: 'get_summary', description: 'Compact project summary: name, duration, timeline, filter, effects, audio, revision.', inputSchema: O({}) },
  { name: 'list_catalog', description: 'List all filters, effects, transitions, demo scenes, presets and music options with Kurdish names.', inputSchema: O({}) },
  { name: 'create_project', description: 'Create a new blank project (or demo with demo:true). Sets name/width/height/fps (e.g. 720x1280 for Reels).', inputSchema: O({ name: S('Project name'), width: N('Width px'), height: N('Height px'), fps: N('FPS'), demo: B('Start from the Zagros demo project') }) },
  { name: 'reset_project', description: 'Reset to the bundled Kurdish Zagros demo project.', inputSchema: O({}) },
  { name: 'set_meta', description: 'Update project name, width, height or fps.', inputSchema: O({ name: S('Name'), width: N('Width'), height: N('Height'), fps: N('FPS') }) },
  { name: 'import_project', description: 'Replace the whole project with a JSON object (from the web studio export, or a hand-built project).', inputSchema: O({ project: { type: 'object', description: 'Full project JSON' } }, ['project']) },
  { name: 'add_clip', description: 'Add a clip at the end of the timeline (or at start). kind: demo (scene: zagros-dawn|zagros-sunset|zagros-night|erbil-skyline), video/image (sourceUrl). Supports duration, trimStart, speed, volume, opacity, scale, x, y, transition.', inputSchema: O({ name: S('Clip name'), kind: S('demo|video|image'), scene: S('Demo scene id'), sourceUrl: S('Video/image URL'), start: N('Timeline start (s)'), duration: N('Duration (s)'), trimStart: N('Trim in (s)'), speed: N('Speed multiplier'), volume: N('Volume 0..1'), transition: S('none|fade|zoom|slide|blur') }) },
  { name: 'update_clip', description: 'Patch a clip by id: trimStart/trimEnd/duration, speed, volume, opacity, scale, x, y, start, name, transition, animationOut, rotation, flipX, fit (cover|contain), crop {top,right,bottom,left} %, backgroundBlur, mask (none|ellipse|diamond|triangle|heart|star), keyframes array.', inputSchema: O({ id: S('Clip id (required)'), name: S('Name'), start: N('Start s'), duration: N('Duration s'), trimStart: N('Trim in'), trimEnd: N('Trim out'), speed: N('Speed'), volume: N('Volume 0..1'), opacity: N('Opacity 0..1'), scale: N('Scale'), x: N('X %'), y: N('Y %'), transition: S('Transition'), transitionDuration: N('Transition seconds'), animationOut: S('Exit animation'), rotation: N('Degrees'), flipX: B('Flip horizontally'), fit: S('cover|contain'), backgroundBlur: B('Blurred background fill'), mask: S('Mask preset'), cropTop: N('Crop top %'), cropBottom: N('Crop bottom %'), cropLeft: N('Crop left %'), cropRight: N('Crop right %') }, ['id']) },
  { name: 'remove_clip', description: 'Delete a clip by id.', inputSchema: O({ id: S('Clip id') }, ['id']) },
  { name: 'duplicate_clip', description: 'Copy a clip to the end of the timeline.', inputSchema: O({ id: S('Clip id') }, ['id']) },
  { name: 'move_clip', description: 'Reorder a clip: direction left/right, or toIndex (0-based on the sorted timeline). Re-lays clips end-to-end.', inputSchema: O({ id: S('Clip id'), direction: S('left|right'), toIndex: N('Target index') }, ['id']) },
  { name: 'split_clip', description: 'Split a clip at an absolute timeline time (seconds).', inputSchema: O({ id: S('Clip id'), at: N('Split time (s)') }, ['id', 'at']) },
  { name: 'add_text', description: 'Add a Kurdish text overlay on the video: content, start, duration, x/y (%), fontSize (at 1280 stage), color, background, fontWeight, animation (fade|pop|slide|typewriter|none), borderWidth+borderColor outline, shadow 0..1.', inputSchema: O({ content: S('Text (required)'), start: N('Start s'), duration: N('Duration s'), x: N('X %'), y: N('Y %'), fontSize: N('Font size'), color: S('Color'), background: S('Plate color or empty'), fontWeight: N('400-900'), animation: S('Animation'), align: S('center|right|left'), borderWidth: N('Outline px'), borderColor: S('Outline color'), shadow: N('Shadow 0..1') }, ['content']) },
  { name: 'update_text', description: 'Patch a text overlay by id (content, timing, position, size, color, animation…).', inputSchema: O({ id: S('Text id'), content: S('Content'), start: N('Start'), duration: N('Duration'), x: N('X %'), y: N('Y %'), fontSize: N('Size'), color: S('Color'), background: S('Background'), animation: S('Animation') }, ['id']) },
  { name: 'remove_text', description: 'Delete a text overlay by id.', inputSchema: O({ id: S('Text id') }, ['id']) },
  { name: 'list_people', description: 'List the 3D low-poly people available (ids, Kurdish names, default part colours).', inputSchema: O({}) },
  { name: 'add_character', description: 'Add a 3D person on the stage. personId: waldo|man71|woman215|man226|man278|woman210|man161|man66. Options: start, duration, x/y (% centre), scale, mode (drop=physics fall+bounce, walk, still), vx/vy (throw velocity %/s), gravity, bounce 0..0.95, spin deg/s, groundY (% feet line), flipX, opacity, colours skin/hair/shirt/pants/shoes/eyes (hex), waldoPattern (keep Waldo stripes).', inputSchema: O({ personId: S('Person id'), start: N('Start s'), duration: N('Duration s'), x: N('X %'), y: N('Y %'), scale: N('Scale'), mode: S('drop|walk|still'), vx: N('Velocity X %/s'), vy: N('Velocity Y %/s'), gravity: N('Gravity %/s^2'), bounce: N('Bounce 0..0.95'), spin: N('Spin deg/s'), groundY: N('Ground line %'), flipX: { type: 'boolean' }, opacity: N('Opacity 0..1'), skin: S('Skin hex'), hair: S('Hair hex'), shirt: S('Shirt hex'), pants: S('Pants hex'), shoes: S('Shoes hex'), eyes: S('Eye hex'), waldoPattern: { type: 'boolean' } }) },
  { name: 'update_character', description: 'Update a 3D character by id (same fields as add_character, incl. nested colors object).', inputSchema: O({ id: S('Character id (required)'), personId: S('Person id'), start: N('Start s'), duration: N('Duration s'), x: N('X %'), y: N('Y %'), scale: N('Scale'), mode: S('drop|walk|still'), vx: N('VX'), vy: N('VY'), gravity: N('Gravity'), bounce: N('Bounce'), spin: N('Spin'), groundY: N('Ground %'), skin: S('Skin hex'), hair: S('Hair hex'), shirt: S('Shirt hex'), pants: S('Pants hex'), shoes: S('Shoes hex'), eyes: S('Eye hex'), waldoPattern: { type: 'boolean' } }, ['id']) },
  { name: 'remove_character', description: 'Remove a 3D character by id.', inputSchema: O({ id: S('Character id (required)') }, ['id']) },
  { name: 'add_caption', description: 'Add a Kurdish caption. Defaults: after the last caption, 3s long.', inputSchema: O({ text: S('Caption text (required)'), start: N('Start s'), end: N('End s'), duration: N('Duration s') }, ['text']) },
  { name: 'update_caption', description: 'Patch a caption (text/start/end).', inputSchema: O({ id: S('Caption id'), text: S('Text'), start: N('Start'), end: N('End') }, ['id']) },
  { name: 'remove_caption', description: 'Delete a caption by id.', inputSchema: O({ id: S('Caption id') }, ['id']) },
  { name: 'set_filter', description: 'Set the video filter preset and intensity 0..1. Filters: ' + FILTERS.map((f) => f.id).join(', '), inputSchema: O({ filterId: S('Filter id'), intensity: N('0..1') }, ['filterId']) },
  { name: 'set_adjustments', description: 'Set color adjustments: brightness/contrast/saturation (number), hue (degrees), grayscale/sepia (0..1), blur (px). reset:true restores defaults.', inputSchema: O({ brightness: N('Brightness'), contrast: N('Contrast'), saturation: N('Saturation'), hue: N('Hue deg'), grayscale: N('Grayscale 0..1'), sepia: N('Sepia 0..1'), blur: N('Blur px'), reset: B('Reset all') }) },
  { name: 'set_effect', description: 'Enable/disable an effect with intensity 0..1. Effects: ' + EFFECTS.map((e) => e.id).join(', '), inputSchema: O({ effectId: S('Effect id'), enabled: B('Enabled'), intensity: N('0..1') }, ['effectId']) },
  { name: 'set_transition', description: 'Set a clip entrance transition (none|fade|zoom|slide|blur) and its duration.', inputSchema: O({ clipId: S('Clip id'), transition: S('Transition'), duration: N('Seconds') }, ['clipId', 'transition']) },
  { name: 'set_audio', description: 'Set background music name (or null), master volume 0..1, muted flag. Music options: ' + MUSIC_OPTIONS.join(', '), inputSchema: O({ music: { type: ['string', 'null'], description: 'Music track name or null' }, volume: N('Volume 0..1'), muted: B('Muted') }) },
  { name: 'apply_preset', description: 'Apply a ready-made look (filter+adjustments+effects). Presets: ' + PRESETS.map((x) => x.id).join(', '), inputSchema: O({ presetId: S('Preset id') }, ['presetId']) },
  { name: 'set_keyframe', description: 'Add/update an animation keyframe on a clip at an absolute timeline time (inside the clip range). Animatable: opacity, scale, x, y, rotation. With no values given, captures the clip base values at that time. Values interpolate smoothly (smoothstep) between keyframes.', inputSchema: O({ clipId: S('Clip id (required)'), time: N('Timeline time in seconds (required)'), opacity: N('0..1'), scale: N('Scale'), x: N('X %'), y: N('Y %'), rotation: N('Degrees') }, ['clipId', 'time']) },
  { name: 'remove_keyframe', description: 'Remove a keyframe by keyframeId, or by time within the clip.', inputSchema: O({ clipId: S('Clip id'), keyframeId: S('Keyframe id'), time: N('Keyframe time') }, ['clipId']) },
  { name: 'list_keyframes', description: 'List a clip\'s keyframes with its base values and time range.', inputSchema: O({ clipId: S('Clip id') }, ['clipId']) },
  { name: 'set_caption_style', description: 'Caption look: pill | karaoke (word-by-word highlight) | bold | minimal.', inputSchema: O({ style: S('pill|karaoke|bold|minimal') }, ['style']) },
  { name: 'set_track_visibility', description: 'Show/hide a whole track: video | texts | captions (visible flag, or toggle:true).', inputSchema: O({ track: S('video|texts|captions'), visible: B('Visible'), toggle: B('Toggle current') }, ['track']) },
  { name: 'add_marker', description: 'Add a timeline bookmark/marker at a time with a Kurdish label (defaults to now-ish 0s if omitted — pass time).', inputSchema: O({ time: N('Seconds'), label: S('Label'), color: S('Hex color') }) },
  { name: 'update_marker', description: 'Patch a marker (label/time/color).', inputSchema: O({ id: S('Marker id'), label: S('Label'), time: N('Seconds'), color: S('Hex color') }, ['id']) },
  { name: 'remove_marker', description: 'Delete a marker by id.', inputSchema: O({ id: S('Marker id') }, ['id']) },
  { name: 'render_preview', description: 'Render the frame at a timeline time as an SVG image (scene, texts, caption, filter label) so you can SEE the video layout.', inputSchema: O({ time: N('Time in seconds') }) },
  { name: 'export_manifest', description: 'Build an export manifest: EDL segments, filter/effects/audio info and a ready ffmpeg command for webm/mp4.', inputSchema: O({ format: S('webm|mp4') }) },
  { name: 'save_snapshot', description: 'Save a named snapshot of the current project.', inputSchema: O({ name: S('Snapshot name') }) },
  { name: 'list_snapshots', description: 'List saved snapshots.', inputSchema: O({}) },
  { name: 'load_snapshot', description: 'Restore a saved snapshot by name.', inputSchema: O({ name: S('Snapshot name') }, ['name']) },
  { name: 'validate_project', description: 'Validate the project structure (overlaps, empty items, missing sources) with stats.', inputSchema: O({}) },
  { name: 'undo', description: 'Undo the last agent edit.', inputSchema: O({}) },
  { name: 'redo', description: 'Redo an undone edit.', inputSchema: O({}) },
]

export const PROMPTS = [
  {
    name: 'make-kurdish-video',
    description: 'Build a complete Kurdish short video (Newroz/Zagros theme) purely with MCP tools.',
    text: 'Use the Sipan Effects MCP tools to build a complete Kurdish short video: call create_project (1280x720), add demo clips (zagros-dawn then zagros-sunset with fade/zoom transitions), add_text a big Kurdish title (animation pop) and a subtitle plate, add_caption Kurdish lines timed to the clips, set_filter sunset-newroz, set_effect vignette, set_audio a Kurdish music track, then render_preview at a few times to check the layout and validate_project. Finish with export_manifest. Work step by step and call get_project whenever you need current ids.',
  },
  {
    name: 'improve-video',
    description: 'Inspect the current project and improve its look with filter/effects/presets.',
    text: 'Call get_project and get_summary to inspect the current Sipan Effects project. Improve it: choose a fitting filter with set_filter, tune set_adjustments, enable suitable effects with set_effect, fix any overlapping clips or timing issues with update_clip/move_clip, then render_preview at the title moment to verify, and validate_project at the end. Explain each change briefly in Kurdish or English.',
  },
  {
    name: 'animate-with-keyframes',
    description: 'Animate a clip with keyframes (zoom punch-in, fade, drift, rotation) via MCP.',
    text: 'Call get_project to pick a clip, then animate it with set_keyframe: e.g. a slow zoom-in (scale 1.0 at clip start → 1.3 at clip end), a fade (opacity 0→1), a gentle x drift, or a rotation. Verify with render_preview at the start, middle and end times (the SVG preview applies interpolated keyframe values), adjust with update_clip/remove_keyframe/list_keyframes, and finish with validate_project. Explain the motion you created.',
  },
  {
    name: 'add-kurdish-captions',
    description: 'Add timed Kurdish captions to every clip of the current project.',
    text: 'Call get_project. For each clip, add_caption with a fitting Kurdish line covering that clip segment (start/end aligned to the clip). Then render_preview at the middle of each clip to check readability, and validate_project.',
  },
]
