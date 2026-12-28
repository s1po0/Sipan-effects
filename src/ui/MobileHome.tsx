import { projectDuration } from '../model/catalog'
import { useStudioStore } from '../store/useStudioStore'
import { McpPanel } from './McpPanel'
import { IconBot, IconFilm, IconFolder, IconMountain, IconPlay, IconPlus, IconSave, IconTrash } from './Icons'

const fmtDate = (iso: string) => {
  try { return new Date(iso).toLocaleString('ckb-IQ-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }) }
  catch { return iso.slice(0, 16).replace('T', ' ') }
}

/**
 * Phone home screen (shown first on mobile): pick up the current project,
 * start a new one, open the Zagros demo, or reopen a saved project.
 * Only shown below `lg`.
 */
export function MobileHome({ onEnterEditor }: { onEnterEditor: () => void }) {
  const project = useStudioStore((s) => s.project)
  const savedProjects = useStudioStore((s) => s.savedProjects)
  const newBlankProject = useStudioStore((s) => s.newBlankProject)
  const resetDemo = useStudioStore((s) => s.resetDemo)
  const loadSavedProject = useStudioStore((s) => s.loadSavedProject)
  const deleteSavedProject = useStudioStore((s) => s.deleteSavedProject)
  const saveProjectSnapshot = useStudioStore((s) => s.saveProjectSnapshot)
  const setMcpOpen = useStudioStore((s) => s.setMcpOpen)

  const duration = Math.round(projectDuration(project))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-[480px] px-4 pb-6 pt-5">
        <header className="text-center">
          <h1 className="grad-text text-balance text-[26px] font-black leading-tight">سیپان ئیفێکتس</h1>
          <p className="mt-1 text-xs font-bold text-white/55">ستۆدیۆی ڤیدیۆی کوردی — سەرەتا پڕۆژەیەک هەڵبژێرە یان دروست بکە</p>
        </header>

        {/* continue current project */}
        <button
          onClick={onEnterEditor}
          className="grad-bg mt-5 flex w-full items-center gap-3 rounded-[22px] p-4 text-right text-white shadow-glow transition active:scale-[.98]"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-black/25">
            <IconPlay className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-black">{project.name}</span>
            <span className="block text-[11px] font-bold text-white/75">
              بەردەوامبوون لە دەستکاری · {project.clips.length} کلێپ · {duration} چرکە
            </span>
          </span>
        </button>

        {/* new / demo */}
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            onClick={() => { newBlankProject(); onEnterEditor() }}
            className="flex flex-col items-center gap-1.5 rounded-[22px] border border-white/15 bg-white/[.05] px-3 py-4 text-sm font-extrabold text-white transition active:scale-[.97]"
          >
            <IconPlus className="h-6 w-6 text-neon" />
            پڕۆژەی نوێ
            <span className="text-[11px] font-semibold text-white/50">دەستپێکە بە کۆلێکی بەتاڵ</span>
          </button>
          <button
            onClick={() => { resetDemo(); onEnterEditor() }}
            className="flex flex-col items-center gap-1.5 rounded-[22px] border border-white/15 bg-white/[.05] px-3 py-4 text-sm font-extrabold text-white transition active:scale-[.97]"
          >
            <IconMountain className="h-6 w-6 text-amber-300" />
            دیمۆی زاگرۆس
            <span className="text-[11px] font-semibold text-white/50">نموونەی ئامادە بۆ تاقیکردنەوە</span>
          </button>
        </div>

        {/* save current */}
        <button
          onClick={() => saveProjectSnapshot()}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[.04] px-3 py-3 text-[13px] font-extrabold text-white/90 transition active:scale-[.98]"
        >
          <IconSave className="h-[18px] w-[18px] text-teal-300" />
          پاشەکەوتکردنی پڕۆژەی ئێستا («{project.name}»)
        </button>

        {/* saved projects */}
        <section className="mt-6">
          <h2 className="flex items-center gap-1.5 text-sm font-black text-white/85">
            <IconFolder className="h-4 w-4 text-neon" /> پڕۆژەکانی من
          </h2>
          <div className="mt-2.5 space-y-2">
            {savedProjects.map((sp) => (
              <div key={sp.id} className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[.04] px-3 py-2.5">
                <button
                  onClick={() => { loadSavedProject(sp.id); onEnterEditor() }}
                  className="min-w-0 flex-1 text-right active:opacity-70"
                >
                  <span className="flex items-center gap-1.5 truncate text-sm font-extrabold text-white">
                    <IconFilm className="h-4 w-4 shrink-0 text-white/50" />
                    <span className="truncate">{sp.name}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-white/50">
                    {fmtDate(sp.savedAt)} · {sp.project.clips.length} کلێپ · {Math.round(projectDuration(sp.project))} چرکە
                  </span>
                </button>
                <button onClick={() => deleteSavedProject(sp.id)} className="btn-icon shrink-0 !h-8 !w-8 text-red-300" title="سڕینەوە">
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
            ))}
            {savedProjects.length === 0 && (
              <p className="rounded-2xl bg-white/[.04] p-3.5 text-center text-xs leading-relaxed text-white/55">
                هێشتا هیچ پڕۆژەیەکی پاشەکەوتکراو نییە. لە سەرەوە پڕۆژەی ئێستا پاشەکەوت بکە، یان پڕۆژەیەکی نوێ دروست بکە و لەناو دەستکارییەکەدا پاشەکەوت بکە بۆ ئەوەی لێرە دەربکەوێت.
              </p>
            )}
          </div>
        </section>

        {/* MCP entry */}
        <button
          onClick={() => setMcpOpen(true)}
          className="mt-6 flex w-full items-center gap-3 rounded-[22px] border border-teal-300/20 bg-teal-400/[.06] p-4 text-right transition active:scale-[.98]"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-teal-400/15 text-teal-300">
            <IconBot className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-white">کۆنترۆڵی AI بە MCP</span>
            <span className="block text-[11px] font-semibold text-white/55">agent دەتوانێت هەموو ڤیدیۆکە کۆنترۆڵ بکات — لەناو ئەپەکەدا کاردەکات</span>
          </span>
        </button>
      </div>
      <McpPanel />
    </div>
  )
}
