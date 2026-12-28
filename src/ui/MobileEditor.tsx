import { useEffect } from 'react'
import { PANEL_COMPONENTS, PANEL_TITLES } from './Panels'
import { MobileStage } from './MobileStage'
import { MobileTimeline } from './MobileTimeline'
import { McpPanel } from './McpPanel'
import { ExportModal, ProjectsModal } from './Modals'
import { useStudioStore, type PanelTab } from '../store/useStudioStore'
import { IconBot, IconCaption, IconCopy, IconDownload, IconFilm, IconFolder, IconGauge, IconHome, IconImage, IconMusic, IconPalette, IconPerson, IconPlus, IconScissors, IconSliders, IconSparkles, IconText, IconTrash } from './Icons'

// Bottom dock tabs (CapCut-style): icon + Kurdish label, mapped to the real panel tabs.
const TABS: { id: PanelTab; label: string; icon: typeof IconImage }[] = [
  { id: 'media', label: 'میدیا', icon: IconImage },
  { id: 'clip', label: 'دەستکاری', icon: IconFilm },
  { id: 'text', label: 'دەق', icon: IconText },
  { id: 'chars', label: 'کارەکتەر', icon: IconPerson },
  { id: 'captions', label: 'ژێرنووس', icon: IconCaption },
  { id: 'audio', label: 'دەنگ', icon: IconMusic },
  { id: 'fx', label: 'کاریگەری', icon: IconSparkles },
  { id: 'filter', label: 'فلتەر', icon: IconPalette },
  { id: 'adjust', label: 'ڕێکخستن', icon: IconSliders },
]

/**
 * The completely new phone editor screen (built from scratch):
 * slim top bar, big video stage, timeline, bottom-sheet panels,
 * and a CapCut-style bottom tab dock. Only shown below `lg`.
 */
