import { useEffect, useState } from 'react'
import { useStudioStore } from './store/useStudioStore'
import { TopBar } from './ui/TopBar'
import { Preview } from './ui/Preview'
import { Timeline } from './ui/Timeline'
import { Panels } from './ui/Panels'
import { MobileEditor } from './ui/MobileEditor'
import { MobileHome } from './ui/MobileHome'
import { McpPanel } from './ui/McpPanel'
import { ExportModal, ProjectsModal, ShortcutsModal } from './ui/Modals'
import { IconCheck } from './ui/Icons'
import { initSyncEngine } from './mcp/sync'

export default function App() {
  const toast = useStudioStore((s) => s.toast)
  const addMediaFiles = useStudioStore((s) => s.addMediaFiles)
  const notify = useStudioStore((s) => s.notify)

  // Phone (<lg) gets the purpose-built MobileEditor; desktop keeps the
  // classic shell. Only one stage mounts at a time (no double RAF loops).
  const [isDesktop, setIsDesktop] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches,
  )
  const [mobileScreen, setMobileScreen] = useState<'home' | 'editor'>('home')
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Drag & drop media anywhere in the studio.
  useEffect(() => {
    const prevent = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      if (e.dataTransfer?.files?.length) void addMediaFiles(e.dataTransfer.files)
    }
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', drop)
    }
  }, [addMediaFiles])

  // Cloud MCP sync engine: debounced push of every edit + live pull of
  // agent changes (guarded so local edits are never overwritten).
  useEffect(() => { initSyncEngine() }, [])

  // Keyboard shortcuts (OpenCut-style): Space, J/K/L shuttle, frame step,
  // markers, undo/redo, quick save, delete selection, zoom. Ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      const typing = !!el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if (typing) {
        if (e.key === 'Escape') el?.blur()
        return
      }
      const s = useStudioStore.getState()
      const key = e.key
      const mod = e.ctrlKey || e.metaKey
      const lower = key.length === 1 ? key.toLowerCase() : key

      if (mod && lower === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo(); else s.undo()
        return
      }
      if (mod && lower === 'y') { e.preventDefault(); s.redo(); return }
      if (mod && lower === 's') { e.preventDefault(); s.saveProjectSnapshot(); return }
      if (key === 'Escape') {
        s.setMcpOpen(false); s.setProjectsOpen(false); s.setShortcutsOpen(false); s.setExportOpen(false)
        return
      }
      if (mod || e.altKey) return

      const fps = Math.max(1, s.project.fps)
      const frameStep = (dir: 1 | -1) => { s.setPlaying(false); s.setRate(1); s.setTime(s.time + dir / fps) }
      switch (key) {
        case 'Space': {
          e.preventDefault()
          if (s.playing) s.setPlaying(false)
          else {
            if (!s.project.clips.length) { notify('سەرەتا کلێپێک زیاد بکە'); return }
            s.setRate(1); s.setPlaying(true)
          }
          return
        }
        case 'ArrowLeft':
          e.preventDefault(); s.setPlaying(false); s.setRate(1)
          s.setTime(s.time - (e.shiftKey ? 1 : 1 / fps)); return
        case 'ArrowRight':
          e.preventDefault(); s.setPlaying(false); s.setRate(1)
          s.setTime(s.time + (e.shiftKey ? 1 : 1 / fps)); return
        case 'Home': e.preventDefault(); s.setPlaying(false); s.setTime(0); return
        case 'End': e.preventDefault(); s.setPlaying(false); s.setTime(Number.MAX_SAFE_INTEGER); return
        case ',': frameStep(-1); return
        case '.': frameStep(1); return
        case '+': case '=': s.setZoomPps(s.zoomPps * 1.25); return
        case '-': case '_': s.setZoomPps(s.zoomPps / 1.25); return
        case 'Delete': case 'Backspace': {
          e.preventDefault()
          const p = s.project
          if (s.panel === 'text' && s.selectedTextId && p.texts.some((t) => t.id === s.selectedTextId)) {
            const id = s.selectedTextId
            s.updateProject((draft) => { draft.texts = draft.texts.filter((t) => t.id !== id) }, 'دەقەکە سڕایەوە')
            useStudioStore.setState({ selectedTextId: null })
          } else if (s.panel === 'captions' && s.selectedCaptionId && p.captions.some((c) => c.id === s.selectedCaptionId)) {
            const id = s.selectedCaptionId
            s.updateProject((draft) => { draft.captions = draft.captions.filter((c) => c.id !== id) }, 'ژێرنووسەکە سڕایەوە')
            useStudioStore.setState({ selectedCaptionId: null })
          } else if (s.selectedClipId && p.clips.some((c) => c.id === s.selectedClipId)) {
            const id = s.selectedClipId
            s.updateProject((draft) => { draft.clips = draft.clips.filter((c) => c.id !== id) }, 'کلێپەکە سڕایەوە')
            useStudioStore.setState({ selectedClipId: null, selectedKeyframeId: null })
          }
          return
        }
      }
      if (lower === 'j') {
        const nr = s.rate >= 0 ? -1 : Math.max(-2, s.rate - 1)
        s.setRate(nr); s.setPlaying(true)
      } else if (lower === 'k') {
        s.setPlaying(false); s.setRate(1)
      } else if (lower === 'l') {
        const nr = s.rate <= 0 ? 1 : Math.min(2, s.rate + 1)
        s.setRate(nr); s.setPlaying(true)
      } else if (lower === 'm') {
        s.updateProject((draft) => {
          draft.markers.push({ id: `marker-${Date.now().toString(36)}`, time: Math.round(s.time * 10) / 10, label: `مارکەر ${draft.markers.length + 1}`, color: '#f5c542' })
          draft.markers.sort((a, b) => a.time - b.time)
        }, 'مارکەر زیادکرا ◆')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [notify])

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-ink" dir="rtl">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(255,77,141,.16),transparent_65%)]" />
      {isDesktop ? (
        <>
          <TopBar />
          <main className="relative z-10 flex min-h-0 flex-1 flex-row">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <Preview />
              <Timeline />
            </div>
            <Panels />
          </main>
          <McpPanel />
          <ProjectsModal />
          <ShortcutsModal />
          <ExportModal />
        </>
      ) : (
        <main className="relative z-10 flex min-h-0 flex-1 flex-col">
          {mobileScreen === 'home' ? (
            <MobileHome onEnterEditor={() => setMobileScreen('editor')} />
          ) : (
            <MobileEditor onHome={() => setMobileScreen('home')} />
          )}
        </main>
      )}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/15 bg-plum2/95 px-4 py-2.5 text-sm font-bold shadow-soft backdrop-blur">
          <span className="grad-bg grid h-6 w-6 place-items-center rounded-full text-white"><IconCheck className="h-3.5 w-3.5" /></span>
          {toast}
        </div>
      )}
    </div>
  )
}
