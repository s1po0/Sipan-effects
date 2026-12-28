import { useCallback, useEffect, useRef, useState } from 'react'
import { normalizeProject } from '../model/catalog'
import { mcpCallTool, mcpHealth, type McpHealth } from '../mcp/client'
import { useStudioStore } from '../store/useStudioStore'
import { IconBot, IconClose, IconDownload, IconExport, IconMcp, IconReset, IconSparkles } from './Icons'

const TOOLS_KU: [string, string][] = [
  ['get_project', 'بینینی پڕۆژەی تەواو'],
  ['get_summary', 'کورتەی پڕۆژە و کاتی گشتی'],
  ['create_project', 'دروستکردنی پڕۆژەی نوێ'],
  ['reset_project', 'گەڕانەوە بۆ دیمۆی زاگرۆس'],
  ['import_project', 'هاوردەکردنی پڕۆژەی JSON لە ستۆدیۆ'],
  ['add_clip', 'زیادکردنی کلێپ (ڤیدیۆ/وێنە/دیمۆ)'],
  ['update_clip', 'ترێم، خێرایی، دەنگ، شوێن'],
  ['split_clip', 'دابەشکردنی کلێپ لە کاتێکدا'],
  ['duplicate_clip', 'کۆپیکردنی کلێپ'],
  ['move_clip', 'جووڵاندنی کلێپ لە هێڵی کاتیدا'],
  ['remove_clip', 'سڕینەوەی کلێپ'],
  ['add_text', 'زیادکردنی دەقی کوردی لەسەر ڤیدیۆ'],
  ['update_text', 'دەستکاری دەق و شوێن و ڕەنگ'],
  ['remove_text', 'سڕینەوەی دەق'],
  ['add_caption', 'زیادکردنی ژێرنووس'],
  ['update_caption', 'دەستکاری ژێرنووس'],
  ['remove_caption', 'سڕینەوەی ژێرنووس'],
  ['set_filter', 'هەڵبژاردنی فلتەر'],
  ['set_adjustments', 'ڕەنگەکان: گەشی، جاراوەکی…'],
  ['set_effect', 'کاریگەری: ڤینیێت، دەنگۆک…'],
  ['set_transition', 'گۆڕەپێی کلێپ'], 
  ['set_keyframe', 'کیفریم: جووڵە بەپێی کات (زۆوم/ڕووناکی/سووڕانەوە)'],
  ['remove_keyframe', 'سڕینەوەی کیفریم'],
  ['list_keyframes', 'پێڕستی کیفریمەکانی کلێپ'],
  ['set_caption_style', 'ستایلی ژێرنووس: کارائۆکە/پلاک/گەورە'],
  ['set_track_visibility', 'شاراندن/پیشاندانی تراکەکان'],
  ['add_marker', 'مارکەر لە هێڵی کاتیدا'],
  ['update_marker', 'دەستکاری مارکەر'],
  ['remove_marker', 'سڕینەوەی مارکەر'],
  ['set_audio', 'مۆسیقا و بەرزی دەنگ'],
  ['apply_preset', 'پڕێسێتی ئامادە'],
  ['list_catalog', 'فلتەر و کاریگەری و پڕێسێتەکان'],
  ['render_preview', 'وێنەی چوارچێوە (SVG) بۆ agent'],
  ['export_manifest', 'فەرمانی ffmpeg بۆ هەناردەکردن'],
  ['save_snapshot', 'پاشەکەوتکردنی وێنەی پڕۆژە'],
  ['list_snapshots', 'پێڕستی وێنە پاشەکەوتکراوەکان'],
  ['load_snapshot', 'بارکردنی وێنەی پاشەکەوتکراو'],
  ['validate_project', 'پشکنینی دروستی پڕۆژە'],
  ['undo / redo', 'پاشەگەڕانەوە لە دەستکاری agent'],
]