export function MobileEditor({ onHome }: { onHome?: () => void }) {
  const sheetOpen = useStudioStore((s) => s.sheetOpen)
  const setSheetOpen = useStudioStore((s) => s.setSheetOpen)
  const tab = useStudioStore((s) => s.panel)
  const setPanel = useStudioStore((s) => s.setPanel)
  const selectedClipId = useStudioStore((s) => s.selectedClipId)
  const selectedTextId = useStudioStore((s) => s.selectedTextId)
  const selectedCaptionId = useStudioStore((s) => s.selectedCaptionId)
  const setProjectsOpen = useStudioStore((s) => s.setProjectsOpen)
  const setExportOpen = useStudioStore((s) => s.setExportOpen)
  const setMcpOpen = useStudioStore((s) => s.setMcpOpen)
  const saveCurrentToHistory = useStudioStore((s) => s.saveCurrentToHistory)

  // Leaving the project (home button or app backgrounded) keeps it in the
  // saved-projects history — never lost, never deleted.
  useEffect(() => {
    const onHide = () => { if (document.hidden) saveCurrentToHistory() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [saveCurrentToHistory])

  const openTab = (id: PanelTab) => {
    setPanel(id)
    setSheetOpen(true)
  }

  const Panel = PANEL_COMPONENTS[tab]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* top bar */}
      <header className="flex items-center gap-1.5 px-2 pb-1 pt-1.5">
        {onHome && (
          <button
            onClick={() => { saveCurrentToHistory(); onHome() }}
            className="grid h-9 w-9 place-items-center rounded-full text-white/85 transition active:bg-white/10 active:scale-90"
            title="پڕۆژەکان"
          >
            <IconHome className="h-[18px] w-[18px]" />
          </button>
        )}
        <button
          onClick={() => setProjectsOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-full text-white/85 transition active:bg-white/10 active:scale-90"
          title="پڕۆژەکانت"
        >
          <IconFolder className="h-[18px] w-[18px]" />
        </button>
        <button
          onClick={() => setExportOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-full text-white/85 transition active:bg-white/10 active:scale-90"
          title="هەناردەکردن"
        >
          <IconDownload className="h-[18px] w-[18px]" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="grad-text text-balance text-[15px] font-black leading-tight">سیپان ئیفێکتس</h1>
        </div>
        <button
          onClick={() => setMcpOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-full text-white/85 transition active:bg-white/10 active:scale-90"
          title="AI Agent (MCP)"
        >
          <IconBot className="h-[18px] w-[18px]" />
        </button>
        <button
          onClick={() => openTab('media')}
          className="grad-bg grid h-9 w-9 place-items-center rounded-full text-white shadow-glow transition active:scale-90"
          title="زیادکردنی میدیا"
        >
          <IconPlus className="h-[18px] w-[18px]" />
        </button>
      </header>

      {/* stage */}
      <MobileStage />

      {/* contextual toolbar for the selected item (replaces part of the dock area) */}
      {(selectedClipId || selectedTextId || selectedCaptionId) && !sheetOpen && <ClipToolbar />}

      {/* timeline */}
      <MobileTimeline />

      {/* bottom sheet with the active panel */}
      {sheetOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-label={PANEL_TITLES[tab]}>
          <button
            aria-label="داخستنی پانێڵ"
            onClick={() => setSheetOpen(false)}
            className="sheet-dim absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <div className="anim-sheet relative flex h-[48dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-[26px] border-t border-white/15 bg-ink/95 shadow-soft backdrop-blur-xl">
            <div className="flex shrink-0 flex-col items-center gap-1 pb-1 pt-2">
              <span className="h-1.5 w-10 rounded-full bg-white/25" />
              <span className="text-xs font-extrabold text-white/80">{PANEL_TITLES[tab]}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-5">
              <Panel />
            </div>
          </div>
        </div>
      )}

      {/* bottom tab dock */}
      <nav className="shrink-0 border-t border-white/10 bg-plum/80 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="ئامرازەکانی دەستکاری">
        <div className="no-scrollbar flex overflow-x-auto px-1.5 py-1.5">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = sheetOpen && tab === id
            return (
              <button
                key={id}
                onClick={() => (active ? setSheetOpen(false) : openTab(id))}
                className={`flex min-w-[48px] flex-1 flex-col items-center gap-0.5 rounded-2xl px-1 py-1 text-[10px] font-bold transition active:scale-95 ${active ? 'bg-white/10 text-neon' : 'text-white/60'}`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </button>
            )
          })}
        </div>
      </nav>

      {/* modals reused from the desktop shell (driven by store flags) */}
      <McpPanel />
      <ProjectsModal />
      <ExportModal />
    </div>
  )
}

/** Contextual toolbar shown when a clip/text/caption is selected. */
function ClipToolbar() {
  const project = useStudioStore((s) => s.project)
  const selectedClipId = useStudioStore((s) => s.selectedClipId)
  const selectedTextId = useStudioStore((s) => s.selectedTextId)
  const selectedCaptionId = useStudioStore((s) => s.selectedCaptionId)
  const time = useStudioStore((s) => s.time)
  const updateProject = useStudioStore((s) => s.updateProject)
  const notify = useStudioStore((s) => s.notify)
  const selectClip = useStudioStore((s) => s.selectClip)
  const selectText = useStudioStore((s) => s.selectText)
  const selectCaption = useStudioStore((s) => s.selectCaption)

  const clip = project.clips.find((c) => c.id === selectedClipId) ?? null
  const tOverlay = project.texts.find((t) => t.id === selectedTextId) ?? null
  const caption = project.captions.find((c) => c.id === selectedCaptionId) ?? null

  const splitClipAtPlayhead = () => {
    if (!clip) return
    if (time <= clip.start + 0.15 || time >= clip.start + clip.duration - 0.15) {
      notify('کاتی پەخش لەناو ئەم کلێپەدا نییە')
      return
    }
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      if (!c) return
      const at = time - c.start
      const second = { ...c, id: `clip-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, name: `${c.name} (بەش ٢)`, start: time, duration: c.duration - at, trimStart: c.trimStart + at * c.speed, transition: 'none' as typeof c.transition, keyframes: [] }
      c.duration = at
      c.trimEnd = c.trimStart + at * c.speed
      c.keyframes = c.keyframes.filter((k) => k.time < time)
      p.clips.splice(p.clips.findIndex((x) => x.id === c.id) + 1, 0, second)
      p.clips.sort((a, b) => a.start - b.start)
    }, 'کلێپەکە دابەشکرا')
  }

  const duplicate = () => {
    if (clip) {
      updateProject((p) => {
        const c = p.clips.find((x) => x.id === clip.id)
        if (!c) return
        p.clips.push({ ...c, id: `clip-${Date.now().toString(36)}x`, name: `${c.name} (کۆپی)`, start: c.start + c.duration + 0.25 })
        p.clips.sort((a, b) => a.start - b.start)
      }, 'کلێپەکە کۆپی کرا')
    } else if (tOverlay) {
      updateProject((p) => {
        const t = p.texts.find((x) => x.id === tOverlay.id)
        if (!t) return
        p.texts.push({ ...t, id: `txt-${Date.now().toString(36)}x`, start: t.start + t.duration + 0.25 })
      }, 'دەقەکە کۆپی کرا')
    } else if (caption) {
      updateProject((p) => {
        const c = p.captions.find((x) => x.id === caption.id)
        if (!c) return
        const len = c.end - c.start
        p.captions.push({ ...c, id: `cap-${Date.now().toString(36)}x`, start: c.end + 0.25, end: c.end + 0.25 + len })
        p.captions.sort((a, b) => a.start - b.start)
      }, 'ژێرنووسەکە کۆپی کرا')
    }
  }

  const cycleSpeed = () => {
    if (!clip) return
    const speeds = [0.5, 1, 1.5, 2, 3, 4]
    const next = speeds[(speeds.indexOf(clip.speed) + 1) % speeds.length] ?? 1
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      if (!c) return
      c.speed = next
      c.trimEnd = c.trimStart + c.duration * next
    }, `خێرایی: ${next}×`)
  }

  const remove = () => {
    if (clip) {
      updateProject((p) => { p.clips = p.clips.filter((c) => c.id !== clip.id) }, 'کلێپەکە سڕایەوە')
      selectClip(null)
    } else if (tOverlay) {
      updateProject((p) => { p.texts = p.texts.filter((t) => t.id !== tOverlay.id) }, 'دەقەکە سڕایەوە')
      selectText(null)
    } else if (caption) {
      updateProject((p) => { p.captions = p.captions.filter((c) => c.id !== caption.id) }, 'ژێرنووسەکە سڕایەوە')
      selectCaption(null)
    }
  }

  const actions: { label: string; icon: typeof IconGauge; onClick: () => void; danger?: boolean }[] = clip
    ? [
        { label: 'دابەش', icon: IconScissors, onClick: splitClipAtPlayhead },
        { label: 'کۆپی', icon: IconCopy, onClick: duplicate },
        { label: 'خێرایی', icon: IconGauge, onClick: cycleSpeed },
        { label: 'بسڕەوە', icon: IconTrash, onClick: remove, danger: true },
      ]
    : [
        { label: 'کۆپی', icon: IconCopy, onClick: duplicate },
        { label: 'بسڕەوە', icon: IconTrash, onClick: remove, danger: true },
      ]

  return (
    <div className="shrink-0 border-t border-white/10 bg-plum/85 px-3 pb-1 pt-1.5 backdrop-blur">
      <div className="mx-auto flex max-w-[480px] items-center justify-between gap-1">
        {actions.map(({ label, icon: Icon, onClick, danger }) => (
          <button
            key={label}
            onClick={onClick}
            className={`flex flex-col items-center gap-0.5 rounded-2xl px-2 py-1 text-[10px] font-bold transition active:scale-95 ${danger ? 'text-rose-300' : 'text-white/85'}`}
          >
            <Icon className="h-5 w-5" />
            {label}
          </button>
        ))}
        <span className="min-w-0 flex-1 truncate px-1 text-center text-[11px] font-bold text-white/45">
          {clip ? clip.name : tOverlay ? tOverlay.content.slice(0, 28) : caption ? caption.text.slice(0, 28) : ''}
        </span>
      </div>
    </div>
  )
}
