import type { Clip, Project } from './types'
import {
  activeCaptionAt, activeClipAt, activeTextsAt, buildCssFilter, clipFadeFactor, clipValuesAt,
  projectDuration, type ClipValues,
} from './model/catalog'
import { drawDemoScene } from './scene/demoScene'
import { CharacterRenderer } from './character/scene'
import { useStudioStore } from './store/useStudioStore'

export async function runExport(getVideo: () => HTMLVideoElement | null) {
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
  if (!ctx || !('captureStream' in canvas)) { s.notify('هەناردەکردن لەم وێبگەڕەدا پشتیوانی ناکرێت'); return }
  const mimes = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
  const mime = mimes.find((m) => { try { return MediaRecorder.isTypeSupported(m) } catch { return false } }) || ''
  let recorder: MediaRecorder
  try { recorder = new MediaRecorder(canvas.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined) }
  catch { s.notify('هەناردەکردن لەم وێبگەڕەدا پشتیوانی ناکرێت'); return }
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
  const done = new Promise<void>((res) => { recorder.onstop = () => res() })

    s.setPlaying(false)
  // 3D people: warm up the WebGL layer before recording so no frame misses them.
  let charLayer: { renderer: CharacterRenderer; canvas: HTMLCanvasElement } | null = null
  if ((p.characters?.length ?? 0) > 0 && p.tracks?.characters !== false) {
    try {
      const cc = document.createElement('canvas')
      cc.width = outW; cc.height = outH
      const cr = new CharacterRenderer(cc)
      await cr.ensureLoaded()
      cr.setSize(outW, outH, p.width, p.height)
      charLayer = { renderer: cr, canvas: cc }
    } catch { charLayer = null }
  }
  recorder.start(250)
  const t0 = performance.now()
  s.setExportProgress(0)
  s.notify('هەناردەکردن دەستی پێکرد — تکایە چاوەڕێ بکە…')

  await new Promise<void>((resolve) => {
    const frame = () => {
      const elapsed = Math.min(total, (performance.now() - t0) / 1000)
      drawExportFrame(ctx, p, elapsed, outW, outH, getVideo, settings, charLayer)
      s.setExportProgress(total > 0 ? elapsed / total : 1)
      if (elapsed < total) requestAnimationFrame(frame)
      else resolve()
    }
    frame()
  })

  recorder.stop()
  await done
  charLayer?.renderer.dispose()
    s.setExportProgress(null)
  const video = getVideo()
  if (video) video.pause()
  const ext = mime.includes('mp4') ? 'mp4' : 'webm'
  const blob = new Blob(chunks, { type: mime || 'video/webm' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${p.name.replace(/[^\u0600-\u06FFa-zA-Z0-9-_ ]/g, '').trim().replace(/\s+/g, '-') || 'sipan-video'}.${ext}`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 8000)
  s.notify('ڤیدیۆکە هەناردەکرا و داگیرسا ✓')
}

function drawExportFrame(ctx: CanvasRenderingContext2D, p: Project, t: number, w: number, h: number, getVideo: () => HTMLVideoElement | null, settings?: { burnTexts: boolean; burnCaptions: boolean }, charLayer?: { renderer: CharacterRenderer; canvas: HTMLCanvasElement } | null) {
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
      const video = getVideo()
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
  // 3D people (under the texts, same order as the preview)
  if (charLayer) {
    try {
      charLayer.renderer.render(p, t)
      ctx.save()
      ctx.globalAlpha = 1
      try { ctx.filter = 'none' } catch { /* noop */ }
      ctx.drawImage(charLayer.canvas, 0, 0, w, h)
      ctx.restore()
    } catch { /* characters are best-effort in export */ }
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
