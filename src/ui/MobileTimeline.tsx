import { useEffect, useMemo, useRef } from 'react'
import type { Caption, Clip, TextOverlay } from '../types'
import {
  clipValuesAt, projectDuration, uid, waveformFor, type ClipValues,
} from '../model/catalog'
import { useStudioStore } from '../store/useStudioStore'
import { IconFit, IconFlag, IconMagnet, IconScissors } from './Icons'

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const SCENE_GRAD: Record<string, string> = {
  'zagros-dawn': 'linear-gradient(135deg,#ec4899,#f59e0b)',
  'zagros-sunset': 'linear-gradient(135deg,#9d174d,#fb923c)',
  'zagros-night': 'linear-gradient(135deg,#1e1b4b,#6366f1)',
  'erbil-skyline': 'linear-gradient(135deg,#0ea5e9,#f472b6)',
}

type DragKind = 'clip' | 'text' | 'caption'
interface DragState {
  kind: DragKind; id: string; startClientX: number
  origStart: number; origEnd: number; maxStart: number; moved: boolean
}

/**
 * Phone-first timeline (built from scratch, CapCut-style):
 * full-width tracks, pinch zoom, one-finger pan, drag clips, tap to select.
 */
export function MobileTimeline() {
  const project = useStudioStore((s) => s.project)
  const time = useStudioStore((s) => s.time)
  const playing = useStudioStore((s) => s.playing)
  const pps = useStudioStore((s) => s.zoomPps)
  const snapEnabled = useStudioStore((s) => s.snapEnabled)
  const selectedClipId = useStudioStore((s) => s.selectedClipId)
  const selectedTextId = useStudioStore((s) => s.selectedTextId)
  const selectedCaptionId = useStudioStore((s) => s.selectedCaptionId)
  const selectedKeyframeId = useStudioStore((s) => s.selectedKeyframeId)
  const selectClip = useStudioStore((s) => s.selectClip)
  const selectText = useStudioStore((s) => s.selectText)
  const selectCaption = useStudioStore((s) => s.selectCaption)
  const selectKeyframe = useStudioStore((s) => s.selectKeyframe)
  const setTime = useStudioStore((s) => s.setTime)
  const setZoomPps = useStudioStore((s) => s.setZoomPps)
  const setSnapEnabled = useStudioStore((s) => s.setSnapEnabled)
  const updateProject = useStudioStore((s) => s.updateProject)
  const updateProjectRaw = useStudioStore((s) => s.updateProjectRaw)
  const beginTransaction = useStudioStore((s) => s.beginTransaction)
  const endTransaction = useStudioStore((s) => s.endTransaction)
  const notify = useStudioStore((s) => s.notify)

  const trackAreaRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const scrubRef = useRef(false)
  const duration = projectDuration(project)
  const innerW = Math.max(260, duration * pps + 24)

  const ticks = useMemo(() => {
    const arr: number[] = []
    for (let s = 0; s <= duration; s++) arr.push(s)
    return arr
  }, [duration])

  const anchorClip: Clip | null =
    project.clips.find((c) => c.id === selectedClipId) ||
    project.clips.find((c) => time >= c.start && time < c.start + c.duration) ||
    null

  const seekFromEvent = (e: React.PointerEvent) => {
    const el = trackAreaRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left + el.scrollLeft
    setTime(Math.max(0, Math.min(duration, x / pps)))
  }

  // Touch gestures: one-finger pan, two-finger pinch zoom (anchored at viewport
  // centre), tap empty space to deselect.
  const pointersRef = useRef(new Map<number, { x: number; y: number }>())
  const panRef = useRef<{ startX: number; startScroll: number; moved: boolean } | null>(null)
  const pinchRef = useRef<{ d0: number; pps0: number } | null>(null)

  const trackDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackAreaRef.current
    if (!el) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (e.pointerType === 'touch') {
      try { el.setPointerCapture(e.pointerId) } catch { /* noop */ }
      if (pointersRef.current.size === 2) {
        const pts = [...pointersRef.current.values()]
        pinchRef.current = { d0: Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), pps0: pps }
        panRef.current = null
      } else if (pointersRef.current.size === 1) {
        panRef.current = { startX: e.clientX, startScroll: el.scrollLeft, moved: false }
      }
      return
    }
    seekFromEvent(e)
    useStudioStore.setState({ selectedClipId: null, selectedTextId: null, selectedCaptionId: null, selectedKeyframeId: null })
  }
  const trackMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackAreaRef.current
    if (!el || !pointersRef.current.has(e.pointerId)) return
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinchRef.current && pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()]
      const d = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y))
      const newPps = Math.min(120, Math.max(8, (pinchRef.current.pps0 * d) / pinchRef.current.d0))
      const tCenter = (el.scrollLeft + el.clientWidth / 2) / pps
      setZoomPps(newPps)
      requestAnimationFrame(() => { el.scrollLeft = Math.max(0, tCenter * newPps - el.clientWidth / 2) })
      return
    }
    const pan = panRef.current
    if (pan && pointersRef.current.size === 1) {
      const dx = e.clientX - pan.startX
      if (Math.abs(dx) > 4) pan.moved = true
      if (pan.moved) el.scrollLeft = pan.startScroll - dx
    }
  }
  const trackUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const had = pointersRef.current.delete(e.pointerId)
    const pan = panRef.current
    if (had && pan && !pan.moved && pointersRef.current.size === 0 && e.type === 'pointerup') {
      useStudioStore.setState({ selectedClipId: null, selectedTextId: null, selectedCaptionId: null, selectedKeyframeId: null })
    }
    if (pointersRef.current.size === 0) { panRef.current = null; pinchRef.current = null }
  }

  const snapTime = (raw: number, kind: DragKind, selfId: string): number => {
    if (!snapEnabled) return raw
    const st = useStudioStore.getState()
    const candidates: number[] = [0, Math.round(raw), st.time, ...st.project.markers.map((m) => m.time)]
    const lane = kind === 'clip' ? st.project.clips : kind === 'text' ? st.project.texts : st.project.captions
    for (const item of lane as (Clip | TextOverlay | Caption)[]) {
      if (item.id === selfId) continue
      candidates.push(item.start)
      candidates.push('end' in item ? item.end : item.start + (item as Clip | TextOverlay).duration)
    }
    const threshold = 10 / pps
    let best = raw
    let bestDist = threshold
    for (const c of candidates) {
      const d = Math.abs(c - raw)
      if (d < bestDist) { bestDist = d; best = c }
    }
    return best
  }

  const itemDown =
    (kind: DragKind, id: string, start: number, end: number, onSelect: () => void) =>
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation()
      onSelect()
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      dragRef.current = {
        kind, id, startClientX: e.clientX, origStart: start, origEnd: end,
        maxStart: Math.max(start, projectDuration(useStudioStore.getState().project) - 0.2), moved: false,
      }
    }

  const itemMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startClientX
    if (!d.moved && Math.abs(dx) < 3) return
    if (!d.moved) { d.moved = true; beginTransaction() }
    const raw = d.origStart + dx / pps
    const snapped = Math.max(0, Math.min(d.maxStart, snapTime(raw, d.kind, d.id)))
    const delta = snapped - d.origStart
    updateProjectRaw((p) => {
      if (d.kind === 'clip') {
        const c = p.clips.find((x) => x.id === d.id); if (c) c.start = snapped
      } else if (d.kind === 'text') {
        const t = p.texts.find((x) => x.id === d.id); if (t) t.start = snapped
      } else {
        const c = p.captions.find((x) => x.id === d.id)
        if (c) { c.start = snapped; c.end = Math.max(snapped + 0.3, d.origEnd + delta) }
      }
    })
  }

  const itemUp = () => {
    if (dragRef.current?.moved) endTransaction()
    dragRef.current = null
  }

  const splitAtPlayhead = (clip: Clip) => {
    const t = useStudioStore.getState().time
    if (t <= clip.start + 0.15 || t >= clip.start + clip.duration - 0.15) {
      notify('کاتی پەخش لەناو ئەم کلێپەدا نییە — پێشتر ڕەوان بکە')
      return
    }
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      if (!c) return
      const at = t - c.start
      const second: Clip = {
        ...c, id: uid('clip'), name: `${c.name} (بەش ٢)`, start: t,
        duration: c.duration - at, trimStart: c.trimStart + at * c.speed,
        transition: 'fade', keyframes: [],
      }
      c.duration = at
      c.trimEnd = c.trimStart + at * c.speed
      c.keyframes = c.keyframes.filter((k) => k.time < t)
      p.clips.splice(p.clips.findIndex((x) => x.id === c.id) + 1, 0, second)
    }, 'کلێپەکە دابەشکرا')
  }

  const addKeyframeAt = (clientX: number) => {
    const el = trackAreaRef.current
    const c = anchorClip
    if (!el || !c) return
    const r = el.getBoundingClientRect()
    const t = Math.max(0, Math.min(duration, (clientX - r.left + el.scrollLeft) / pps))
    if (t < c.start || t > c.start + c.duration) {
      notify('لە دەرەوەی مەودای کلێپی هەڵبژێردراوە — کلیک لەناو کلێپەکەدا بکە')
      return
    }
    const vals: ClipValues = clipValuesAt(c, t)
    const existing = c.keyframes.find((k) => Math.abs(k.time - t) < 0.05)
    const kfId = existing?.id || uid('kf')
    updateProject((p) => {
      const cc = p.clips.find((x) => x.id === c.id)
      if (!cc) return
      const entry = { id: kfId, time: Math.round(t * 100) / 100, ...vals }
      const i = cc.keyframes.findIndex((k) => Math.abs(k.time - t) < 0.05)
      if (i >= 0) cc.keyframes[i] = entry
      else cc.keyframes.push(entry)
      cc.keyframes.sort((a, b) => a.time - b.time)
    }, existing ? 'کیفریمەکە نوێکرایەوە' : 'کیفریم زیادکرا ◆')
    selectKeyframe(kfId)
    setTime(t)
  }

  const fitZoom = () => {
    const el = trackAreaRef.current
    if (!el) return
    setZoomPps((el.clientWidth - 24) / Math.max(1, duration))
    useStudioStore.getState().notify('زۆوم گونجێندرا بۆ قەبارەی شاشە')
  }

  // Fit the whole timeline into the viewport width on mount.
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      const el = trackAreaRef.current
      if (el && el.clientWidth > 0 && duration > 0) setZoomPps((el.clientWidth - 16) / duration)
    })
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // While playing, keep the playhead in view.
  useEffect(() => {
    if (!playing) return
    const el = trackAreaRef.current
    if (!el) return
    const x = time * pps
    const viewL = el.scrollLeft
    const viewW = el.clientWidth
    if (x < viewL + 24 || x > viewL + viewW - 90) {
      el.scrollTo({ left: Math.max(0, x - viewW * 0.25), behavior: 'smooth' })
    }
  }, [time, playing, pps])

  return (
    <div className="shrink-0 select-none border-t border-white/10 bg-plum/70 px-2 pb-2 pt-1.5 backdrop-blur">
      <div className="mb-0.5 flex items-center gap-1.5 px-0.5">
        <span className="text-[11px] font-extrabold text-white/80">هێڵی کاتی</span>
        <span className="font-mono text-[10px] tabular-nums text-white/45" dir="ltr">{fmt(time)} / {fmt(duration)}</span>
        <div className="flex-1" />
        <button onClick={() => setSnapEnabled(!snapEnabled)} className={`grid h-9 w-9 place-items-center rounded-full transition active:scale-90 ${snapEnabled ? 'bg-neon/20 text-neon' : 'text-white/60'}`} title="چەسپاندن">
          <IconMagnet className="h-[18px] w-[18px]" />
        </button>
        <button onClick={fitZoom} className="grid h-9 w-9 place-items-center rounded-full text-white/70 transition active:bg-white/10 active:scale-90" title="گونجاندنی زۆوم بە شاشە">
          <IconFit className="h-[18px] w-[18px]" />
        </button>
        <button
          onClick={() => updateProject((p) => {
            p.markers.push({ id: uid('marker'), time: Math.round(time * 10) / 10, label: `مارکەر ${p.markers.length + 1}`, color: '#f5c542' })
            p.markers.sort((a, b) => a.time - b.time)
          }, 'مارکەر زیادکرا')}
          className="grid h-9 w-9 place-items-center rounded-full text-white/70 transition active:bg-white/10 active:scale-90" title="زیادکردنی مارکەر"
        >
          <IconFlag className="h-[18px] w-[18px] text-amber-300" />
        </button>
      </div>

      <div
        ref={trackAreaRef}
        className="relative min-w-0 cursor-pointer touch-none overflow-x-auto overflow-y-hidden rounded-2xl bg-black/35 ring-1 ring-white/5"
        dir="ltr"
        onPointerDown={trackDown}
        onPointerMove={trackMove}
        onPointerUp={trackUp}
        onPointerCancel={trackUp}
      >
        <div className="relative" style={{ width: innerW, height: 136 }}>
          {/* ruler (drag to scrub) + markers */}
          <div
            className="absolute inset-x-0 top-0 h-[20px] cursor-ew-resize touch-none border-b border-white/10"
            onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); scrubRef.current = true; seekFromEvent(e) }}
            onPointerMove={(e) => { if (scrubRef.current) seekFromEvent(e) }}
            onPointerUp={() => { scrubRef.current = false }}
            onPointerCancel={() => { scrubRef.current = false }}
          >
            {ticks.map((s) => (pps >= 16 || s % 5 === 0) && (
              <span key={s} className="absolute top-1 font-mono text-[9px] tabular-nums text-white/40" style={{ left: s * pps + 2 }}>
                {s}s
              </span>
            ))}
            {project.markers.map((m) => (
              <button
                key={m.id}
                title={`${m.label} — ${m.time.toFixed(1)}s`}
                onPointerDown={(e) => { e.stopPropagation(); setTime(m.time) }}
                className="absolute top-[5px] h-2.5 w-2.5 rotate-45 rounded-[2px] ring-1 ring-black/50 transition hover:scale-125"
                style={{ left: m.time * pps - 5, background: m.color }}
              />
            ))}
          </div>

          {/* clips lane (filmstrip) */}
          <div className={`absolute inset-x-0 top-[20px] h-[44px] ${project.tracks.video ? '' : 'opacity-35'}`}>
            {project.clips.map((c) => {
              const sel = c.id === selectedClipId
              const bg = c.kind === 'demo' ? SCENE_GRAD[c.scene] : 'linear-gradient(135deg,#7c3aed,#db2777)'
              const wave = c.waveform && c.waveform.length ? c.waveform : waveformFor(c.name + c.id)
              return (
                <div
                  key={c.id}
                  onPointerDown={itemDown('clip', c.id, c.start, c.start + c.duration, () => selectClip(c.id))}
                  onPointerMove={itemMove}
                  onPointerUp={itemUp}
                  onPointerCancel={itemUp}
                  className={`absolute top-[2px] flex h-[40px] cursor-grab touch-none flex-col justify-between overflow-hidden rounded-xl px-1.5 pb-1 pt-1 text-white shadow active:cursor-grabbing ${sel ? 'ring-2 ring-white' : 'ring-1 ring-black/30'}`}
                  style={{ left: c.start * pps, width: Math.max(30, c.duration * pps), background: bg }}
                  title={`${c.name} — ${c.duration.toFixed(1)}s · بۆ جووڵان ڕابکێشە`}
                >
                  {c.kind === 'image' && c.sourceUrl ? (
                    <img src={c.sourceUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90" />
                  ) : c.kind === 'video' && c.sourceUrl ? (
                    <video
                      src={c.sourceUrl} muted playsInline preload="metadata" aria-hidden
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-90"
                      onLoadedData={(e) => { try { e.currentTarget.currentTime = Math.max(0, c.trimStart + 0.1) } catch { /* noop */ } }}
                    />
                  ) : null}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-black/35" />
                  <span className="relative flex items-center gap-1 text-[10px] font-bold leading-none">
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {c.keyframes.length > 0 && <span className="shrink-0 text-amber-200" title="کیفریمی هەیە">◆</span>}
                    {c.transition !== 'none' && <span className="shrink-0 text-amber-200" title="گۆڕەپێ (transition)">✦</span>}
                    {sel && (
                      <button
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => { e.stopPropagation(); splitAtPlayhead(c) }}
                        className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-black/50 text-white active:scale-90"
                        title="دابەشکردن لە کاتی پەخش"
                      >
                        <IconScissors className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                  <span className="relative flex h-2.5 items-center gap-[1px] overflow-hidden" dir="ltr">
                    {wave.map((v, i) => (
                      <span key={i} className="min-w-[1px] flex-1 rounded-sm bg-white/55" style={{ height: `${Math.max(12, v * 100)}%` }} />
                    ))}
                  </span>
                </div>
              )
            })}
            {project.clips.length === 0 && (
              <p className="px-2 pt-3 text-[11px] text-white/45">هیچ کلێپێک نییە — لە «میدیا» دیمۆ زیاد بکە</p>
            )}
          </div>

          {/* keyframes lane */}
          <div
            className="absolute inset-x-0 top-[64px] h-[18px] cursor-copy"
            title="کلیک لەم هێڵەدا = زیادکردنی کیفریم لە کاتی پەخش بۆ کلێپی هەڵبژێردراو"
            onPointerDown={(e) => { e.stopPropagation(); addKeyframeAt(e.clientX) }}
          >
            {anchorClip?.keyframes.map((k) => (
              <button
                key={k.id}
                onPointerDown={(e) => { e.stopPropagation(); selectKeyframe(k.id); selectClip(anchorClip.id); setTime(k.time) }}
                className={`absolute top-[4px] h-2.5 w-2.5 rotate-45 rounded-[2px] transition hover:scale-125 ${k.id === selectedKeyframeId ? 'bg-amber-200 ring-2 ring-white' : 'bg-amber-400 ring-1 ring-black/40'}`}
                style={{ left: k.time * pps - 5 }}
                title={`کیفریم ${k.time.toFixed(2)}s`}
              />
            ))}
            {(!anchorClip || !anchorClip.keyframes.length) && (
              <span className="absolute left-2 top-[3px] text-[9px] text-white/30">◆ کلیک = کیفریم لە کاتی پەخش</span>
            )}
          </div>

          {/* texts lane */}
          <div className={`absolute inset-x-0 top-[82px] h-[30px] ${project.tracks.texts ? '' : 'opacity-35'}`}>
            {project.texts.map((t: TextOverlay) => (
              <div
                key={t.id}
                onPointerDown={itemDown('text', t.id, t.start, t.start + t.duration, () => selectText(t.id))}
                onPointerMove={itemMove}
                onPointerUp={itemUp}
                onPointerCancel={itemUp}
                className={`absolute top-[3px] flex h-[24px] cursor-grab touch-none items-center overflow-hidden rounded-lg bg-violet-500/85 px-1.5 text-[10px] font-bold text-white active:cursor-grabbing ${t.id === selectedTextId ? 'ring-2 ring-white' : ''}`}
                style={{ left: t.start * pps, width: Math.max(20, t.duration * pps) }}
                title={`${t.content} — بۆ جووڵان ڕابکێشە`}
              >
                <span className="truncate">{t.content}</span>
              </div>
            ))}
          </div>

          {/* captions lane */}
          <div className={`absolute inset-x-0 top-[112px] h-[24px] ${project.tracks.captions ? '' : 'opacity-35'}`}>
            {project.captions.map((c: Caption) => (
              <div
                key={c.id}
                onPointerDown={itemDown('caption', c.id, c.start, c.end, () => selectCaption(c.id))}
                onPointerMove={itemMove}
                onPointerUp={itemUp}
                onPointerCancel={itemUp}
                className={`absolute top-[3px] flex h-[18px] cursor-grab touch-none items-center overflow-hidden rounded-md bg-teal-500/80 px-1.5 text-[9px] font-bold text-white active:cursor-grabbing ${c.id === selectedCaptionId ? 'ring-2 ring-white' : ''}`}
                style={{ left: c.start * pps, width: Math.max(18, (c.end - c.start) * pps) }}
                title={`${c.text} — بۆ جووڵان ڕابکێشە`}
              >
                <span className="truncate">{c.text}</span>
              </div>
            ))}
          </div>

          {/* playhead */}
          <div className="pointer-events-none absolute inset-y-0 z-10" style={{ left: time * pps }}>
            <div className="h-full w-0.5 bg-neon shadow-[0_0_10px_rgba(255,77,141,.9)]" />
            <div className="absolute -left-[5px] top-0 h-3 w-3 rotate-45 rounded-[2px] bg-neon" />
          </div>
        </div>
      </div>
    </div>
  )
}
