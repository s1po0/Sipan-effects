import { useState } from 'react'
import { projectDuration } from '../model/catalog'
import { useStudioStore } from '../store/useStudioStore'
import { IconClose, IconExport, IconFolder, IconKeyboard, IconPlus, IconTrash } from './Icons'

const Overlay = (props: { onClose: () => void; children: React.ReactNode; labelledBy: string }) => (
  <div className="fixed inset-0 z-[70] flex items-center justify-center p-3" dir="rtl" role="dialog" aria-labelledby={props.labelledBy}>
    <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={props.onClose} />
    <div className="panel relative max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl p-4 shadow-soft">
      {props.children}
    </div>
  </div>
)

const fmtDate = (iso: string) => {
  try { return new Date(iso).toLocaleString('ckb-IQ-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }) }
  catch { return iso.slice(0, 16).replace('T', ' ') }
}

export function ProjectsModal() {
  const open = useStudioStore((s) => s.projectsOpen)
  const setOpen = useStudioStore((s) => s.setProjectsOpen)
  const savedProjects = useStudioStore((s) => s.savedProjects)
  const project = useStudioStore((s) => s.project)
  const saveProjectSnapshot = useStudioStore((s) => s.saveProjectSnapshot)
  const loadSavedProject = useStudioStore((s) => s.loadSavedProject)
  const deleteSavedProject = useStudioStore((s) => s.deleteSavedProject)
  const newBlankProject = useStudioStore((s) => s.newBlankProject)
  const resetDemo = useStudioStore((s) => s.resetDemo)
  const [name, setName] = useState('')
  if (!open) return null

  return (
    <Overlay labelledBy="projects-title" onClose={() => setOpen(false)}>
      <header className="mb-3 flex items-center gap-2">
        <span className="grad-bg grid h-9 w-9 place-items-center rounded-xl text-white"><IconFolder className="h-5 w-5" /></span>
        <h2 id="projects-title" className="flex-1 text-base font-black">پڕۆژەکانم</h2>
        <button onClick={() => setOpen(false)} className="btn-icon" title="داخستن"><IconClose className="h-4 w-4" /></button>
      </header>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <button onClick={() => { newBlankProject(); setOpen(false) }} className="grad-bg flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-bold text-white active:scale-95">
          <IconPlus className="h-4 w-4" /> پڕۆژەی نوێی بەتاڵ
        </button>
        <button onClick={() => { resetDemo(); setOpen(false) }} className="rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-bold active:scale-95">
          دیمۆی زاگرۆس
        </button>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); saveProjectSnapshot(name); setName('') }} className="mb-3 flex gap-1.5">
        <input value={name} onChange={(e) => setName(e.target.value)} className="field min-w-0 flex-1" placeholder={`پاشەکەوتکردنی ئێستا («${project.name}»)`} />
        <button type="submit" className="shrink-0 rounded-xl bg-white px-3 text-xs font-black text-plum active:scale-95">پاشەکەوت</button>
      </form>

      <div className="space-y-2">
        {savedProjects.map((sp) => (
          <div key={sp.id} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[.04] px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold">{sp.name}</p>
              <p className="truncate text-[11px] text-white/50">
                {fmtDate(sp.savedAt)} · {sp.project.clips.length} کلێپ · {sp.project.texts.length} دەق · {Math.round(projectDuration(sp.project))} چرکە
              </p>
            </div>
            <button onClick={() => loadSavedProject(sp.id)} className="chip shrink-0">کردنەوە</button>
            <button onClick={() => deleteSavedProject(sp.id)} className="btn-icon shrink-0 !h-8 !w-8 text-red-300" title="سڕینەوە"><IconTrash className="h-4 w-4" /></button>
          </div>
        ))}
        {savedProjects.length === 0 && (
          <p className="rounded-xl bg-white/5 p-3 text-center text-xs leading-relaxed text-white/55">
            هێشتا هیچ پڕۆژەیەکی پاشەکەوتکراو نییە لەم ئامێرەدا. پڕۆژەی ئێستات پاشەکەوت بکە بۆ گەڕانەوە بۆی لە هەر کاتێکدا.
          </p>
        )}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-white/40">
        پاشەکەوتەکان لەم وێبگەڕەدا دەمێننەوە (localStorage). لەگەڵ MCPـیش agent دەتوانێت snapshot دروست بکات (`save_snapshot`).
      </p>
    </Overlay>
  )
}

const SHORTCUTS: [string, string][] = [
  ['Space', 'پەخش / پشوودان'],
  ['J / K / L', 'خێرایی: J دواوە · K پشوودان · L پێشەوە (دووبارە = خێراتر)'],
  [',  .', 'فریمێک بۆ دواوە / پێشەوە'],
  ['← →', 'فریمێک · بە Shift: ١ چرکە'],
  ['Home / End', 'سەرەتا / کۆتایی پڕۆژە'],
  ['M', 'زیادکردنی مارکەر لە کاتی پەخش'],
  ['Ctrl + Z', 'پاشەگەڕانەوە (Undo)'],
  ['Ctrl + Shift + Z / Ctrl + Y', 'پێشەڕۆ (Redo)'],
  ['Ctrl + S', 'پاشەکەوتکردنی خێرای پڕۆژە'],
  ['Delete', 'سڕینەوەی کلێپ / دەق / ژێرنووسی هەڵبژێردراو'],
  ['+  −', 'زۆومکردنی هێڵی کاتی'],
  ['Esc', 'داخستنی پانێڵ و مۆداڵەکان'],
  ['ڕابکێشە', 'جووڵاندنی کلێپ/دەق/ژێرنووس لە هێڵی کاتیدا (بە چەسپاندنەوە)'],
  ['کلیک لە هێڵی کیفریم', 'زیادکردنی کیفریم لە کاتی پەخش بۆ کلێپی هەڵبژێردراو'],
]

