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
      <button onClick={() => setProjectsOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/85 transition hover:bg-white/10 active:bg-white/15 active:scale-95 disabled:pointer-events-none disabled:opacity-30" title="پڕۆژەکانم"><IconFolder className="h-5 w-5" /></button>
      <button onClick={undo} disabled={!past.length} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/85 transition hover:bg-white/10 active:bg-white/15 active:scale-95 disabled:pointer-events-none disabled:opacity-30" title="پاشەگەڕانەوە"><IconUndo className="h-5 w-5" /></button>
      <button onClick={redo} disabled={!future.length} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/85 transition hover:bg-white/10 active:bg-white/15 active:scale-95 disabled:pointer-events-none disabled:opacity-30" title="پێشەڕۆ"><IconRedo className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1 px-1 text-center leading-tight">
        <p className="truncate text-[13px] font-extrabold text-white/85">{project.name}</p>
        <p className="text-[9px] font-bold text-white/35">سیپان ئیفێکتس</p>
      </div>
      <button onClick={() => setMcpOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-teal-200 transition hover:bg-teal-400/15 active:scale-95" title="MCP — کۆنترۆڵی AI">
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

  const hasSelection = useStudioStore((s) => !!s.selectedClipId || !!s.selectedTextId || !!s.selectedCaptionId)

  const onTool = (id: DockTool) => {
    if (id === 'mcp') { setMcpOpen(true); return }
    if (sheetOpen && panel === id) setSheetOpen(false)
    else { setPanel(id); setSheetOpen(true) }
  }

  // While something is selected the dock swaps to its contextual bar (ClipQuickBar).
  if (hasSelection) return null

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

/** CapCut-style contextual toolbar: replaces the dock while a clip/text/caption is selected (mobile only). */
export function ClipQuickBar() {
  const project = useStudioStore((s) => s.project)
  const selectedClipId = useStudioStore((s) => s.selectedClipId)
  const selectedTextId = useStudioStore((s) => s.selectedTextId)
  const selectedCaptionId = useStudioStore((s) => s.selectedCaptionId)
  const time = useStudioStore((s) => s.time)
  const updateProject = useStudioStore((s) => s.updateProject)
  const setPanel = useStudioStore((s) => s.setPanel)
  const setSheetOpen = useStudioStore((s) => s.setSheetOpen)
  const notify = useStudioStore((s) => s.notify)

  const clip = project.clips.find((c) => c.id === selectedClipId) || null
  const text = project.texts.find((t) => t.id === selectedTextId) || null
  const caption = project.captions.find((c) => c.id === selectedCaptionId) || null
  if (!clip && !text && !caption) return null

  type Act = { label: string; Icon: (p: { className?: string }) => JSX.Element; onClick: () => void; danger?: boolean }
  const clearSel = () => useStudioStore.setState({ selectedClipId: null, selectedTextId: null, selectedCaptionId: null, selectedKeyframeId: null })
  const actions: Act[] = []
  let name = ''

  if (clip) {
    name = clip.name
    const c = clip
    actions.push(
      { label: 'دەستکاری', Icon: IconFilm, onClick: () => { buzz(); setPanel('clip'); setSheetOpen(true) } },
      {
        label: 'دابەش', Icon: IconScissors, onClick: () => {
          buzz()
          if (time <= c.start + 0.15 || time >= c.start + c.duration - 0.15) { notify('کاتی پەخش لەناو کلێپەکەدا نییە — پێشتر ڕەوان بکە'); return }
          updateProject((p) => {
            const cc = p.clips.find((x) => x.id === c.id)
            if (!cc) return
            const at = time - cc.start
            const second: Clip = {
              ...cc, id: uid('clip'), name: `${cc.name} (بەش ٢)`, start: time,
              duration: cc.duration - at, trimStart: cc.trimStart + at * cc.speed,
              transition: 'fade', keyframes: [],
            }
            cc.duration = at
            cc.trimEnd = cc.trimStart + at * cc.speed
            cc.keyframes = cc.keyframes.filter((k) => k.time < time)
            p.clips.splice(p.clips.findIndex((x) => x.id === cc.id) + 1, 0, second)
          }, 'کلێپەکە دابەشکرا')
        },
      },
      {
        label: 'کۆپی', Icon: IconCopy, onClick: () => {
          buzz()
          updateProject((p) => {
            const cc = p.clips.find((x) => x.id === c.id)
            if (!cc) return
            p.clips.push({
              ...cc, id: uid('clip'), name: `${cc.name} (کۆپی)`,
              start: cc.start + cc.duration + 0.01,
              keyframes: cc.keyframes.map((k) => ({ ...k, id: uid('kf') })),
            })
            p.clips.sort((a, b) => a.start - b.start)
          }, 'کلێپەکە کۆپی کرا')
        },
      },
      {
        label: `خێرایی ${c.speed || 1}×`, Icon: IconPlay, onClick: () => {
          buzz()
          const speeds = [0.5, 1, 1.5, 2]
          const next = speeds[(speeds.indexOf(c.speed || 1) + 1) % speeds.length] ?? 1
          updateProject((p) => { const cc = p.clips.find((x) => x.id === c.id); if (cc) cc.speed = next }, `خێرایی کلێپ: ${next}×`)
        },
      },
      {
        label: 'بسڕەوە', Icon: IconTrash, danger: true, onClick: () => {
          buzz()
          updateProject((p) => { p.clips = p.clips.filter((x) => x.id !== c.id) }, 'کلێپەکە سڕایەوە')
          clearSel()
        },
      },
    )
  } else if (text) {
    name = text.content
    const t = text
    actions.push(
      { label: 'دەستکاری', Icon: IconText, onClick: () => { buzz(); setPanel('text'); setSheetOpen(true) } },
      {
        label: 'کۆپی', Icon: IconCopy, onClick: () => {
          buzz()
          updateProject((p) => {
            const src = p.texts.find((x) => x.id === t.id)
            if (!src) return
            p.texts.push({ ...src, id: uid('text'), start: src.start + src.duration + 0.01 })
          }, 'دەقەکە کۆپی کرا')
        },
      },
      {
        label: 'بسڕەوە', Icon: IconTrash, danger: true, onClick: () => {
          buzz()
          updateProject((p) => { p.texts = p.texts.filter((x) => x.id !== t.id) }, 'دەقەکە سڕایەوە')
          clearSel()
        },
      },
    )
  } else if (caption) {
    name = caption.text
    const cp = caption
    actions.push(
      { label: 'دەستکاری', Icon: IconCaption, onClick: () => { buzz(); setPanel('captions'); setSheetOpen(true) } },
      {
        label: 'بسڕەوە', Icon: IconTrash, danger: true, onClick: () => {
          buzz()
          updateProject((p) => { p.captions = p.captions.filter((x) => x.id !== cp.id) }, 'ژێرنووسەکە سڕایەوە')
          clearSel()
        },
      },
    )
  }

  return (
    <div className="z-20 shrink-0 border-t border-white/10 bg-plum2/80 backdrop-blur lg:hidden">
      <div className="flex items-stretch gap-1.5 px-2.5 py-2">
        <div className="flex w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 overflow-hidden">
          <span className="w-full truncate text-center text-[11px] font-extrabold leading-tight text-white/85">{name}</span>
          <span className="text-[9px] font-bold text-white/40">هەڵبژێردراوە</span>
        </div>
        <div className="no-scrollbar flex flex-1 items-stretch gap-0.5 overflow-x-auto">
          {actions.map(({ label, Icon, onClick, danger }) => (
            <button key={label} onClick={onClick} className="flex w-[60px] shrink-0 flex-col items-center gap-1 rounded-2xl py-1 transition active:scale-95">
              <span className={`grid h-8 w-12 place-items-center rounded-full ${danger ? 'bg-red-500/15 text-red-300' : 'text-white/75'}`}>
                <Icon className="h-[20px] w-[20px]" />
              </span>
              <span className={`whitespace-nowrap text-[10px] font-bold leading-none ${danger ? 'text-red-300' : 'text-white/60'}`}>{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