export function McpPanel() {
  const open = useStudioStore((s) => s.mcpOpen)
  const setMcpOpen = useStudioStore((s) => s.setMcpOpen)
  const loadProject = useStudioStore((s) => s.loadProject)
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  const notify = useStudioStore((s) => s.notify)

  const [health, setHealth] = useState<McpHealth | null>(null)
  const [status, setStatus] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle')
  const [live, setLive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<string[]>([])
  const liveRef = useRef(false)
  const lastRevision = useRef<number | undefined>(undefined)

  const addLog = (line: string) => setLog((l) => [line, ...l].slice(0, 14))

  const refresh = useCallback(async () => {
    setStatus('checking')
    try {
      const h = await mcpHealth()
      setHealth(h)
      setStatus('online')
      lastRevision.current = typeof h.revision === 'number' ? h.revision : undefined
      addLog(`پەیوەندی بەڕێوەچوو — سیروێری MCP: ${String(h.server || 'sipan-effects')} · ${h.mode === 'embedded' ? 'بزوێنەری ناوخۆی ئامێر' : 'HTTP'} · revision ${String(h.revision ?? '—')}`)
    } catch {
      setHealth(null)
      setStatus('offline')
      addLog('MCP ئۆفلاینە — لە ترمیناڵدا بنووسە: npm run mcp')
    }
  }, [])

  useEffect(() => {
    if (open && status === 'idle') void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => { liveRef.current = live }, [live])

  // Live sync: poll the MCP summary; if an AI agent changed the project
  // (revision bumped), pull it into the studio automatically.
  useEffect(() => {
    if (!live) return
    let stopped = false
    const timer = window.setInterval(async () => {
      if (stopped || !liveRef.current) return
      try {
        const summary = await mcpCallTool('get_summary', {})
        const rev = typeof summary.revision === 'number' ? summary.revision : undefined
        if (rev !== undefined && rev !== lastRevision.current) {
          lastRevision.current = rev
          const full = await mcpCallTool('get_project', {})
          const incoming = (full as any).project
          if (incoming) {
            loadProject(normalizeProject(incoming))
            addLog(`گۆڕانکاری نوێ لەلایەن AI agentـەوە وەراگرت (revision ${rev})`)
            notify('پڕۆژەکە لەلایەن AI agentـەوە گۆڕدرا')
          }
        }
      } catch { /* server may be restarting; keep polling */ }
    }, 2500)
    return () => { stopped = true; window.clearInterval(timer) }
  }, [live, loadProject, notify])

  const pushToMcp = async () => {
    setBusy(true)
    try {
      const res = await mcpCallTool('import_project', { project: useStudioStore.getState().project })
      lastRevision.current = typeof res.revision === 'number' ? res.revision : lastRevision.current
      addLog('پڕۆژەی ستۆدیۆ بۆ MCP نێردرا ✓')
      notify('پڕۆژەکە بۆ MCP نێردرا — agent ئێستا دەتوانێت دەستکاری بکات')
    } catch (e) {
      addLog(`هەڵە: ${e instanceof Error ? e.message : String(e)}`)
    } finally { setBusy(false) }
  }

  const pullFromMcp = async (confirmed = false) => {
    if (!confirmed && !window.confirm('پڕۆژەی ستۆدیۆ دەگۆڕدرێت بەوەی لە MCPـدایە — دڵنیایت؟')) return
    setBusy(true)
    try {
      const res = await mcpCallTool('get_project', {})
      const incoming = (res as any).project
      if (!incoming) throw new Error('پڕۆژە لە MCPـەوە نەهات')
      lastRevision.current = typeof incoming.revision === 'number' ? incoming.revision : lastRevision.current
      loadProject(normalizeProject(incoming))
      addLog('پڕۆژە لە MCPـەوە وەرگیرا ✓')
      notify('پڕۆژەی MCP بارکرا')
    } catch (e) {
      addLog(`هەڵە: ${e instanceof Error ? e.message : String(e)}`)
    } finally { setBusy(false) }
  }

  /** Demo agent script: a full Kurdish short built purely through MCP tools. */
  const runAgentDemo = async () => {
    if (!window.confirm('ئەگێنت ڤیدیۆی نەورۆز دروست دەکات و پڕۆژەی ئێستات دەگۆڕێت — دڵنیایت؟ (پێشتر «بۆ MCP بنێرە»ە بکە بۆ پاراستنی کارەکەت)')) return
    setBusy(true)
    setLog([])
    const step = async (label: string, name: string, args: Record<string, unknown> = {}) => {
      const r = await mcpCallTool(name, args)
      addLog(`${label} → ${name} ✓ rev ${String(r.revision ?? '—')}`)
      return r
    }
    try {
      await step('دروستکردنی پڕۆژە', 'create_project', { name: 'ڤیدیۆی نەورۆزی — لەلایەن AI', width: 1280, height: 720, fps: 30 })
      const firstClipRes = await step('کلێپی بەیانی', 'add_clip', { name: 'بەیانی زاگرۆس', kind: 'demo', scene: 'zagros-dawn', duration: 5, transition: 'fade' })
      const firstClipId = (firstClipRes.clip as { id?: string } | undefined)?.id
      await step('کلێپی غروب', 'add_clip', { name: 'غروبی زاگرۆس', kind: 'demo', scene: 'zagros-sunset', duration: 4, transition: 'zoom' })
      const t = await step('ناونیشانی کوردی', 'add_text', { content: 'جەژنی نەورۆز پیرۆز بێت', start: 0.5, duration: 8, x: 50, y: 30, fontSize: 84, color: '#ffffff', animation: 'pop', fontWeight: 900 })
      void t
      await step('دەقی ژێرەوە', 'add_text', { content: 'لەگەڵ سیپان ئیفێکتس و AI agent', start: 5.2, duration: 3.4, x: 50, y: 66, fontSize: 44, color: '#ffe9b8', background: 'rgba(30,10,20,0.45)', animation: 'slide' })
      await step('ژێرنووس ١', 'add_caption', { text: 'بەیانییەکی گەش لە چیاکانی کوردستان', start: 0.5, end: 4.6 })
      await step('ژێرنووس ٢', 'add_caption', { text: 'غروبێکی پر ئاڵتوونی و گەرمی', start: 5.2, end: 8.8 })
      await step('فلتەری غروبی نەورۆز', 'set_filter', { filterId: 'sunset-newroz', intensity: 0.85 })
      await step('ڤینیێت و دەنگۆک', 'set_effect', { effectId: 'vignette', enabled: true, intensity: 0.55 })
      await step('مۆسیقای نەورۆزی', 'set_audio', { music: 'ناسازی نەورۆزی', volume: 0.7 })
      if (firstClipId) {
        await step('کیفریمی دەستپێکی زۆوم', 'set_keyframe', { clipId: firstClipId, time: 0.2, scale: 1, opacity: 1 })
        await step('کیفریمی کۆتایی زۆوم', 'set_keyframe', { clipId: firstClipId, time: 4.8, scale: 1.22, opacity: 1 })
      }
      await step('ستایلی کارائۆکە', 'set_caption_style', { style: 'karaoke' })
      await step('مارکەر لە کاتی غروب', 'add_marker', { time: 5, label: 'غروب' })
      await step('پشکنین', 'validate_project', {})
      await pullFromMcp(true)
      addLog('✅ ئەیجێنت ڤیدیۆکەی تەواو کرد — ئێستا لە ستۆدیۆدا پەخشی بکە!')
      notify('AI agent ڤیدیۆی نەورۆزی دروستکرد 🎬')
    } catch (e) {
      addLog(`هەڵە: ${e instanceof Error ? e.message : String(e)}`)
    } finally { setBusy(false) }
  }

  if (!open) return null
  const endpoint = health?.mode === 'embedded'
    ? 'ناوخۆییە (embedded) — لە APKدا ئەپەکە خۆی بزوێنەری MCPـی هەڵدەگرێت'
    : typeof window !== 'undefined' ? `${window.location.origin}/api/mcp` : '/api/mcp'

  return (
    <div className="fixed inset-0 z-50 flex" dir="rtl">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMcpOpen(false)} />
      <aside className="panel relative ms-auto flex w-[min(430px,96vw)] flex-col overflow-hidden shadow-soft lg:ms-0 lg:me-auto" style={{ marginInlineStart: 'auto' }}>
        <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <span className="grad-bg grid h-9 w-9 place-items-center rounded-xl text-white"><IconBot className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-black">کۆنترۆڵی AI بە MCP</h2>
            <p className="truncate text-[11px] text-white/55">AI agent دەتوانێت هەموو ڤیدیۆکە کۆنترۆڵ بکات</p>
          </div>
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${status === 'online' ? 'live-dot bg-teal-300' : status === 'checking' ? 'bg-amber-300' : 'bg-red-400'}`} title={status} />
          <button onClick={() => setMcpOpen(false)} className="btn-icon" title="داخستن"><IconClose className="h-4 w-4" /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <section className="rounded-2xl border border-white/10 bg-white/[.04] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold">پەیوەندی بە سیروێری MCP</p>
              <button onClick={() => void refresh()} className="chip flex items-center gap-1"><IconReset className="h-3.5 w-3.5" /> نوێکردنەوە</button>
            </div>
            {status === 'offline' ? (
              <div className="mt-2 text-xs leading-relaxed text-white/65">
                <p className="mb-1.5">سیروێری دەرەکییەکە نەدۆزرایەوە — بەڵام بزوێنەری MCPـی ناوخۆی ئەپەکە خۆکار دەستپێدەکات (دوگمەکانی خوارەوە کاردەکەن). بۆ ئەوەی agentـە دەرەکییەکان (Claude/Cursor لە کۆمپیوتەر) دەستکاری بکەن، لە ترمیناڵدا لە فولدەری پڕۆژەکەدا:</p>
                <code className="block rounded-lg bg-black/50 px-3 py-2 font-mono text-[11px] text-amber-100" dir="ltr">npm install && npm run mcp</code>
                <p className="mt-1.5">پاشان لێرە «نوێکردنەوە» دابگرە — یان Vercel deploymentsـی /api/mcp پەیدا دەکرێت خۆکار.</p>
              </div>
            ) : (
              <dl className="mt-2 space-y-1 text-xs text-white/70">
                <div className="flex justify-between"><dt>دۆخ</dt><dd className="font-bold text-teal-200">{status === 'online' ? 'پەیوەستە ✓' : 'دەپشکنێت…'}</dd></div>
                <div className="flex justify-between"><dt>پڕۆژەی MCP</dt><dd className="font-bold" dir="ltr">{String(health?.project_name ?? '—')}</dd></div>
                <div className="flex justify-between"><dt>Revision</dt><dd className="font-mono" dir="ltr">{String(health?.revision ?? '—')}</dd></div>
                <div className="flex justify-between"><dt>ئامرازەکان</dt><dd className="font-mono" dir="ltr">{health?.tools?.length ?? TOOLS_KU.length} tools</dd></div>
              </dl>
            )}
          </section>

          <section className="space-y-2">
            <button onClick={() => void runAgentDemo()} disabled={busy || status !== 'online'} className="grad-bg flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black text-white shadow-glow transition active:scale-[.98] disabled:opacity-40">
              <IconSparkles className="h-5 w-5" /> ئەیجێنت: ڤیدیۆی نەورۆز دروست بکە (MCP)
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => void pullFromMcp()} disabled={busy || status !== 'online'} className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2 py-2.5 text-xs font-bold active:scale-95 disabled:opacity-40">
                <IconDownload className="h-4 w-4" /> لە MCP وەربگرە
              </button>
              <button onClick={() => void pushToMcp()} disabled={busy || status !== 'online'} className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2 py-2.5 text-xs font-bold active:scale-95 disabled:opacity-40">
                <IconExport className="h-4 w-4" /> بۆ MCP بنێرە
              </button>
            </div>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-white/[.04] px-3 py-2.5 text-xs font-bold">
              <span>هاوکاتکردنی زیندوو — گۆڕانکاری agent خۆکار بێتە ستۆدیۆ</span>
              <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} className="h-5 w-5 shrink-0" />
            </label>
            <p className="text-[11px] text-white/45">پڕۆژەی ئێستای ستۆدیۆ: <span className="font-bold text-white/70">{project.name}</span> · rev {project.revision}</p>
          </section>

          {log.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-black/40 p-3">
              <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold"><IconMcp className="h-4 w-4 text-teal-300" /> لۆگی agent</h4>
              <div className="space-y-1 font-mono text-[10.5px] leading-relaxed text-teal-100/85">
                {log.map((l, i) => <p key={i} className={i === 0 ? '' : 'opacity-60'}>{l}</p>)}
              </div>
            </section>
          )}

          <section>
            <h4 className="mb-2 text-sm font-extrabold">ئامرازەکانی MCP ({TOOLS_KU.length})</h4>
            <div className="grid grid-cols-1 gap-1.5 min-[420px]:grid-cols-2">
              {TOOLS_KU.map(([name, desc]) => (
                <div key={name} className="rounded-xl border border-white/[.07] bg-white/[.03] px-2.5 py-2">
                  <p className="font-mono text-[11px] font-bold text-amber-200" dir="ltr">{name}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-white/60">{desc}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2 text-xs leading-relaxed text-white/65">
            <h4 className="text-sm font-extrabold text-white">بەستنەوەی Claude / Cursor / هەر MCP clientـێک</h4>
            <p>HTTP (لەم دوایینەوە):</p>
            <code className="block break-all rounded-lg bg-black/50 px-3 py-2 font-mono text-[10.5px] text-amber-100" dir="ltr">{endpoint}</code>
            <p>_stdio (Claude Desktop / Claude Code):</p>
            <code className="block whitespace-pre rounded-lg bg-black/50 px-3 py-2 font-mono text-[10.5px] text-amber-100" dir="ltr">{`{
  "mcpServers": {
    "sipan-effects": {
      "command": "node",
      "args": ["…/Sipan-effects/mcp-server/index.mjs", "--stdio"]
    }
  }
}`}</code>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(endpoint).then(() => notify('ناڕاستەوانەکە کۆپی کرا')).catch(() => undefined)
              }}
              className="chip"
            >
              کۆپیکردنی ناڕاستەوانەی HTTP
            </button>
          </section>
        </div>
      </aside>
    </div>
  )
}
