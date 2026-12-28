import { useRef } from 'react'
import { useStudioStore, type PanelTab } from '../store/useStudioStore'
import { PANEL_COMPONENTS, PANEL_TITLES } from './Panels'
import { uid } from '../model/catalog'
import type { Clip } from '../types'
import {
  IconBot, IconCaption, IconClose, IconExport, IconFilm, IconFilter, IconFolder,
  IconCopy, IconGrid, IconMusic, IconPalette, IconPlay, IconRedo, IconScissors, IconSparkles, IconText, IconTrash, IconUndo,
} from './Icons'

/** Phone top app bar (Material-style): projects, undo/redo, title, MCP, export. */
export function MobileTopBar() {
  const project = useStudioStore((s) => s.project)
  const past = useStudioStore((s) => s.past)
  const future = useStudioStore((s) => s.future)
  const undo = useStudioStore((s) => s.undo)
  const redo = useStudioStore((s) => s.redo)
  const setProjectsOpen = useStudioStore((s) => s.setProjectsOpen)
  const setMcpOpen = useStudioStore((s) => s.setMcpOpen)
  const setExportOpen = useStudioStore((s) => s.setExportOpen)
  const exportProgress = useStudioStore((s) => s.exportProgress)

  return (
    <header className="z-30 flex shrink-0 items-center gap-1 border-b border-white/10 bg-plum/90 px-2 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur">
      <button onClick={() => setProjectsOpen(true)} className="btn-icon !h-10 !w-10" title="پڕۆژەکانم"><IconFolder className="h-5 w-5" /></button>
      <button onClick={undo} disabled={!past.length} className="btn-icon !h-10 !w-10" title="پاشەگەڕانەوە"><IconUndo className="h-5 w-5" /></button>
      <button onClick={redo} disabled={!future.length} className="btn-icon !h-10 !w-10" title="پێشەڕۆ"><IconRedo className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1 px-1 text-center leading-tight">
        <p className="truncate text-[13px] font-extrabold text-white/85">{project.name}</p>
        <p className="text-[9px] font-bold text-white/35">سیپان ئیفێکتس</p>
      </div>
      <button onClick={() => setMcpOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-teal-300/40 bg-teal-400/10 text-teal-100 transition active:scale-95" title="MCP — کۆنترۆڵی AI">
        <IconBot className="h-5 w-5" />
      </button>
      <button onClick={() => setExportOpen(true)} disabled={exportProgress !== null} className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-black text-plum shadow transition active:scale-95 disabled:opacity-50">
        <IconExport className="h-4 w-4" />
        {exportProgress !== null ? `${Math.round(exportProgress * 100)}%` : 'هەناردە'}
      </button>
    </header>
  )
}

type DockTool = PanelTab | 'mcp'

const DOCK_TOOLS: { id: DockTool; label: string; Icon: (p: { className?: string }) => JSX.Element }[] = [
  { id: 'media', label: 'میدیا', Icon: IconGrid },
  { id: 'clip', label: 'دەستکاری', Icon: IconFilm },
  { id: 'text', label: 'دەق', Icon: IconText },
  { id: 'captions', label: 'ژێرنووس', Icon: IconCaption },
  { id: 'audio', label: 'دەنگ', Icon: IconMusic },
  { id: 'fx', label: 'کاریگەری', Icon: IconSparkles },
  { id: 'filter', label: 'فلتەر', Icon: IconFilter },
  { id: 'adjust', label: 'ڕەنگ', Icon: IconPalette },
  { id: 'mcp', label: 'AI · MCP', Icon: IconBot },
]

/** CapCut-style bottom tool dock: icon + label, active tool gets a pill indicator. */
export function MobileDock() {
  const panel = useStudioStore((s) => s.panel)
  const sheetOpen = useStudioStore((s) => s.sheetOpen)
  const setPanel = useStudioStore((s) => s.setPanel)
  const setSheetOpen = useStudioStore((s) => s.setSheetOpen)
  const setMcpOpen = useStudioStore((s) => s.setMcpOpen)

  const onTool = (id: DockTool) => {
    if (id === 'mcp') { setMcpOpen(true); return }
    if (sheetOpen && panel === id) setSheetOpen(false)
    else { setPanel(id); setSheetOpen(true) }
  }

  return (
    <nav className="z-30 shrink-0 border-t border-white/10 bg-plum/95 pb-[max(6px,env(safe-area-inset-bottom))] backdrop-blur lg:hidden" aria-label="ئامرازەکانی دەستکاری">
      <div className="no-scrollbar flex items-stretch gap-0.5 overflow-x-auto px-1.5 pt-1.5">
        {DOCK_TOOLS.map(({ id, label, Icon }) => {
          const active = id !== 'mcp' && sheetOpen && panel === id
          return (
            <button
              key={id}
              onClick={() => onTool(id)}
              className="flex w-[64px] shrink-0 flex-col items-center gap-1 rounded-2xl py-1.5 transition active:scale-95"
            >
              <span className={`grid h-8 w-14 place-items-center rounded-full transition ${active ? 'grad-bg text-white shadow-glow' : id === 'mcp' ? 'text-teal-200' : 'text-white/60'}`}>
                <Icon className="h-[22px] w-[22px]" />
              </span>
              <span className={`whitespace-nowrap text-[10px] font-bold leading-none ${active ? 'text-white' : 'text-white/55'}`}>{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

/** Bottom sheet hosting the active tool panel on phones; drag the handle down to dismiss. */
export function MobileSheet() {
  const panel = useStudioStore((s) => s.panel)
  const sheetOpen = useStudioStore((s) => s.sheetOpen)
  const setSheetOpen = useStudioStore((s) => s.setSheetOpen)
  const sheetRef = useRef<HTMLElement>(null)
  const dragRef = useRef<{ startY: number; dy: number } | null>(null)

  if (!sheetOpen) return null
  const Panel = PANEL_COMPONENTS[panel]

  const onHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { startY: e.clientY, dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d || !sheetRef.current) return
    d.dy = Math.max(0, e.clientY - d.startY)
    sheetRef.current.style.transform = `translateY(${d.dy}px)`
  }
  const onHandleUp = () => {
    const d = dragRef.current
    dragRef.current = null
    if (sheetRef.current) sheetRef.current.style.transform = ''
    if (d && d.dy > 64) setSheetOpen(false)
  }

  return (
    <section ref={sheetRef} className="panel z-20 flex max-h-[46dvh] shrink-0 flex-col rounded-t-[24px] shadow-soft lg:hidden">
      <div className="anim-sheet flex min-h-0 flex-1 flex-col">
        <div
          className="flex shrink-0 touch-none flex-col items-center px-4 pb-1 pt-2.5"
          onPointerDown={onHandleDown}
          onPointerMove={onHandleMove}
          onPointerUp={onHandleUp}
          onPointerCancel={onHandleUp}
          title="بۆ داخستن ڕابکێشە بۆ خوارەوە"
        >
          <span className="h-1.5 w-11 rounded-full bg-white/25" />
        </div>
        <div className="flex shrink-0 items-center justify-between px-4 pb-2">
          <h3 className="text-sm font-extrabold text-white/90">{PANEL_TITLES[panel]}</h3>
          <button onClick={() => setSheetOpen(false)} className="btn-icon !h-8 !w-8" title="داخستن"><IconClose className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          <Panel />
        </div>
      </div>
    </section>
  )
}

const buzz = () => { try { navigator.vibrate?.(8) } catch { /* unsupported */ } }

/** CapCut-style contextual quick actions for the selected clip (mobile only). */
export function ClipQuickBar() {
  const project = useStudioStore((s) => s.project)
  const selectedClipId = useStudioStore((s) => s.selectedClipId)
  const time = useStudioStore((s) => s.time)
  const updateProject = useStudioStore((s) => s.updateProject)
  const setPanel = useStudioStore((s) => s.setPanel)
  const setSheetOpen = useStudioStore((s) => s.setSheetOpen)
  const notify = useStudioStore((s) => s.notify)
  const clip = project.clips.find((c) => c.id === selectedClipId) || null
  if (!clip) return null

  const cycleSpeed = () => {
    buzz()
    const speeds = [0.5, 1, 1.5, 2]
    const next = speeds[(speeds.indexOf(clip.speed || 1) + 1) % speeds.length] ?? 1
    updateProject((p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) c.speed = next }, `خێرایی کلێپ: ${next}×`)
  }
  const splitAt = () => {
    buzz()
    if (time <= clip.start + 0.15 || time >= clip.start + clip.duration - 0.15) {
      notify('کاتی پەخش لەناو کلێپەکەدا نییە — پێشتر ڕەوان بکە')
      return
    }
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      if (!c) return
      const at = time - c.start
      const second: Clip = {
        ...c, id: uid('clip'), name: `${c.name} (بەش ٢)`, start: time,
        duration: c.duration - at, trimStart: c.trimStart + at * c.speed,
        transition: 'fade', keyframes: [],
      }
      c.duration = at
      c.trimEnd = c.trimStart + at * c.speed
      c.keyframes = c.keyframes.filter((k) => k.time < time)
      p.clips.splice(p.clips.findIndex((x) => x.id === c.id) + 1, 0, second)
    }, 'کلێپەکە دابەشکرا')
  }
  const duplicate = () => {
    buzz()
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      if (!c) return
      p.clips.push({
        ...c, id: uid('clip'), name: `${c.name} (کۆپی)`,
        start: c.start + c.duration + 0.01,
        keyframes: c.keyframes.map((k) => ({ ...k, id: uid('kf') })),
      })
      p.clips.sort((a, b) => a.start - b.start)
    }, 'کلێپەکە کۆپی کرا')
  }
  const remove = () => {
    buzz()
    updateProject((p) => { p.clips = p.clips.filter((x) => x.id !== clip.id) }, 'کلێپەکە سڕایەوە')
    useStudioStore.setState({ selectedClipId: null, selectedKeyframeId: null })
  }

  const actions: { label: string; Icon: (p: { className?: string }) => JSX.Element; onClick: () => void; danger?: boolean }[] = [
    { label: 'دەستکاری', Icon: IconFilm, onClick: () => { buzz(); setPanel('clip'); setSheetOpen(true) } },
    { label: 'دابەش', Icon: IconScissors, onClick: splitAt },
    { label: 'کۆپی', Icon: IconCopy, onClick: duplicate },
    { label: `خێرایی ${clip.speed || 1}×`, Icon: IconPlay, onClick: cycleSpeed },
    { label: 'بسڕەوە', Icon: IconTrash, onClick: remove, danger: true },
  ]

  return (
    <div className="z-20 shrink-0 border-t border-white/10 bg-plum2/70 backdrop-blur lg:hidden">
      <div className="flex items-center gap-1.5 px-2.5 py-2">
        <span className="max-w-[110px] shrink-0 truncate text-[11px] font-bold text-white/70">{clip.name}</span>
        <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto">
          {actions.map(({ label, Icon, onClick, danger }) => (
            <button key={label} onClick={onClick} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${danger ? 'border-red-400/40 bg-red-500/10 text-red-200' : 'border-white/15 bg-white/5 text-white/85'}`}>
              <Icon className="h-3.5 w-3.5" />{label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
