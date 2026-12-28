import { useEffect, useMemo, useRef, useState } from 'react'
import type { Clip, Project } from '../types'
import {
  activeCaptionAt, activeClipAt, activeTextsAt, buildCssFilter, clipFadeFactor, clipValuesAt,
  maskClipPath, projectDuration, type ClipValues,
} from '../model/catalog'
import { drawDemoScene } from '../scene/demoScene'
import { useStudioStore } from '../store/useStudioStore'
import { IconFit, IconFlip, IconFullscreen, IconLoop, IconNextFrame, IconPause, IconPlay, IconPrevFrame, IconRotate, IconStop } from './Icons'

const fmt = (s: number) => {
  const t = Math.max(0, Math.floor(s))
  const m = Math.floor(t / 60)
  const sec = t % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  left: (Math.sin(i * 37.7) * 0.5 + 0.5) * 92 + 4,
  top: (Math.cos(i * 53.1) * 0.5 + 0.5) * 84 + 6,
  size: 3 + (i % 3) * 2,
  delay: (i % 5) * 0.35,
}))

/** Extra stage styling while a clip transition is entering or exiting. */
function animStyle(clip: Clip | null, t: number): React.CSSProperties {
  if (!clip) return {}
  // At the very first/last frame (paused or scrubbed there) show the full
  // frame instead of a fully faded one, so the stage never looks black.
  if (t <= clip.start + 0.001 || t >= clip.start + clip.duration - 0.001) return {}
  const dur = Math.max(0.1, clip.transitionDuration)
  const enter = clip.transition !== 'none' ? (t - clip.start) / dur : 2
  const exit = clip.animationOut !== 'none' ? (clip.start + clip.duration - t) / dur : 2
  const phase = (anim: number, kind: string): React.CSSProperties => {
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

const fmtTC = (s: number, fps: number) => {
  const total = Math.max(0, s)
  const f = Math.floor((total % 1) * fps)
  const hh = Math.floor(total / 3600); const mm = Math.floor((total % 3600) / 60); const ss = Math.floor(total % 60)
  const p2 = (n: number) => String(n).padStart(2, '0')
  return `${p2(hh)}:${p2(mm)}:${p2(ss)}:${p2(f)}`
}

export function Preview() {
  const project = useStudioStore((s) => s.project)
  const time = useStudioStore((s) => s.time)
  const playing = useStudioStore((s) => s.playing)
  const loop = useStudioStore((s) => s.loop)
  const exportProgress = useStudioStore((s) => s.exportProgress)
  const exportTrigger = useStudioStore((s) => s.exportTrigger)
  const setTime = useStudioStore((s) => s.setTime)
  const setPlaying = useStudioStore((s) => s.setPlaying)
  const setLoop = useStudioStore((s) => s.setLoop)
  const setExportProgress = useStudioStore((s) => s.setExportProgress)
  const notify = useStudioStore((s) => s.notify)
  const resetDemo = useStudioStore((s) => s.resetDemo)
  const rate = useStudioStore((s) => s.rate)
  const setRate = useStudioStore((s) => s.setRate)
  const selectClip = useStudioStore((s) => s.selectClip)
  const selectText = useStudioStore((s) => s.selectText)
  const beginTransaction = useStudioStore((s) => s.beginTransaction)
  const endTransaction = useStudioStore((s) => s.endTransaction)
  const updateProjectRaw = useStudioStore((s) => s.updateProjectRaw)
  const updateProject = useStudioStore((s) => s.updateProject)

  const outerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [box, setBox] = useState({ w: 800, h: 450 })
  const exportingRef = useRef(false)
  const prevTrigger = useRef(0)

  const duration = projectDuration(project)
  const clip = activeClipAt(project, time)
  const texts = activeTextsAt(project, time)
  const caption = activeCaptionAt(project, time)
  const cssFilter = buildCssFilter(project)
  const fx = project.effects

  // Fit the stage into whatever space the layout gives us (any aspect ratio).
  useEffect(() => {
    const el = outerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      const aspect = project.width / project.height
      const w = Math.min(r.width, r.height * aspect)
      setBox({ w: Math.max(120, w), h: Math.max(80, w / aspect) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [project.width, project.height])

  // Playback engine: advances the playhead, draws demo scenes, syncs <video>.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      // Schedule the next frame first so an error in this frame can never kill playback.
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const s = useStudioStore.getState()
      let t = s.time
      if (s.playing && !exportingRef.current) {
        t += dt * (s.rate || 1)
        const d = projectDuration(s.project)
        if (t >= d) {
          if (s.loop) t = t % d
          else { t = Math.max(0, d - 0.02); s.setPlaying(false); s.setRate(1) }
        } else if (t < 0) {
          if (s.loop) t = ((t % d) + d) % d
          else { t = 0; s.setPlaying(false); s.setRate(1) }
        }
        s.setTime(t)
      }
      const c = activeClipAt(s.project, t)
      const canvas = canvasRef.current
      if (canvas && c?.kind === 'demo') {
        try {
          const ctx = canvas.getContext('2d')
          if (ctx) {
            const local = c.trimStart + (t - c.start) * c.speed
            drawDemoScene(ctx, canvas.width, canvas.height, Math.max(0, local), c.scene)
          }
        } catch { /* keep the playback loop alive */ }
      }
      const video = videoRef.current
      if (video && c?.kind === 'video') {
        const expected = c.trimStart + (t - c.start) * c.speed
        if (s.rate < 0) {
          // Reverse shuttle: step the video frame-by-frame backwards.
          if (!video.paused) video.pause()
          if (Math.abs(video.currentTime - expected) > 0.07) {
            try { video.currentTime = Math.max(0, expected) } catch { /* not ready */ }
          }
        } else {
          if (Math.abs(video.currentTime - expected) > 0.4) {
            try { video.currentTime = expected } catch { /* not ready yet */ }
          }
          video.volume = s.project.audio.muted ? 0 : c.volume * s.project.audio.volume
          try { video.playbackRate = c.speed * (s.rate || 1) } catch { /* noop */ }
          if (s.playing && video.paused) void video.play().catch(() => undefined)
          if (!s.playing && !video.paused) video.pause()
        }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Export: record the stage (demo canvas or real video) with overlays burned in.
  useEffect(() => {
    if (exportTrigger === prevTrigger.current) return
    prevTrigger.current = exportTrigger
    if (exportingRef.current) return
    void runExport()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportTrigger])

  async function runExport() {
    const s = useStudioStore.getState()
    const p = s.project
    const total = projectDuration(p)
    const settings = s.exportSettings
    const capW = settings.resolution === '720p' ? 1280 : 1920
    const outW = Math.min(capW, Math.max(320, p.width))
    const outH = Math.round((outW * p.height) / p.width)
    const canvas = document.createElement('canvas')
    canvas.width = outW; canvas.height = outH
    const ctx = canvas.getContext('2d')
    if (!ctx || !('captureStream' in canvas)) { notify('هەناردەکردن لەم وێبگەڕەدا پشتیوانی ناکرێت'); return }
    const mimes = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    const mime = mimes.find((m) => { try { return MediaRecorder.isTypeSupported(m) } catch { return false } }) || ''
    let recorder: MediaRecorder
    try { recorder = new MediaRecorder(canvas.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined) }
    catch { notify('هەناردەکردن لەم وێبگەڕەدا پشتیوانی ناکرێت'); return }
    const chunks: BlobPart[] = []
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    const done = new Promise<void>((res) => { recorder.onstop = () => res() })

    exportingRef.current = true
    s.setPlaying(false)
    recorder.start(250)
    const t0 = performance.now()
    setExportProgress(0)
    notify('هەناردەکردن دەستی پێکرد — تکایە چاوەڕێ بکە…')

    await new Promise<void>((resolve) => {
      const frame = () => {
        const elapsed = Math.min(total, (performance.now() - t0) / 1000)
        drawExportFrame(ctx, p, elapsed, outW, outH, settings)
        setExportProgress(total > 0 ? elapsed / total : 1)
        if (elapsed < total) requestAnimationFrame(frame)
        else resolve()
      }
      frame()
    })

    recorder.stop()
    await done
    exportingRef.current = false
    setExportProgress(null)
    const video = videoRef.current
    if (video) video.pause()
    const ext = mime.includes('mp4') ? 'mp4' : 'webm'
    const blob = new Blob(chunks, { type: mime || 'video/webm' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${p.name.replace(/[^\u0600-\u06FFa-zA-Z0-9-_ ]/g, '').trim().replace(/\s+/g, '-') || 'sipan-video'}.${ext}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 8000)
    notify('ڤیدیۆکە هەناردەکرا و داگیرسا ✓')
  }

  function drawExportFrame(ctx: CanvasRenderingContext2D, p: Project, t: number, w: number, h: number, settings?: { burnTexts: boolean; burnCaptions: boolean }) {
    const c = activeClipAt(p, t)
    const projectFilter = buildCssFilter(p)
    ctx.fillStyle = '#0b0714'
    ctx.fillRect(0, 0, w, h)
    if (c && p.tracks.video !== false) {
      const vals = clipValuesAt(c, t)
      const alpha = Math.max(0, Math.min(1, vals.opacity * clipFadeFactor(c, t)))
      try { ctx.filter = projectFilter } catch { /* older canvas */ }
      if (c.kind === 'demo') {
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(w / 2 + (vals.x / 100) * w, h / 2 + (vals.y / 100) * h)
        ctx.rotate((vals.rotation * Math.PI) / 180)
        ctx.scale((c.flipX ? -1 : 1) * vals.scale, vals.scale)
        ctx.beginPath()
        ctx.rect(-w / 2 + (c.crop.left / 100) * w, -h / 2 + (c.crop.top / 100) * h,
          w * (1 - (c.crop.left + c.crop.right) / 100), h * (1 - (c.crop.top + c.crop.bottom) / 100))
        ctx.clip()
        maskPath(ctx, c.mask, -w / 2, -h / 2, w, h)
        ctx.translate(-w / 2, -h / 2)
        drawDemoScene(ctx, w, h, Math.max(0, c.trimStart + (t - c.start) * c.speed), c.scene)
        ctx.restore()
      } else if (c.kind === 'video') {
        const video = videoRef.current
        const expected = c.trimStart + (t - c.start) * c.speed
        if (video && video.readyState >= 2) {
          if (Math.abs(video.currentTime - expected) > 0.45) { try { video.currentTime = expected } catch { /* noop */ } }
          if (video.paused) void video.play().catch(() => undefined)
          drawMedia(ctx, video, w, h, c, vals, alpha, projectFilter)
        }
      } else if (c.kind === 'image' && c.sourceUrl) {
        let im = imageCache.get(c)
        if (!im) { im = new Image(); imageCache.set(c, im) }
        if (im.src !== c.sourceUrl) im.src = c.sourceUrl
        if (im.complete && im.naturalWidth) drawMedia(ctx, im, w, h, c, vals, alpha, projectFilter)
      }
      try { ctx.filter = 'none' } catch { /* noop */ }
    }
    // vignette
    if (p.effects.vignette?.enabled) {
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72)
      vg.addColorStop(0, 'rgba(0,0,0,0)')
      vg.addColorStop(1, `rgba(0,0,0,${(0.55 * p.effects.vignette.intensity).toFixed(2)})`)
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h)
    }
    // burned-in texts (with border/shadow like the preview)
    const scale = w / 1280
    if (settings?.burnTexts !== false && p.tracks.texts !== false) {
      for (const tx of activeTextsAt(p, t)) {
        ctx.save()
        ctx.globalAlpha = tx.opacity
        let size = tx.fontSize * scale
        ctx.font = `${tx.fontWeight} ${size}px 'Noto Sans Arabic', sans-serif`
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        const x = (tx.x / 100) * w, y = (tx.y / 100) * h
        const tw0 = ctx.measureText(tx.content).width
        if (tw0 > w * 0.92) { size *= (w * 0.92) / tw0; ctx.font = `${tx.fontWeight} ${size}px 'Noto Sans Arabic', sans-serif` }
        if (tx.background) {
          ctx.fillStyle = tx.background
          const bw = ctx.measureText(tx.content).width + size * 0.7
          roundRect(ctx, x - bw / 2, y - size * 0.78, bw, size * 1.56, size * 0.28); ctx.fill()
        }
        if ((tx.shadow ?? 0) > 0) {
          ctx.shadowColor = `rgba(0,0,0,${(0.75 * tx.shadow).toFixed(2)})`
          ctx.shadowBlur = 18 * tx.shadow * scale
          ctx.shadowOffsetY = 6 * tx.shadow * scale
        }
        if ((tx.borderWidth ?? 0) > 0) {
          ctx.lineWidth = Math.max(1, tx.borderWidth * scale * 2)
          ctx.strokeStyle = tx.borderColor || '#ffffff'
          ctx.lineJoin = 'round'
          ctx.strokeText(tx.content, x, y)
        }
        ctx.fillStyle = tx.color
        ctx.fillText(tx.content, x, y)
        ctx.restore()
      }
    }
    // caption (style-aware)
    const cap = settings?.burnCaptions === false || p.tracks.captions === false ? null : activeCaptionAt(p, t)
    if (cap) {
      ctx.save()
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      if (p.captionStyle === 'karaoke') {
        const words = cap.text.split(/\s+/).filter(Boolean)
        const size = Math.max(16, w * 0.032)
        ctx.font = `800 ${size}px 'Noto Sans Arabic', sans-serif`
        const progress = Math.min(1, Math.max(0, (t - cap.start) / Math.max(0.1, cap.end - cap.start)))
        const activeIdx = Math.floor(progress * words.length)
        const totalW = words.reduce((a, wd) => a + ctx.measureText(wd).width, 0) + size * 0.5 * Math.max(0, words.length - 1)
        let cx = w / 2 - totalW / 2
        ctx.fillStyle = 'rgba(0,0,0,0.45)'
        roundRect(ctx, w / 2 - totalW / 2 - size * 0.5, h - size * 2.1, totalW + size, size * 1.55, size * 0.4); ctx.fill()
        words.forEach((wd, i) => {
          const ww = ctx.measureText(wd).width
          if (i === activeIdx) {
            ctx.fillStyle = '#f5c542'
            roundRect(ctx, cx - size * 0.18, h - size * 1.85, ww + size * 0.36, size * 1.15, size * 0.22); ctx.fill()
            ctx.fillStyle = '#1a1025'
          } else ctx.fillStyle = i < activeIdx ? '#ffffff' : 'rgba(255,255,255,0.65)'
          ctx.textAlign = 'left'
          ctx.fillText(wd, cx, h - size * 1.28)
          cx += ww + size * 0.5
        })
      } else if (p.captionStyle === 'bold') {
        const size = Math.max(20, w * 0.042)
        ctx.font = `900 ${size}px 'Noto Sans Arabic', sans-serif`
        ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = size * 0.5; ctx.shadowOffsetY = size * 0.12
        ctx.fillStyle = '#ffffff'
        ctx.fillText(cap.text, w / 2, h - size * 1.5)
      } else {
        const size = Math.max(14, w * (p.captionStyle === 'minimal' ? 0.024 : 0.028))
        ctx.font = `600 ${size}px 'Noto Sans Arabic', sans-serif`
        let tw = ctx.measureText(cap.text).width
        if (tw > w * 0.9) tw = w * 0.9
        if (p.captionStyle !== 'minimal') {
          ctx.fillStyle = 'rgba(0,0,0,0.62)'
          roundRect(ctx, w / 2 - tw / 2 - size * 0.5, h - size * 2.5, tw + size, size * 1.7, size * 0.4); ctx.fill()
          ctx.fillStyle = '#fff'
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.88)'
        }
        ctx.fillText(cap.text, w / 2, h - size * 1.62)
      }
      ctx.restore()
    }
    if (p.effects.letterbox?.enabled) {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, w, h * 0.09); ctx.fillRect(0, h * 0.91, w, h * 0.09)
    }
  }

  const canvasW = 1280
  const canvasH = Math.round((1280 * project.height) / project.width)
  const tStyle = animStyle(clip, time)
  const vals: ClipValues | null = clip ? clipValuesAt(clip, time) : null
  const mediaTransform = clip && vals
    ? `translate(${vals.x}%, ${vals.y}%) rotate(${vals.rotation}deg) scale(${clip.flipX ? -vals.scale : vals.scale}, ${vals.scale})`
    : undefined
  const cropInset = clip && (clip.crop.top > 0 || clip.crop.right > 0 || clip.crop.bottom > 0 || clip.crop.left > 0)
    ? `inset(${clip.crop.top}% ${clip.crop.right}% ${clip.crop.bottom}% ${clip.crop.left}%)`
    : undefined
  const visibleTexts = project.tracks.texts === false ? [] : texts
  const visibleCaption = project.tracks.captions === false ? null : caption

  // Direct manipulation: drag the clip on the stage to move it, drag a text to reposition it.
  const dragRef = useRef<{ kind: 'clip' | 'text'; id: string; startX: number; startY: number; origX: number; origY: number; w: number; h: number; moved: boolean; wasPlaying: boolean } | null>(null)
  const stageDragDown = (kind: 'clip' | 'text', id: string, origX: number, origY: number) => (e: React.PointerEvent) => {
    e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    dragRef.current = { kind, id, startX: e.clientX, startY: e.clientY, origX, origY, w: Math.max(1, r.width), h: Math.max(1, r.height), moved: false, wasPlaying: playing }
    if (kind === 'clip') { selectClip(id); setPlaying(false); setRate(1) } else { selectText(id) }
  }
  const stageDragMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY
    if (!d.moved && Math.hypot(dx, dy) < 3) return
    if (!d.moved) { d.moved = true; beginTransaction() }
    const nx = d.origX + (dx / d.w) * 100
    const ny = d.origY + (dy / d.h) * 100
    if (d.kind === 'clip') {
      updateProjectRaw((p) => { const c = p.clips.find((x) => x.id === d.id); if (c) { c.x = Math.max(-60, Math.min(60, nx)); c.y = Math.max(-60, Math.min(60, ny)) } })
    } else {
      updateProjectRaw((p) => { const t = p.texts.find((x) => x.id === d.id); if (t) { t.x = Math.max(0, Math.min(100, nx)); t.y = Math.max(0, Math.min(100, ny)) } })
    }
  }
  const stageDragUp = () => {
    const d = dragRef.current
    if (d?.moved) endTransaction()
    else if (d?.kind === 'clip') {
      // Tap on the stage (no drag) toggles playback — CapCut-style.
      if (!d.wasPlaying && time >= duration - 0.05) setTime(0)
      setPlaying(!d.wasPlaying)
      if (!d.wasPlaying) setRate(1)
    }
    dragRef.current = null
  }

  const sparks = useMemo(() => SPARKS, [])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={outerRef} className="stage-box relative flex min-h-[150px] flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
        <div
          className="relative overflow-hidden rounded-2xl bg-black shadow-soft ring-1 ring-white/10"
          style={{ width: box.w, height: box.h }}
        >
          <div
            className={`absolute inset-0 ${fx.shake?.enabled ? 'fx-shake' : ''}`}
            style={{ filter: clip?.kind !== 'demo' ? cssFilter : undefined }}
          >
            <div
              className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
              style={{ ...tStyle, clipPath: cropInset, boxShadow: clip && useStudioStore.getState().selectedClipId === clip.id ? 'inset 0 0 0 2px rgba(255,77,141,.75)' : undefined }}
              onPointerDown={clip ? stageDragDown('clip', clip.id, clip.x, clip.y) : undefined}
              onPointerMove={stageDragMove}
              onPointerUp={stageDragUp}
              onPointerCancel={stageDragUp}
            >
              {clip && project.tracks.video === false && (
                <div className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center">
                  <p className="text-sm font-bold text-white/70">تراکی ڤیدیۆ شاراوەیە — لە هێڵی کاتیدا چاوەکە بکە</p>
                </div>
              )}
              {clip && project.tracks.video !== false && clip.backgroundBlur && clip.fit === 'contain' && clip.kind === 'video' && clip.sourceUrl && (
                <video key={`bg-${clip.id}`} src={clip.sourceUrl} muted loop playsInline preload="auto" aria-hidden
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  style={{ filter: 'blur(28px) brightness(.72) saturate(1.35)', transform: 'scale(1.18)', opacity: 0.75 }} />
              )}
              {clip && project.tracks.video !== false && clip.backgroundBlur && clip.fit === 'contain' && clip.kind === 'image' && clip.sourceUrl && (
                <img src={clip.sourceUrl} alt="" aria-hidden
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                  style={{ filter: 'blur(28px) brightness(.72) saturate(1.35)', transform: 'scale(1.18)', opacity: 0.75 }} />
              )}
              {clip?.kind === 'demo' && project.tracks.video !== false && (
                <canvas
                  ref={canvasRef} width={canvasW} height={canvasH}
                  className="absolute inset-0 h-full w-full"
                  style={{ filter: cssFilter, opacity: vals?.opacity ?? clip.opacity, transform: mediaTransform, clipPath: maskClipPath(clip.mask) }}
                />
              )}
              {clip?.kind === 'video' && clip.sourceUrl && project.tracks.video !== false && (
                <video
                  ref={videoRef}
                  key={clip.id}
                  src={clip.sourceUrl}
                  muted={project.audio.muted}
                  playsInline
                  preload="auto"
                  className="absolute inset-0 h-full w-full"
                  style={{ opacity: vals?.opacity ?? clip.opacity, transform: mediaTransform, objectFit: clip.fit, clipPath: maskClipPath(clip.mask) }}
                />
              )}
              {clip?.kind === 'image' && clip.sourceUrl && project.tracks.video !== false && (
                <img
                  src={clip.sourceUrl} alt=""
                  className="absolute inset-0 h-full w-full"
                  style={{ opacity: vals?.opacity ?? clip.opacity, transform: mediaTransform, objectFit: clip.fit, clipPath: maskClipPath(clip.mask) }}
                />
              )}
              {!clip && (
                <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,#2b1745,#0b0714)] p-6 text-center">
                  <div>
                    <p className="text-sm font-bold text-white/85">لێرەدا کلێپێک نییە — میدیا بهێنە یان دیمۆ باربکە</p>
                    <button onClick={resetDemo} className="grad-bg mt-3 rounded-full px-4 py-1.5 text-xs font-bold text-white active:scale-95">
                      بارکردنی دیمۆی زاگرۆس
                    </button>
                  </div>
                </div>
              )}
              {clip && (clip.kind === 'video' || clip.kind === 'image') && !clip.sourceUrl && (
                <div className="absolute inset-0 grid place-items-center bg-plum p-6 text-center">
                  <p className="text-sm font-bold text-white/80">«{clip.name}» — فایلەکەی لە دوای نوێکردنەوەی پەڕەکە ون بووە، دووبارە بیهێنە</p>
                </div>
              )}
            </div>
          </div>

          {/* effects overlays */}
          {fx.glow?.enabled && (
            <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 ${60 + 80 * fx.glow.intensity}px rgba(255,170,90,${0.25 + 0.3 * fx.glow.intensity})` }} />
          )}
          {fx.vignette?.enabled && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{ background: `radial-gradient(ellipse at center, transparent 52%, rgba(0,0,0,${(0.62 * fx.vignette.intensity).toFixed(2)}) 100%)` }}
            />
          )}
          {fx.grain?.enabled && (
            <div className="fx-grain pointer-events-none absolute -inset-10" style={{ opacity: 0.16 + 0.3 * fx.grain.intensity }} />
          )}
          {fx.sparkles?.enabled && sparks.map((s, i) => (
            <span
              key={i} className="fx-twinkle pointer-events-none absolute rounded-full bg-amber-200"
              style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size * (0.6 + fx.sparkles!.intensity), height: s.size * (0.6 + fx.sparkles!.intensity), animationDelay: `${s.delay}s`, boxShadow: '0 0 10px 2px rgba(253,224,171,.8)' }}
            />
          ))}
          {fx.letterbox?.enabled && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: '9%' }} />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: '9%' }} />
            </>
          )}

          {/* text overlays */}
          {visibleTexts.map((tx) => {
            const fs = Math.max(11, (tx.fontSize * box.w) / 1280)
            const animClass = tx.animation === 'pop' ? 'anim-pop' : tx.animation === 'slide' ? 'anim-slide' : tx.animation === 'fade' || tx.animation === 'typewriter' ? 'anim-fade' : ''
            const isSel = useStudioStore.getState().selectedTextId === tx.id
            const shadow = (tx.shadow ?? 0) > 0
              ? `0 ${3 + (tx.shadow ?? 0) * 6}px ${10 + (tx.shadow ?? 0) * 16}px rgba(0,0,0,${(0.75 * (tx.shadow ?? 0)).toFixed(2)})`
              : tx.background ? undefined : '0 2px 14px rgba(0,0,0,.55)'
            return (
              <div
                key={`${tx.id}-${tx.start}`}
                className={`absolute max-w-[92%] cursor-grab touch-none whitespace-pre-wrap text-center leading-tight active:cursor-grabbing ${animClass}`}
                style={{
                  left: `${tx.x}%`, top: `${tx.y}%`,
                  transform: tx.animation === 'none' || tx.animation === 'fade' || tx.animation === 'typewriter' ? 'translate(-50%,-50%)' : undefined,
                  fontSize: fs, fontWeight: tx.fontWeight, color: tx.color,
                  background: tx.background || undefined,
                  padding: tx.background ? `${fs * 0.32}px ${fs * 0.55}px` : 0,
                  borderRadius: tx.background ? fs * 0.3 : 0,
                  opacity: tx.opacity, textAlign: tx.align,
                  textShadow: shadow,
                  WebkitTextStroke: (tx.borderWidth ?? 0) > 0 ? `${Math.max(0.6, ((tx.borderWidth ?? 0) * box.w) / 1280)}px ${tx.borderColor || '#ffffff'}` : undefined,
                  outline: isSel ? '2px dashed rgba(255,77,141,.95)' : undefined,
                  outlineOffset: 4,
                }}
                onPointerDown={stageDragDown('text', tx.id, tx.x, tx.y)}
                onPointerMove={stageDragMove}
                onPointerUp={stageDragUp}
                onPointerCancel={stageDragUp}
              >
                {tx.content}
              </div>
            )
          })}

          {/* caption (style-aware) */}
          {visibleCaption && project.captionStyle === 'karaoke' && (() => {
            const words = visibleCaption.text.split(/\s+/).filter(Boolean)
            const progress = Math.min(1, Math.max(0, (time - visibleCaption.start) / Math.max(0.1, visibleCaption.end - visibleCaption.start)))
            const activeIdx = Math.floor(progress * words.length)
            return (
              <div className="pointer-events-none absolute inset-x-0 bottom-[4%] flex justify-center px-4">
                <span className="flex max-w-[94%] flex-wrap items-center justify-center gap-1 rounded-2xl bg-black/50 px-3 py-1.5">
                  {words.map((wd, i) => (
                    <span key={i} className={`rounded-md px-1 text-[13px] font-extrabold leading-relaxed sm:text-sm ${i === activeIdx ? 'bg-goldk text-[#1a1025]' : i < activeIdx ? 'text-white' : 'text-white/60'}`}>{wd}</span>
                  ))}
                </span>
              </div>
            )
          })()}
          {visibleCaption && project.captionStyle === 'bold' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[5%] flex justify-center px-4">
              <span className="max-w-[94%] text-center text-xl font-black leading-snug text-white sm:text-2xl" style={{ textShadow: '0 3px 0 rgba(0,0,0,.9), 0 8px 22px rgba(0,0,0,.75)' }}>
                {visibleCaption.text}
              </span>
            </div>
          )}
          {visibleCaption && (project.captionStyle === 'pill' || project.captionStyle === 'minimal') && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[4%] flex justify-center px-4">
              <span className={`max-w-[92%] text-center leading-relaxed text-white ${project.captionStyle === 'minimal' ? 'bg-black/25 px-2 py-0.5 text-[11px] font-semibold rounded-lg sm:text-xs' : 'rounded-2xl bg-black/65 px-4 py-1.5 text-[13px] font-semibold sm:text-sm'}`}>
                {visibleCaption.text}
              </span>
            </div>
          )}

          {/* quick actions rail (mobile, CapCut-style) */}
          <div className="absolute right-2 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2 lg:hidden">
            <button
              onClick={() => { const el = outerRef.current; if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined) }}
              className="glass grid h-10 w-10 place-items-center rounded-full text-white/85 transition active:scale-90"
              title="پڕ شاشە"
            >
              <IconFullscreen className="h-5 w-5" />
            </button>
            <button
              onClick={() => updateProject((p) => {
                const modes: [number, number][] = [[1920, 1080], [1080, 1920], [1080, 1080]]
                const cur = modes.findIndex(([w, h]) => w === p.width && h === p.height)
                const [w, h] = modes[(cur + 1) % modes.length]
                p.width = w; p.height = h
              }, 'ڕەهەند گۆڕدرا')}
              className="glass grid h-10 w-10 place-items-center rounded-full text-white/85 transition active:scale-90"
              title="گۆڕینی ڕەهەند (16:9 · 9:16 · 1:1)"
            >
              <IconFit className="h-5 w-5" />
            </button>
            {clip && (
              <>
                <button
                  onClick={() => updateProject((p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.flipX = !c.flipX }, 'وەگەڕانی ئاسۆیی کلێپ')}
                  className={`glass grid h-10 w-10 place-items-center rounded-full transition active:scale-90 ${clip.flipX ? 'text-neon' : 'text-white/85'}`}
                  title="هەڵگەڕاندنەوەی ئاسۆیی"
                >
                  <IconFlip className="h-5 w-5" />
                </button>
                <button
                  onClick={() => updateProject((p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.rotation = (((c.rotation + 90) % 360) + 360) % 360 }, 'سووڕاندنەوەی ٩٠ پلە')}
                  className={`glass grid h-10 w-10 place-items-center rounded-full transition active:scale-90 ${clip.rotation % 360 !== 0 ? 'text-neon' : 'text-white/85'}`}
                  title="سووڕاندنەوە ٩٠ پلە"
                >
                  <IconRotate className="h-5 w-5" />
                </button>
              </>
            )}
          </div>

          {/* mobile timecode + progress (transport bar lives on desktop) */}
          <div className="pointer-events-none absolute bottom-2 left-2 z-20 rounded-full bg-black/55 px-2.5 py-1 font-mono text-[10px] tabular-nums text-white/90 backdrop-blur-sm lg:hidden" dir="ltr">
            {fmt(time)} / {fmt(duration)}
          </div>
          <div className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/10 lg:hidden" dir="ltr">
            <div className="grad-bg h-full" style={{ width: `${duration > 0 ? Math.min(100, (time / duration) * 100) : 0}%` }} />
          </div>

          {!playing && clip && (
            <button
              onClick={() => { if (time >= duration - 0.05) setTime(0); setPlaying(true) }}
              onPointerDown={(e) => e.stopPropagation()}
              className="grad-bg absolute left-1/2 top-1/2 z-20 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-white shadow-glow transition active:scale-90 lg:hidden"
              title="پەخشکردن"
            >
              <span className="-mr-1"><IconPlay className="h-7 w-7" /></span>
            </button>
          )}

          {exportProgress !== null && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-black/70 backdrop-blur-sm">
              <div className="w-64 text-center">
                <p className="grad-text text-lg font-black">هەناردەکردن… {Math.round(exportProgress * 100)}%</p>
                <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/15" dir="ltr">
                  <div className="grad-bg h-full rounded-full transition-[width] duration-150" style={{ width: `${exportProgress * 100}%` }} />
                </div>
                <p className="mt-2 text-[11px] text-white/60">ڤیدیۆکە بە کاتی ڕاستەقینە تۆمار دەکرێت</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* transport */}
      <div className="mx-auto hidden w-full max-w-3xl items-center gap-2 px-3 pb-2 pt-1 lg:flex">
        <button
          onClick={() => { if (playing) setPlaying(false); else { if (time >= duration - 0.05) setTime(0); setPlaying(true) } }}
          className="grad-bg grid h-11 w-11 shrink-0 place-items-center rounded-full text-white shadow-glow transition active:scale-90"
          title={playing ? 'پشوودان' : 'پەخشکردن'}
        >
          {playing ? <IconPause className="h-5 w-5" /> : <span className="-mr-0.5"><IconPlay className="h-5 w-5" /></span>}
        </button>
        <button onClick={() => { setPlaying(false); setTime(0) }} className="btn-icon hidden sm:grid" title="وەستاندن و گەڕانەوە بۆ سەرەتا">
          <IconStop className="h-4 w-4" />
        </button>
        <button onClick={() => { setPlaying(false); setRate(1); setTime(time - 1 / Math.max(1, project.fps)) }} className="btn-icon hidden !w-8 sm:grid" title="فریمێک بۆ دواوە ( , )">
          <IconPrevFrame className="h-4 w-4" />
        </button>
        <button onClick={() => { setPlaying(false); setRate(1); setTime(time + 1 / Math.max(1, project.fps)) }} className="btn-icon hidden !w-8 sm:grid" title="فریمێک بۆ پێشەوە ( . )">
          <IconNextFrame className="h-4 w-4" />
        </button>
        <span className="shrink-0 font-mono text-xs tabular-nums text-white/85" dir="ltr">{fmt(time)} / {fmt(duration)}</span>
        <span className="hidden shrink-0 font-mono text-[10px] tabular-nums text-white/40 md:inline" dir="ltr" title="Timecode">{fmtTC(time, project.fps)}</span>
        {rate !== 1 && (
          <button onClick={() => { setRate(1) }} className="chip chip-on shrink-0 font-mono !text-[10px]" dir="ltr" title="گەڕانەوە بۆ خێرایی ئاسایی (K)">
            {rate > 0 ? `${rate}×` : `◂◂ ${Math.abs(rate)}×`}
          </button>
        )}
        <input
          type="range" min={0} max={duration} step={0.02} value={Math.min(time, duration)}
          onChange={(e) => setTime(Number(e.target.value))}
          className="min-w-0 flex-1" dir="ltr" aria-label="شوێنی پەخش"
        />
        <button onClick={() => setLoop(!loop)} className={`btn-icon ${loop ? 'border-neon/60 text-neon' : ''}`} title="دووبارەکردنەوەی خۆکار">
          <IconLoop className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            const el = outerRef.current
            if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined)
          }}
          className="btn-icon" title="پڕ شاشە"
        >
          <IconFullscreen className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

const imageCache = new WeakMap<Clip, HTMLImageElement>()

function mediaSize(src: CanvasImageSource & { naturalWidth?: number; videoWidth?: number }, w: number, h: number, clip: Clip) {
  const sw = ((src as any).videoWidth || (src as any).naturalWidth || w) as number
  const sh = ((src as any).videoHeight || (src as any).naturalHeight || h) as number
  const cropW = Math.max(1, sw * (1 - (clip.crop.left + clip.crop.right) / 100))
  const cropH = Math.max(1, sh * (1 - (clip.crop.top + clip.crop.bottom) / 100))
  const scale = (clip.fit === 'cover' ? Math.max(w / cropW, h / cropH) : Math.min(w / cropW, h / cropH))
  return { sw, sh, cropW, cropH, dw: cropW * scale, dh: cropH * scale }
}

function drawMedia(ctx: CanvasRenderingContext2D, src: CanvasImageSource & { naturalWidth?: number; videoWidth?: number }, w: number, h: number, clip: Clip, vals: ClipValues, alpha: number, projectFilter: string) {
  const { sw, sh, dw, dh } = mediaSize(src, w, h, clip)
  const sx = (clip.crop.left / 100) * sw
  const sy = (clip.crop.top / 100) * sh
  const scw = Math.max(1, sw * (1 - (clip.crop.left + clip.crop.right) / 100))
  const sch = Math.max(1, sh * (1 - (clip.crop.top + clip.crop.bottom) / 100))
  ctx.save()
  if (clip.backgroundBlur && clip.fit === 'contain') {
    try { ctx.filter = `${projectFilter} blur(${Math.round(w * 0.03)}px) brightness(.72) saturate(1.3)` } catch { /* noop */ }
    ctx.globalAlpha = 0.8
    const bs = Math.max(w / scw, h / sch) * 1.15
    ctx.drawImage(src as CanvasImageSource, sx, sy, scw, sch, (w - scw * bs) / 2, (h - sch * bs) / 2, scw * bs, sch * bs)
  }
  try { ctx.filter = projectFilter } catch { /* noop */ }
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
  const cx = w / 2 + (vals.x / 100) * w
  const cy = h / 2 + (vals.y / 100) * h
  ctx.translate(cx, cy)
  ctx.rotate((vals.rotation * Math.PI) / 180)
  ctx.scale((clip.flipX ? -1 : 1) * vals.scale, vals.scale)
  maskPath(ctx, clip.mask, -dw / 2, -dh / 2, dw, dh)
  ctx.drawImage(src as CanvasImageSource, sx, sy, scw, sch, -dw / 2, -dh / 2, dw, dh)
  ctx.restore()
}

/** Build (and clip) a centre-box mask path in local coordinates. */
function maskPath(ctx: CanvasRenderingContext2D, mask: Clip['mask'], x: number, y: number, w: number, h: number) {
  if (mask === 'none') return
  const cx = x + w / 2, cy = y + h / 2
  ctx.beginPath()
  if (mask === 'ellipse') {
    ctx.ellipse(cx, cy, w * 0.42, h * 0.42, 0, 0, Math.PI * 2)
  } else if (mask === 'diamond') {
    ctx.moveTo(cx, y + h * 0.02); ctx.lineTo(x + w * 0.98, cy); ctx.lineTo(cx, y + h * 0.98); ctx.lineTo(x + w * 0.02, cy); ctx.closePath()
  } else if (mask === 'triangle') {
    ctx.moveTo(cx, y + h * 0.03); ctx.lineTo(x + w * 0.97, y + h * 0.97); ctx.lineTo(x + w * 0.03, y + h * 0.97); ctx.closePath()
  } else if (mask === 'star') {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.48 : 0.2
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const px = cx + Math.cos(a) * r * w, py = cy + Math.sin(a) * r * h
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
    }
    ctx.closePath()
  } else if (mask === 'heart') {
    ctx.moveTo(cx, y + h * 0.92)
    ctx.bezierCurveTo(x + w * 0.05, y + h * 0.62, x + w * 0.02, y + h * 0.38, x + w * 0.2, y + h * 0.16)
    ctx.bezierCurveTo(x + w * 0.34, y + h * 0.02, x + w * 0.48, y + h * 0.1, cx, y + h * 0.3)
    ctx.bezierCurveTo(x + w * 0.52, y + h * 0.1, x + w * 0.66, y + h * 0.02, x + w * 0.8, y + h * 0.16)
    ctx.bezierCurveTo(x + w * 0.98, y + h * 0.38, x + w * 0.95, y + h * 0.62, cx, y + h * 0.92)
    ctx.closePath()
  }
  ctx.clip()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
