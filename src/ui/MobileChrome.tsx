import { useRef } from 'react'
import { useStudioStore, type PanelTab } from '../store/useStudioStore'
import { PANEL_COMPONENTS, PANEL_TITLES } from './Panels'
import {
  IconBot, IconCaption, IconClose, IconExport, IconFilm, IconFilter, IconFolder,
  IconGrid, IconMusic, IconPalette, IconRedo, IconSparkles, IconText, IconUndo,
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
