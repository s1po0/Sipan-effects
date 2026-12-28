import { useEffect, useRef, useState } from 'react'
import { useStudioStore } from '../store/useStudioStore'
import { activeCharactersAt } from '../model/catalog'
import { CharacterRenderer } from '../character/scene'
import { characterHeightPct, characterPose } from '../character/physics'

/**
 * Transparent WebGL layer over the stage that draws the 3D people.
 * Renders every frame from the store (playhead + project), so playback,
 * scrubbing and panel edits all show up immediately. Selection/drag
 * hit-boxes are positioned from the same deterministic poses.
 */
export function CharacterLayer({ boxW, boxH }: { boxW: number; boxH: number }) {
  const project = useStudioStore((s) => s.project)
  const time = useStudioStore((s) => s.time)
  const selectedId = useStudioStore((s) => s.selectedCharacterId)
  const selectCharacter = useStudioStore((s) => s.selectCharacter)
  const beginTransaction = useStudioStore((s) => s.beginTransaction)
  const endTransaction = useStudioStore((s) => s.endTransaction)
  const updateProjectRaw = useStudioStore((s) => s.updateProjectRaw)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<CharacterRenderer | null>(null)
  const [ready, setReady] = useState(false)
  const dragRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)

  const hasChars = (project.characters?.length ?? 0) > 0

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new CharacterRenderer(canvas)
    rendererRef.current = renderer
    let cancelled = false
    void renderer.ensureLoaded().then(() => { if (!cancelled) setReady(true) }).catch(() => undefined)

    const parent = canvas.parentElement
    const applySize = () => {
      const p = canvas.parentElement
      if (!p) return
      const r = p.getBoundingClientRect()
      const s = useStudioStore.getState()
      renderer.setSize(Math.max(2, r.width), Math.max(2, r.height), s.project.width, s.project.height)
    }
    applySize()
    const ro = parent ? new ResizeObserver(applySize) : null
    if (parent && ro) ro.observe(parent)

    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const s = useStudioStore.getState()
      if ((s.project.characters?.length ?? 0) === 0) return
      try { renderer.render(s.project, s.time) } catch { /* keep the loop alive */ }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      ro?.disconnect()
      renderer.dispose()
      rendererRef.current = null
    }
  }, [])

  if (!hasChars && ready) return null

  const active = project.tracks?.characters === false ? [] : activeCharactersAt(project, time)

  const onDown = (id: string, ox: number, oy: number) => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    selectCharacter(id)
    dragRef.current = { id, sx: e.clientX, sy: e.clientY, ox, oy, moved: false }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d || !boxW || !boxH) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved && Math.hypot(dx, dy) < 3) return
    if (!d.moved) { d.moved = true; beginTransaction() }
    const nx = Math.max(0, Math.min(100, d.ox + (dx / boxW) * 100))
    const ny = Math.max(0, Math.min(100, d.oy + (dy / boxH) * 100))
    updateProjectRaw((p) => {
      const ch = (p.characters || []).find((x) => x.id === d.id)
      if (ch) { ch.x = nx; ch.y = ny }
    })
  }
  const onUp = () => {
    if (dragRef.current?.moved) endTransaction()
    dragRef.current = null
  }

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden={active.length === 0}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {active.map((c) => {
        const heightPct = characterHeightPct(c)
        const wPct = (heightPct / 100) * 0.34 * (project.height / project.width) * 100
        const pose = characterPose(c, time, wPct / 2)
        if (!pose.visible) return null
        const isSel = selectedId === c.id
        return (
          <div
            key={c.id}
            className={`pointer-events-auto absolute touch-none ${isSel ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
            style={{
              left: `${pose.x}%`,
              top: `${pose.y}%`,
              width: `${Math.max(4, wPct)}%`,
              height: `${heightPct}%`,
              transform: `translate(-50%,-50%) rotate(${pose.rotation}deg)`,
              outline: isSel ? '2px dashed rgba(255,77,141,.95)' : undefined,
              outlineOffset: 4,
              opacity: pose.opacity,
            }}
            onPointerDown={onDown(c.id, c.x, c.y)}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
        )
      })}
    </div>
  )
}
