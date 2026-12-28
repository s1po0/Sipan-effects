import { useRef } from 'react'
import { normalizeProject } from '../model/catalog'
import { useStudioStore } from '../store/useStudioStore'
import { IconBot, IconDownload, IconExport, IconFolder, IconKeyboard, IconMountain, IconRedo, IconReset, IconUndo, IconUpload } from './Icons'

export function TopBar() {
  const project = useStudioStore((s) => s.project)
  const past = useStudioStore((s) => s.past)
  const future = useStudioStore((s) => s.future)
  const undo = useStudioStore((s) => s.undo)
  const redo = useStudioStore((s) => s.redo)
  const updateProject = useStudioStore((s) => s.updateProject)
  const loadProject = useStudioStore((s) => s.loadProject)
  const resetDemo = useStudioStore((s) => s.resetDemo)
  const addMediaFiles = useStudioStore((s) => s.addMediaFiles)
  const setExportOpen = useStudioStore((s) => s.setExportOpen)
  const setProjectsOpen = useStudioStore((s) => s.setProjectsOpen)
  const setShortcutsOpen = useStudioStore((s) => s.setShortcutsOpen)
  const setMcpOpen = useStudioStore((s) => s.setMcpOpen)
  const notify = useStudioStore((s) => s.notify)
  const exportProgress = useStudioStore((s) => s.exportProgress)

  const mediaRef = useRef<HTMLInputElement>(null)
  const jsonRef = useRef<HTMLInputElement>(null)

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(useStudioStore.getState().project, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'sipan-project.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    notify('پڕۆژەکە وەک JSON داگیرسا — دەتوانیت بیدەیت بە agent لە ڕێگەی import_project')
  }

  const importJson = async (file: File) => {
    try {
      const text = await file.text()
      loadProject(normalizeProject(JSON.parse(text)), 'پڕۆژە هاوردەکرا')
    } catch {
      notify('فایلەکە پڕۆژەیەکی دروست نییە')
    }
  }

  return (
    <header className="z-30 flex shrink-0 items-center gap-1.5 border-b border-white/10 bg-plum/85 px-2 py-2 backdrop-blur sm:gap-2 sm:px-3">
      <div className="flex min-w-0 items-center gap-2">
        <span className="grad-bg grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white shadow-glow">
          <IconMountain className="h-5 w-5" />
        </span>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate text-[15px] font-black"><span className="grad-text">سیپان ئیفێکتس</span></h1>
          <p className="hidden truncate text-[10px] text-white/50 sm:block" dir="ltr">Sipan Effects · Kurdish Video Studio + MCP</p>
        </div>
      </div>

      <input
        value={project.name}
        onChange={(e) => updateProject((p) => { p.name = e.target.value })}
        className="mx-1 hidden min-w-0 max-w-[240px] flex-1 rounded-lg bg-transparent px-2 py-1.5 text-sm font-bold text-white/90 outline-none transition hover:bg-white/5 focus:bg-white/5 min-[480px]:block"
        title="ناوی پڕۆژە"
      />

      <div className="flex-1" />

      <button onClick={undo} disabled={!past.length} className="btn-icon hidden sm:grid" title="پاشەگەڕانەوە (Undo)"><IconUndo className="h-4 w-4" /></button>
      <button onClick={redo} disabled={!future.length} className="btn-icon hidden sm:grid" title="پێشەڕۆ (Redo)"><IconRedo className="h-4 w-4" /></button>

      <input ref={mediaRef} type="file" accept="video/*,image/*" multiple hidden
        onChange={(e) => { if (e.target.files) void addMediaFiles(e.target.files); e.target.value = '' }} />
      <input ref={jsonRef} type="file" accept="application/json,.json" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = '' }} />

      <button onClick={() => mediaRef.current?.click()} className="grad-bg flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold text-white shadow-glow transition active:scale-95">
        <IconUpload className="h-4 w-4" />
        <span className="hidden sm:inline">هێنانی میدیا</span><span className="sm:hidden">میدیا</span>
      </button>
      <button onClick={() => jsonRef.current?.click()} className="btn-icon hidden md:grid" title="هێنانی پڕۆژەی JSON"><IconDownload className="h-4 w-4 -scale-x-100" /></button>
      <button onClick={downloadJson} className="btn-icon hidden md:grid" title="داگیرساندنی پڕۆژە وەک JSON"><IconExport className="h-4 w-4" /></button>
      <button onClick={resetDemo} className="btn-icon hidden lg:grid" title="بارکردنی دیمۆی زاگرۆس"><IconReset className="h-4 w-4" /></button>
      <button onClick={() => setProjectsOpen(true)} className="btn-icon" title="پڕۆژەکانم — پاشەکەوت و بارکردن"><IconFolder className="h-4 w-4" /></button>
      <button onClick={() => setShortcutsOpen(true)} className="btn-icon hidden sm:grid" title="کورتبڕەکانی کیبۆرد"><IconKeyboard className="h-4 w-4" /></button>

      <button onClick={() => setMcpOpen(true)} className="relative flex shrink-0 items-center gap-1.5 rounded-xl border border-teal-300/40 bg-teal-400/10 px-2.5 py-2 text-xs font-extrabold text-teal-100 transition hover:bg-teal-400/20 active:scale-95 sm:px-3">
        <IconBot className="h-4 w-4" />
        <span className="hidden sm:inline">MCP</span><span className="hidden sm:inline">کۆنترۆڵی AI</span>
      </button>

      <button onClick={() => setExportOpen(true)} disabled={exportProgress !== null} className="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-black text-plum shadow transition hover:bg-amber-50 active:scale-95 disabled:opacity-50">
        {exportProgress !== null ? `هەناردە… ${Math.round(exportProgress * 100)}%` : 'هەناردەکردن'}
      </button>
    </header>
  )
}
