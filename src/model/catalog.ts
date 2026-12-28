import type {
  Adjustments, Caption, CaptionStyle, CharacterOverlay, Clip, ClipCrop, ClipKeyframe, DemoScene, EffectSpec, EffectState,
  FilterSpec, Marker, MaskId, PresetSpec, Project, TextOverlay, TransitionId,
} from '../types'

let counter = 0
export const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${(++counter).toString(36)}${Math.random().toString(36).slice(2, 6)}`

export const clamp = (v: number, min: number, max: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  brightness: 1, contrast: 1, saturation: 1, hue: 0, grayscale: 0, sepia: 0, blur: 0,
}

export const FILTERS: FilterSpec[] = [
  { id: 'none', nameKu: 'هیچ', b: 1, c: 1, s: 1, h: 0, g: 0, sep: 0, thumb: 'linear-gradient(135deg,#8b9bb4,#5b6b82)', ffmpeg: 'null' },
  { id: 'cinematic', nameKu: 'سینەمایی', b: 1.02, c: 1.22, s: 0.92, h: -6, g: 0, sep: 0.12, thumb: 'linear-gradient(135deg,#2b3a4a,#c98a4b)', ffmpeg: 'eq=contrast=1.22:saturation=0.92,sepia=0.12' },
  { id: 'teal-orange', nameKu: 'تیل و پرتەقاڵی', b: 1.05, c: 1.18, s: 1.25, h: 14, g: 0, sep: 0.05, thumb: 'linear-gradient(135deg,#0f766e,#fdba74)', ffmpeg: 'eq=contrast=1.18:saturation=1.25,hue=14' },
  { id: 'sunset-newroz', nameKu: 'غروبی نەورۆز', b: 1.08, c: 1.1, s: 1.35, h: -10, g: 0, sep: 0.22, thumb: 'linear-gradient(135deg,#7c2d52,#fb923c)', ffmpeg: 'eq=saturation=1.35,sepia=0.22,hue=-10' },
  { id: 'warm-gold', nameKu: 'گەرم و ئاڵتوونی', b: 1.1, c: 1.05, s: 1.15, h: -4, g: 0, sep: 0.3, thumb: 'linear-gradient(135deg,#92400e,#fbbf24)', ffmpeg: 'eq=saturation=1.15,sepia=0.3' },
  { id: 'cold-mountain', nameKu: 'ساردی شاخ', b: 0.96, c: 1.12, s: 0.85, h: 12, g: 0, sep: 0, thumb: 'linear-gradient(135deg,#164e63,#a5f3fc)', ffmpeg: 'eq=contrast=1.12:saturation=0.85,hue=12' },
  { id: 'vivid', nameKu: 'زیندوو و ڕەنگین', b: 1.06, c: 1.15, s: 1.55, h: 0, g: 0, sep: 0, thumb: 'linear-gradient(135deg,#db2777,#22d3ee)', ffmpeg: 'eq=contrast=1.15:saturation=1.55' },
  { id: 'mono', nameKu: 'ڕەش و سپی', b: 1.05, c: 1.25, s: 1, h: 0, g: 1, sep: 0, thumb: 'linear-gradient(135deg,#111,#e5e5e5)', ffmpeg: 'eq=contrast=1.25,hue=s=0' },
  { id: 'vintage', nameKu: 'ڤینتاژ', b: 1.05, c: 0.95, s: 0.75, h: 0, g: 0, sep: 0.55, thumb: 'linear-gradient(135deg,#78350f,#d6b48c)', ffmpeg: 'eq=saturation=0.75,sepia=0.55' },
  { id: 'drama', nameKu: 'دراما', b: 0.92, c: 1.4, s: 1.05, h: 0, g: 0.15, sep: 0.08, thumb: 'linear-gradient(135deg,#000,#7f1d1d)', ffmpeg: 'eq=contrast=1.4:brightness=-0.08,hue=s=0.85' },
  { id: 'soft', nameKu: 'نەرم و خۆشەویست', b: 1.12, c: 0.92, s: 1.1, h: 0, g: 0, sep: 0.08, thumb: 'linear-gradient(135deg,#f9a8d4,#fde68a)', ffmpeg: 'eq=contrast=0.92,s=gblur=sigma=1' },
  { id: 'night-zagros', nameKu: 'شەوی زاگرۆس', b: 0.9, c: 1.2, s: 1.2, h: 24, g: 0, sep: 0, thumb: 'linear-gradient(135deg,#0c0a2e,#6366f1)', ffmpeg: 'eq=contrast=1.2:saturation=1.2,hue=24' },
]
export const filterById = (id: string) => FILTERS.find((f) => f.id === id) || FILTERS[0]

export const EFFECTS: EffectSpec[] = [
  { id: 'vignette', nameKu: 'ڤینیێت', descKu: 'تاریکبوونی کەنارەکان بۆ دەق و قوڵایی' },
  { id: 'grain', nameKu: 'دەنکۆکی فیلم', descKu: 'شێوەی فیلمی کۆن و سینەمایی' },
  { id: 'glow', nameKu: 'درەوشانەوەی شنە', descKu: 'نەرمی و بریقەیەکی خۆشەویست' },
  { id: 'letterbox', nameKu: 'شریتی سینەما', descKu: 'شریتی ڕەش لە سەرەوە و خوارەوە' },
  { id: 'shake', nameKu: 'لەرزەی جیگیر', descKu: 'جووڵەیەکی بچووکی دەستی' },
  { id: 'sparkles', nameKu: 'ئەستێرە بچووکەکان', descKu: 'قڕتەڵە درەوشاوە لەسەر وێنەکە' },
]

export const MASKS: { id: MaskId; nameKu: string }[] = [
  { id: 'none', nameKu: 'هیچ' },
  { id: 'ellipse', nameKu: 'هێلکەیی' },
  { id: 'diamond', nameKu: 'ئەڵماس' },
  { id: 'triangle', nameKu: 'سێگۆشە' },
  { id: 'heart', nameKu: 'دڵ' },
  { id: 'star', nameKu: 'ئەستێرە' },
]

/** CSS clip-path for a mask preset (stage is square-ish content, shapes are centred). */
export function maskClipPath(mask: MaskId): string | undefined {
  switch (mask) {
    case 'ellipse': return 'ellipse(42% 42% at 50% 50%)'
    case 'diamond': return 'polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%)'
    case 'triangle': return 'polygon(50% 3%, 97% 97%, 3% 97%)'
    case 'heart':
      return 'polygon(50% 96%, 12% 64%, 4% 44%, 8% 24%, 22% 12%, 38% 10%, 50% 22%, 62% 10%, 78% 12%, 92% 24%, 96% 44%, 88% 64%)'
    case 'star':
      return 'polygon(50% 2%, 61% 35%, 96% 35%, 68% 56%, 79% 90%, 50% 70%, 21% 90%, 32% 56%, 4% 35%, 39% 35%)'
    default: return undefined
  }
}

export const CAPTION_STYLES: { id: CaptionStyle; nameKu: string; descKu: string }[] = [
  { id: 'pill', nameKu: 'پلاکی مۆدێرن', descKu: 'ڕەش بە پلاکی گەورەدار — وەک ئێستا' },
  { id: 'karaoke', nameKu: 'کارائۆکە', descKu: 'وشە بەپێی کات ڕووناک دەبێتەوە' },
  { id: 'bold', nameKu: 'گەورە و قەڵەو', descKu: 'بێ پلاک، دەقی گەورە بە سێبەر' },
  { id: 'minimal', nameKu: 'مینیماڵ', descKu: 'دەقی بچووک و سادە لە خوارەوە' },
]

export interface TextTemplate {
  nameKu: string; content: string; fontSize: number; color: string; background: string
  borderWidth: number; borderColor: string; shadow: number; fontWeight: number
  animation: TextOverlay['animation']; y: number
}
export const TEXT_TEMPLATES: TextTemplate[] = [
  { nameKu: 'هەواڵی گەرم', content: 'هەواڵی گەرم!', fontSize: 64, color: '#ffffff', background: 'rgba(190,18,60,0.88)', borderWidth: 0, borderColor: '#ffffff', shadow: 0.5, fontWeight: 900, animation: 'pop', y: 18 },
  { nameKu: 'ڤیدیۆی نوێم', content: 'ڤیدیۆی نوێم', fontSize: 72, color: '#ffffff', background: '', borderWidth: 6, borderColor: '#ff4d8d', shadow: 0.7, fontWeight: 900, animation: 'pop', y: 24 },
  { nameKu: 'لایک و فۆڵۆ بکە', content: 'لایک و فۆڵۆ بکە', fontSize: 52, color: '#111827', background: 'rgba(250,204,21,0.92)', borderWidth: 0, borderColor: '#111827', shadow: 0, fontWeight: 800, animation: 'slide', y: 80 },
  { nameKu: 'لە کوردستانەوە', content: 'لە کوردستانەوە', fontSize: 60, color: '#ffe9b8', background: '', borderWidth: 0, borderColor: '#000000', shadow: 1, fontWeight: 800, animation: 'fade', y: 70 },
  { nameKu: 'ناونیشانی سینەمایی', content: 'فیلمی نوێ', fontSize: 84, color: '#f5c542', background: '', borderWidth: 0, borderColor: '#000000', shadow: 0.8, fontWeight: 900, animation: 'fade', y: 45 },
  { nameKu: 'ژێرنووسی سۆشیال', content: 'سەیر بکە تا کۆتایی', fontSize: 42, color: '#ffffff', background: 'rgba(0,0,0,0.6)', borderWidth: 0, borderColor: '#ffffff', shadow: 0, fontWeight: 700, animation: 'fade', y: 82 },
]

export const TRANSITIONS: { id: TransitionId; nameKu: string }[] = [
  { id: 'none', nameKu: 'هیچ' },
  { id: 'fade', nameKu: 'تێپەڕبوون (Fade)' },
  { id: 'zoom', nameKu: 'زوم' },
  { id: 'slide', nameKu: 'سلاید' },
  { id: 'blur', nameKu: 'بلور' },
]

export const PRESETS: PresetSpec[] = [
  { id: 'kurdish-sunset', nameKu: 'غروبی کوردی', descKu: 'ڕەنگە گەرمەکانی غروبی زاگرۆس', filterId: 'sunset-newroz', filterIntensity: 0.85, adjustments: { saturation: 1.15, contrast: 1.08 }, effects: ['vignette'] },
  { id: 'cinematic-film', nameKu: 'فیلمی سینەمایی', descKu: 'بەرچاوەکی هۆڵی فیلم، شریتی سینەما و دەنگۆک', filterId: 'cinematic', filterIntensity: 0.9, adjustments: { contrast: 1.1 }, effects: ['letterbox', 'grain', 'vignette'] },
  { id: 'social-vivid', nameKu: 'ڤیدیۆی سۆشیال میدیا', descKu: 'ڕەنگین و گەش بۆ ڕیڵز و تیکتۆک', filterId: 'vivid', filterIntensity: 0.8, adjustments: { brightness: 1.06, saturation: 1.2 }, effects: ['sparkles', 'glow'] },
  { id: 'documentary', nameKu: 'دۆکیومێنتاری', descKu: 'ڕاستەقینە و بێ زیادەڕەوی بۆ ڕاپۆرت', filterId: 'teal-orange', filterIntensity: 0.45, adjustments: {}, effects: [] },
  { id: 'love-soft', nameKu: 'نەرمی خۆشەویستی', descKu: 'نەرم و گەش بۆ کلیپە تایبەتەکان', filterId: 'soft', filterIntensity: 0.8, adjustments: { brightness: 1.08 }, effects: ['glow', 'sparkles'] },
  { id: 'mono-art', nameKu: 'هونەری ڕەش و سپی', descKu: 'ڕەش و سپی دراماتیک بە دەنگۆک', filterId: 'mono', filterIntensity: 1, adjustments: { contrast: 1.15 }, effects: ['grain', 'vignette'] },
]

export const DEMO_SCENES: { id: DemoScene; nameKu: string; thumb: string }[] = [
  { id: 'zagros-dawn', nameKu: 'بەیانی زاگرۆس', thumb: 'linear-gradient(160deg,#fbcfe8,#fdba74 55%,#312e81)' },
  { id: 'zagros-sunset', nameKu: 'غروبی زاگرۆس', thumb: 'linear-gradient(160deg,#7c2d52,#fb923c 60%,#1e1b4b)' },
  { id: 'zagros-night', nameKu: 'شەوی ئەستێرەدار', thumb: 'linear-gradient(160deg,#0c0a2e,#4338ca 60%,#0f172a)' },
  { id: 'erbil-skyline', nameKu: 'ئاسمانی هەولێر', thumb: 'linear-gradient(160deg,#38bdf8,#fda4af 60%,#312e81)' },
]

export const TEXT_STYLES: { nameKu: string; fontSize: number; color: string; background: string; fontWeight: number; animation: TextOverlay['animation'] }[] = [
  { nameKu: 'ناونیشانی گەورە', fontSize: 76, color: '#ffffff', background: '', fontWeight: 900, animation: 'pop' },
  { nameKu: 'پلاکی ڕەش', fontSize: 44, color: '#ffffff', background: 'rgba(0,0,0,0.55)', fontWeight: 700, animation: 'fade' },
  { nameKu: 'ئاڵتوونی', fontSize: 56, color: '#f5c542', background: '', fontWeight: 800, animation: 'slide' },
  { nameKu: 'پەمەیی میدیایی', fontSize: 48, color: '#ff8fb8', background: 'rgba(20,8,24,0.45)', fontWeight: 800, animation: 'pop' },
  { nameKu: 'ژێرنووسی ئاسایی', fontSize: 34, color: '#ffffff', background: 'rgba(0,0,0,0.6)', fontWeight: 600, animation: 'fade' },
]

export const MUSIC_OPTIONS = [
  'ناسازی نەورۆزی', 'هەڵپەڕکێی کوردی', 'دەنگی سرووشتی شاخەکان', 'ڕیتمی هەولێر', 'ئامبیێنتی شاری سلێمانی', 'کلاسیکی کوردی (ویۆلۆن)',
]

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Effective CSS filter for the whole stage = chosen filter preset (by intensity) × manual adjustments. */
export function buildCssFilter(p: Project): string {
  const f = filterById(p.filterId)
  const t = clamp(p.filterIntensity, 0, 1, 1)
  const a = p.adjustments
  const b = lerp(1, f.b, t) * a.brightness
  const c = lerp(1, f.c, t) * a.contrast
  const s = lerp(1, f.s, t) * a.saturation
  const h = lerp(0, f.h, t) + a.hue
  const g = lerp(0, f.g, t) + a.grayscale
  const sep = lerp(0, f.sep, t) + a.sepia
  const parts = [
    `brightness(${b.toFixed(3)})`, `contrast(${c.toFixed(3)})`, `saturate(${Math.max(0, s).toFixed(3)})`,
    `hue-rotate(${h.toFixed(1)}deg)`, `grayscale(${clamp(g, 0, 1, 0).toFixed(3)})`, `sepia(${clamp(sep, 0, 1, 0).toFixed(3)})`,
  ]
  if (a.blur > 0.05) parts.push(`blur(${a.blur.toFixed(2)}px)`)
  return parts.join(' ')
}

export function projectDuration(p: Project): number {
  const ends = [
    ...p.clips.map((c) => c.start + c.duration),
    ...p.texts.map((t) => t.start + t.duration),
    ...p.captions.map((c) => c.end),
    ...(p.characters || []).map((c) => c.start + c.duration),
  ]
  return Math.max(6, ...ends, 0)
}

export const activeClipAt = (p: Project, t: number) =>
  p.clips.find((c) => t >= c.start && t < c.start + c.duration) || null
export const activeTextsAt = (p: Project, t: number) =>
  p.texts.filter((x) => t >= x.start && t < x.start + x.duration)
export const activeCharactersAt = (p: Project, t: number) =>
  (p.characters || []).filter((c) => t >= c.start && t < c.start + c.duration)

export const activeCaptionAt = (p: Project, t: number) =>
  p.captions.find((c) => t >= c.start && t < c.end) || null

/** Deterministic pseudo-waveform (demo clips / clips without decoded audio). */
export function waveformFor(seed: string, buckets = 56): number[] {
  let h = 7
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return Array.from({ length: buckets }, (_, i) => {
    const v = 0.35 + 0.4 * Math.abs(Math.sin(i * 0.7 + (h % 13))) + 0.25 * Math.abs(Math.sin(i * 2.3 + (h % 7)))
    return Math.min(1, Math.max(0.08, v))
  })
}

export interface ClipValues { opacity: number; scale: number; x: number; y: number; rotation: number }

/**
 * Effective animatable clip values at time t: the clip's base values blended
 * through its keyframes (smoothstep easing between neighbouring keyframes,
 * per-property).
 */
export function clipValuesAt(clip: Clip, t: number): ClipValues {
  const base: ClipValues = {
    opacity: clip.opacity, scale: clip.scale, x: clip.x, y: clip.y, rotation: clip.rotation ?? 0,
  }
  const kfs = (clip.keyframes || []).filter((k) => k.time >= clip.start - 0.001 && k.time <= clip.start + clip.duration + 0.001)
  if (!kfs.length) return base
  const props: (keyof ClipValues)[] = ['opacity', 'scale', 'x', 'y', 'rotation']
  const out = { ...base }
  for (const prop of props) {
    const defined = kfs.filter((k) => typeof k[prop] === 'number').sort((a, b) => a.time - b.time)
    if (!defined.length) continue
    if (t <= defined[0].time) { out[prop] = defined[0][prop] as number; continue }
    if (t >= defined[defined.length - 1].time) { out[prop] = defined[defined.length - 1][prop] as number; continue }
    for (let i = 1; i < defined.length; i++) {
      if (t <= defined[i].time) {
        const a = defined[i - 1], b = defined[i]
        const span = Math.max(0.001, b.time - a.time)
        let k = (t - a.time) / span
        k = k * k * (3 - 2 * k) // smoothstep ease in-out
        out[prop] = (a[prop] as number) + ((b[prop] as number) - (a[prop] as number)) * k
        break
      }
    }
  }
  return out
}

/** Opacity factor from fade entrance/exit animations (1 = fully visible). */
export function clipFadeFactor(clip: Clip, t: number): number {
  let f = 1
  const d = Math.max(0.1, clip.transitionDuration)
  if (clip.transition === 'fade') {
    const local = t - clip.start
    if (local < d) f = Math.min(f, Math.max(0, local / d))
  }
  if (clip.animationOut === 'fade') {
    const remain = clip.start + clip.duration - t
    if (remain < d) f = Math.min(f, Math.max(0, remain / d))
  }
  return f
}

export const normalizeCrop = (raw: any): ClipCrop => ({
  top: clamp(numOf(raw?.top), 0, 80, 0),
  right: clamp(numOf(raw?.right), 0, 80, 0),
  bottom: clamp(numOf(raw?.bottom), 0, 80, 0),
  left: clamp(numOf(raw?.left), 0, 80, 0),
})
const numOf = (v: any) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export function normalizeKeyframe(raw: any): ClipKeyframe | null {
  if (!raw || typeof raw !== 'object') return null
  const kf: ClipKeyframe = {
    id: typeof raw.id === 'string' ? raw.id : uid('kf'),
    time: clamp(numOf(raw.time), 0, 7200, 0),
  }
  const set = (key: keyof ClipValues, value: any) => {
    if (typeof value === 'number' && Number.isFinite(value)) kf[key] = value
  }
  set('opacity', raw.opacity); set('scale', raw.scale); set('x', raw.x); set('y', raw.y); set('rotation', raw.rotation)
  return kf
}

export function normalizeMarker(raw: any): Marker | null {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: typeof raw.id === 'string' ? raw.id : uid('marker'),
    time: clamp(numOf(raw.time), 0, 7200, 0),
    label: typeof raw.label === 'string' ? raw.label : 'مارکەر',
    color: typeof raw.color === 'string' && raw.color ? raw.color : '#f5c542',
  }
}

export function makeClip(partial: Partial<Clip>): Clip {
  const duration = clamp(partial.duration ?? 5, 0.2, 600, 5)
  const trimStart = clamp(partial.trimStart ?? 0, 0, 3600, 0)
  return {
    id: partial.id || uid('clip'),
    name: partial.name || 'کلێپی نوێ',
    kind: partial.kind || 'demo',
    scene: partial.scene || 'zagros-dawn',
    sourceUrl: partial.sourceUrl,
    start: clamp(partial.start ?? 0, 0, 3600, 0),
    duration,
    trimStart,
    trimEnd: clamp(partial.trimEnd ?? trimStart + duration, trimStart + 0.2, 7200, trimStart + duration),
    speed: clamp(partial.speed ?? 1, 0.25, 3, 1),
    volume: clamp(partial.volume ?? 1, 0, 1, 1),
    opacity: clamp(partial.opacity ?? 1, 0, 1, 1),
    scale: clamp(partial.scale ?? 1, 0.3, 3, 1),
    x: clamp(partial.x ?? 0, -60, 60, 0),
    y: clamp(partial.y ?? 0, -60, 60, 0),
    transition: partial.transition || 'none',
    transitionDuration: clamp(partial.transitionDuration ?? 0.6, 0.1, 3, 0.6),
    animationOut: partial.animationOut || 'none',
    rotation: clamp(partial.rotation ?? 0, -180, 180, 0),
    flipX: !!partial.flipX,
    fit: partial.fit === 'contain' ? 'contain' : 'cover',
    crop: normalizeCrop(partial.crop),
    backgroundBlur: !!partial.backgroundBlur,
    mask: MASKS.some((m) => m.id === partial.mask) ? (partial.mask as MaskId) : 'none',
    keyframes: Array.isArray(partial.keyframes)
      ? partial.keyframes.map(normalizeKeyframe).filter(Boolean) as ClipKeyframe[]
      : [],
    waveform: Array.isArray(partial.waveform) && partial.waveform.length
      ? partial.waveform.filter((v) => typeof v === 'number').slice(0, 96)
      : undefined,
  }
}

export function makeText(partial: Partial<TextOverlay>): TextOverlay {
  return {
    id: partial.id || uid('text'),
    content: partial.content ?? 'دەق',
    start: clamp(partial.start ?? 0, 0, 3600, 0),
    duration: clamp(partial.duration ?? 3, 0.3, 120, 3),
    x: clamp(partial.x ?? 50, 0, 100, 50),
    y: clamp(partial.y ?? 50, 0, 100, 50),
    fontSize: clamp(partial.fontSize ?? 48, 12, 220, 48),
    color: partial.color || '#ffffff',
    background: partial.background ?? '',
    fontWeight: clamp(partial.fontWeight ?? 700, 400, 900, 700),
    animation: partial.animation || 'fade',
    align: partial.align || 'center',
    opacity: clamp(partial.opacity ?? 1, 0, 1, 1),
    borderWidth: clamp(partial.borderWidth ?? 0, 0, 20, 0),
    borderColor: partial.borderColor || '#ffffff',
    shadow: clamp(partial.shadow ?? 0, 0, 1, 0),
  }
}

export function makeCaption(partial: Partial<Caption>): Caption {
  const start = clamp(partial.start ?? 0, 0, 3600, 0)
  const end = clamp(partial.end ?? start + 3, start + 0.3, 7200, start + 3)
  return { id: partial.id || uid('cap'), text: partial.text ?? '', start, end }
}


/** 3D low-poly people bundled in public/models/people.glb (extracted from
 * "Lowpoly People + Waldo" by Loic Norgeot, CC-BY-4.0 — see CREDITS there).
 * Each person carries baked per-face part categories (skin/hair/shirt/
 * pants/shoes) so body colours can be changed freely in the studio. */
export interface PersonSpec {
  id: string
  nameKu: string
  skin: string; hair: string; shirt: string; pants: string; shoes: string; eyes: string
  waldoPattern: boolean
}

export const PEOPLE: PersonSpec[] = [
  { id: 'waldo', nameKu: 'والدۆ', skin: '#f6d2b3', hair: '#8a4b2a', shirt: '#e02424', pants: '#009ddb', shoes: '#96613f', eyes: '#20242a', waldoPattern: true },
  { id: 'man71', nameKu: 'پیاو ١', skin: '#e8b08a', hair: '#232323', shirt: '#374151', pants: '#1f2937', shoes: '#111111', eyes: '#3b2314', waldoPattern: false },
  { id: 'woman215', nameKu: 'خانم بە چاویلکە', skin: '#f1c6a5', hair: '#5b3a1e', shirt: '#0f766e', pants: '#111827', shoes: '#7c2d12', eyes: '#1d4ed8', waldoPattern: false },
  { id: 'man226', nameKu: 'پیاوی درێژ', skin: '#caa173', hair: '#111111', shirt: '#7f1d1d', pants: '#292524', shoes: '#000000', eyes: '#365314', waldoPattern: false },
  { id: 'man278', nameKu: 'پیاوی کیفدار', skin: '#dcb083', hair: '#4a2f1d', shirt: '#1e3a5f', pants: '#374151', shoes: '#92400e', eyes: '#92400e', waldoPattern: false },
  { id: 'woman210', nameKu: 'خانم ٢', skin: '#f6d7c4', hair: '#111827', shirt: '#be185d', pants: '#312e81', shoes: '#111111', eyes: '#047857', waldoPattern: false },
  { id: 'man161', nameKu: 'پیاوی گەورە', skin: '#b97f56', hair: '#0a0a0a', shirt: '#14532d', pants: '#451a03', shoes: '#1c1917', eyes: '#7c2d12', waldoPattern: false },
  { id: 'man66', nameKu: 'پیاو ٣', skin: '#e5b78f', hair: '#6b4423', shirt: '#b45309', pants: '#1e3a5f', shoes: '#44403c', eyes: '#1e40af', waldoPattern: false },
]

export const personById = (id: string): PersonSpec => PEOPLE.find((x) => x.id === id) || PEOPLE[0]

const HEX = /^#[0-9a-f]{6}$/i
const hexOr = (v: unknown, fb: string) => (typeof v === 'string' && HEX.test(v) ? v : fb)

export function makeCharacter(partial: Partial<CharacterOverlay> = {}): CharacterOverlay {
  const d = personById(String(partial.personId || 'waldo'))
  return {
    id: partial.id || uid('char'),
    personId: d.id,
    start: clamp(partial.start ?? 0, 0, 3600, 0),
    duration: clamp(partial.duration ?? 4, 0.3, 600, 4),
    x: clamp(partial.x ?? 50, -20, 120, 50),
    y: clamp(partial.y ?? 55, -20, 120, 55),
    scale: clamp(partial.scale ?? 0.55, 0.1, 2, 0.55),
    mode: partial.mode === 'walk' || partial.mode === 'still' ? partial.mode : 'drop',
    vx: clamp(partial.vx ?? 0, -120, 120, 0),
    vy: clamp(partial.vy ?? 0, -300, 200, 0),
    gravity: clamp(partial.gravity ?? 220, 0, 600, 220),
    bounce: clamp(partial.bounce ?? 0.55, 0, 0.95, 0.55),
    spin: clamp(partial.spin ?? 0, -720, 720, 0),
    groundY: clamp(partial.groundY ?? 96, 10, 110, 96),
    flipX: partial.flipX === true,
    opacity: clamp(partial.opacity ?? 1, 0, 1, 1),
    skin: hexOr(partial.skin, d.skin),
    hair: hexOr(partial.hair, d.hair),
    shirt: hexOr(partial.shirt, d.shirt),
    pants: hexOr(partial.pants, d.pants),
    shoes: hexOr(partial.shoes, d.shoes),
    eyes: hexOr(partial.eyes, d.eyes),
    waldoPattern: typeof partial.waldoPattern === 'boolean' ? partial.waldoPattern : d.waldoPattern,
  }
}

/** Colour presets offered in the character panel. */
export const SKIN_TONES = ['#ffe0bd', '#f1c27d', '#e8b08a', '#caa173', '#b97f56', '#7c4a2d']
export const HAIR_COLORS = ['#111111', '#3a2415', '#6b4423', '#a16207', '#d6c08a', '#b91c1c', '#9ca3af', '#f8fafc', '#2563eb', '#db2777']
export const EYE_COLORS = ['#3b2314', '#20242a', '#1d4ed8', '#047857', '#92600e', '#6d28d9']

/** A fresh empty project — the app always starts here; no bundled demo. */
export function blankProject(): Project {
  return {
    id: uid('project'),
    name: 'پڕۆژەی نوێ',
    width: 1280, height: 720, fps: 30,
    revision: 1,
    updatedAt: new Date().toISOString(),
    clips: [], texts: [], captions: [], characters: [], markers: [],
    filterId: 'none', filterIntensity: 1,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    effects: {
      vignette: { enabled: false, intensity: 0.5 },
      grain: { enabled: false, intensity: 0.5 },
      glow: { enabled: false, intensity: 0.5 },
      letterbox: { enabled: false, intensity: 1 },
      shake: { enabled: false, intensity: 0.4 },
      sparkles: { enabled: false, intensity: 0.5 },
    },
    audio: { music: null, volume: 0.8, muted: false },
    captionStyle: 'pill',
    tracks: { video: true, texts: true, captions: true, characters: true },
  }
}

/** Tolerant normalizer — used for JSON import and for projects pushed by an MCP agent. */
export function normalizeProject(raw: unknown): Project {
  const base = blankProject()
  if (!raw || typeof raw !== 'object') return base
  const r = raw as Record<string, any>
  const num = (v: any, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fb)
  const adjIn = (r.adjustments && typeof r.adjustments === 'object' ? r.adjustments : {}) as Partial<Adjustments>
  const effectsIn = (r.effects && typeof r.effects === 'object' ? r.effects : {}) as Record<string, Partial<EffectState>>
  const effects: Record<string, EffectState> = {}
  for (const e of EFFECTS) {
    const got = effectsIn[e.id]
    effects[e.id] = {
      enabled: typeof got?.enabled === 'boolean' ? got.enabled : !!base.effects[e.id]?.enabled,
      intensity: clamp(num(got?.intensity, base.effects[e.id]?.intensity ?? 0.5), 0, 1, 0.5),
    }
  }
  return {
    id: typeof r.id === 'string' ? r.id : base.id,
    name: typeof r.name === 'string' && r.name.trim() ? r.name : base.name,
    width: clamp(num(r.width, 1280), 160, 3840, 1280),
    height: clamp(num(r.height, 720), 160, 3840, 720),
    fps: clamp(num(r.fps, 30), 12, 120, 30),
    revision: num(r.revision, 1),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    clips: Array.isArray(r.clips) ? r.clips.map((c: any) => makeClip(c || {})) : base.clips,
    texts: Array.isArray(r.texts) ? r.texts.map((t: any) => makeText(t || {})) : base.texts,
    captions: Array.isArray(r.captions) ? r.captions.map((c: any) => makeCaption(c || {})) : base.captions,
    characters: Array.isArray(r.characters) ? r.characters.map((c: any) => makeCharacter(c || {})) : [],
    filterId: filterById(String(r.filterId || '')).id,
    filterIntensity: clamp(num(r.filterIntensity, 1), 0, 1, 1),
    adjustments: {
      brightness: clamp(num(adjIn.brightness, 1), 0.2, 2.5, 1),
      contrast: clamp(num(adjIn.contrast, 1), 0.2, 2.5, 1),
      saturation: clamp(num(adjIn.saturation, 1), 0, 3, 1),
      hue: clamp(num(adjIn.hue, 0), -180, 180, 0),
      grayscale: clamp(num(adjIn.grayscale, 0), 0, 1, 0),
      sepia: clamp(num(adjIn.sepia, 0), 0, 1, 0),
      blur: clamp(num(adjIn.blur, 0), 0, 12, 0),
    },
    effects,
    audio: {
      music: typeof r.audio?.music === 'string' ? r.audio.music : null,
      volume: clamp(num(r.audio?.volume, 0.8), 0, 1, 0.8),
      muted: !!r.audio?.muted,
    },
    captionStyle: (['pill', 'karaoke', 'bold', 'minimal'].includes(r.captionStyle) ? r.captionStyle : 'pill') as CaptionStyle,
    tracks: {
      video: r.tracks?.video !== false,
      texts: r.tracks?.texts !== false,
      captions: r.tracks?.captions !== false,
      characters: r.tracks?.characters !== false,
    },
    markers: Array.isArray(r.markers)
      ? r.markers.map(normalizeMarker).filter(Boolean) as Marker[]
      : [],
  }
}

export const cloneProject = (p: Project): Project => JSON.parse(JSON.stringify(p)) as Project
