import type { CSSProperties } from 'react'
import type { Clip } from '../types'

export const fmt = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  const m = Math.floor(t / 60)
  const sec = t % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

/** Extra stage styling while a clip transition is entering or exiting. */
export function animStyle(clip: Clip | null, t: number): CSSProperties {
  if (!clip) return {}
  // At the very first/last frame (paused or scrubbed there) show the full
  // frame instead of a fully faded one, so the stage never looks black.
  if (t <= clip.start + 0.001 || t >= clip.start + clip.duration - 0.001) return {}
  const dur = Math.max(0.1, clip.transitionDuration)
  const enter = clip.transition !== 'none' ? (t - clip.start) / dur : 2
  const exit = clip.animationOut !== 'none' ? (clip.start + clip.duration - t) / dur : 2
  const phase = (anim: number, kind: string): CSSProperties => {
    if (anim < 0 || anim >= 1) return {}
    const k = anim
    switch (kind) {
      case 'fade': return { opacity: k }
      case 'zoom': return { transform: `scale(${0.82 + 0.18 * k})` }
      case 'slide': return { transform: `translateX(${(-18 + 18 * k).toFixed(2)}%)` }
      case 'blur': return { filter: `blur(${((1 - k) * 10).toFixed(1)}px)` }
      default: return {}
    }
  }
  const e = phase(enter, clip.transition)
  if (Object.keys(e).length) return e
  return phase(exit, clip.animationOut)
}