export function ShortcutsModal() {
  const open = useStudioStore((s) => s.shortcutsOpen)
  const setOpen = useStudioStore((s) => s.setShortcutsOpen)
  if (!open) return null
  return (
    <Overlay labelledBy="shortcuts-title" onClose={() => setOpen(false)}>
      <header className="mb-3 flex items-center gap-2">
        <span className="grad-bg grid h-9 w-9 place-items-center rounded-xl text-white"><IconKeyboard className="h-5 w-5" /></span>
        <h2 id="shortcuts-title" className="flex-1 text-base font-black">کورتبڕەکانی کیبۆرد</h2>
        <button onClick={() => setOpen(false)} className="btn-icon" title="داخستن"><IconClose className="h-4 w-4" /></button>
      </header>
      <div className="space-y-1.5">
        {SHORTCUTS.map(([key, desc]) => (
          <div key={key} className="flex items-center gap-3 rounded-xl border border-white/[.07] bg-white/[.03] px-3 py-2">
            <kbd className="shrink-0 rounded-lg border border-white/15 bg-black/50 px-2 py-1 font-mono text-[11px] font-bold text-amber-100" dir="ltr">{key}</kbd>
            <span className="text-xs leading-relaxed text-white/80">{desc}</span>
          </div>
        ))}
      </div>
    </Overlay>
  )
}

export function ExportModal() {
  const open = useStudioStore((s) => s.exportOpen)
  const setOpen = useStudioStore((s) => s.setExportOpen)
  const project = useStudioStore((s) => s.project)
  const settings = useStudioStore((s) => s.exportSettings)
  const setSettings = useStudioStore((s) => s.setExportSettings)
  const requestExport = useStudioStore((s) => s.requestExport)
  if (!open) return null

  const capW = settings.resolution === '720p' ? 1280 : 1920
  const outW = Math.min(capW, Math.max(320, project.width))
  const outH = Math.round((outW * project.height) / project.width)
  const dur = projectDuration(project)

  return (
    <Overlay labelledBy="export-title" onClose={() => setOpen(false)}>
      <header className="mb-3 flex items-center gap-2">
        <span className="grad-bg grid h-9 w-9 place-items-center rounded-xl text-white"><IconExport className="h-5 w-5" /></span>
        <h2 id="export-title" className="flex-1 text-base font-black">هەناردەکردنی ڤیدیۆ</h2>
        <button onClick={() => setOpen(false)} className="btn-icon" title="داخستن"><IconClose className="h-4 w-4" /></button>
      </header>

      <dl className="mb-3 space-y-1 rounded-2xl border border-white/10 bg-white/[.03] p-3 text-xs text-white/70">
        <div className="flex justify-between"><dt>پڕۆژە</dt><dd className="font-bold text-white">{project.name}</dd></div>
        <div className="flex justify-between"><dt>ماوە</dt><dd className="font-mono" dir="ltr">{dur.toFixed(1)}s</dd></div>
        <div className="flex justify-between"><dt>کلێپ / دەق / ژێرنووس</dt><dd className="font-mono" dir="ltr">{project.clips.length} / {project.texts.length} / {project.captions.length}</dd></div>
        <div className="flex justify-between"><dt>دەرچوون</dt><dd className="font-mono" dir="ltr">{outW}×{outH} · {project.fps}fps</dd></div>
      </dl>

      <p className="mb-1.5 text-xs font-extrabold">قەبارەی دەرچوون:</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {([['720p', '720p (1280px)'], ['1080p', '1080p (1920px)'], ['source', 'قەبارەی سەرچاوە']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setSettings({ resolution: id })} className={`chip ${settings.resolution === id ? 'chip-on' : ''}`} dir="ltr">{label}</button>
        ))}
      </div>

      <div className="mb-3 space-y-1.5">
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[.03] px-3 py-2.5 text-xs font-bold">
          دەقەکان لەسەر ڤیدیۆکە بسوتێنرێن (Burn-in)
          <input type="checkbox" checked={settings.burnTexts} onChange={(e) => setSettings({ burnTexts: e.target.checked })} className="h-5 w-5" />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[.03] px-3 py-2.5 text-xs font-bold">
          ژێرنووسەکان بسوتێنرێن
          <input type="checkbox" checked={settings.burnCaptions} onChange={(e) => setSettings({ burnCaptions: e.target.checked })} className="h-5 w-5" />
        </label>
      </div>

      <p className="mb-3 text-[11px] leading-relaxed text-white/50">
        فۆرمات بەپێی وێبگەڕەکەت دەبێت (mp4 لە Chrome، webm لە زۆربەیاندا). تۆمارکردن بە کاتی ڕاستەقینەیە — ماوەکەی ڤیدیۆکە چاوەڕێ بکە.
      </p>

      <div className="flex gap-2">
        <button onClick={() => setOpen(false)} className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-bold active:scale-95">لابردن</button>
        <button onClick={() => { setOpen(false); requestExport() }} className="grad-bg flex flex-[2] items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-black text-white shadow-glow active:scale-95">
          <IconExport className="h-4 w-4" /> دەستپێکردنی هەناردەکردن
        </button>
      </div>
    </Overlay>
  )
}
