import { useState } from 'react'
import type { Clip } from '../types'
import { useRef } from 'react'
import {
  CAPTION_STYLES, DEFAULT_ADJUSTMENTS, DEMO_SCENES, EFFECTS, FILTERS, MASKS, MUSIC_OPTIONS, PRESETS,
  TEXT_STYLES, TEXT_TEMPLATES, TRANSITIONS, buildCssFilter, clipValuesAt, filterById, uid,
} from '../model/catalog'
import { useStudioStore, type PanelTab } from '../store/useStudioStore'
import {
  IconCaption, IconChevronL, IconChevronR, IconCopy, IconDiamond, IconFilm, IconFilter, IconFlag, IconGrid,
  IconImage, IconMusic, IconPalette, IconPlay, IconPlus, IconReset, IconScissors, IconSliders, IconSparkles,
  IconText, IconTrash, IconUpload,
} from './Icons'

function SliderRow(props: {
  label: string; value: number; min: number; max: number; step?: number;
  display?: string; onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-0.5 flex items-center justify-between text-xs text-white/75">
        <span>{props.label}</span>
        <span className="font-mono text-[11px] tabular-nums text-white/50" dir="ltr">{props.display ?? props.value.toFixed(props.step && props.step < 1 ? 2 : 0)}</span>
      </span>
      <input
        type="range" min={props.min} max={props.max} step={props.step ?? 1} value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full" dir="ltr"
      />
    </label>
  )
}

const TABS: { id: PanelTab; label: string; Icon: (p: any) => JSX.Element }[] = [
  { id: 'media', label: 'میدیا', Icon: IconGrid },
  { id: 'clip', label: 'دەستکاری', Icon: IconFilm },
  { id: 'text', label: 'دەق', Icon: IconText },
  { id: 'filter', label: 'فلتەر', Icon: IconFilter },
  { id: 'fx', label: 'کاریگەری', Icon: IconSparkles },
  { id: 'adjust', label: 'ڕەنگ', Icon: IconPalette },
  { id: 'audio', label: 'دەنگ', Icon: IconMusic },
  { id: 'captions', label: 'ژێرنووس', Icon: IconCaption },
]

export function Panels() {
  const panel = useStudioStore((s) => s.panel)
  const setPanel = useStudioStore((s) => s.setPanel)
  return (
    <aside className="panel hidden min-h-0 min-w-0 flex-col lg:flex lg:flex-none lg:w-[348px] lg:border-s lg:border-white/10">
      <div className="no-scrollbar flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 px-2 py-2">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setPanel(id)}
            className={`flex shrink-0 flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${panel === id ? 'grad-bg text-white shadow-glow' : 'text-white/60 hover:bg-white/5 hover:text-white'}`}
          >
            <Icon className="h-5 w-5" />
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {panel === 'media' && <MediaPanel />}
        {panel === 'clip' && <ClipPanel />}
        {panel === 'text' && <TextPanel />}
        {panel === 'filter' && <FilterPanel />}
        {panel === 'fx' && <FxPanel />}
        {panel === 'adjust' && <AdjustPanel />}
        {panel === 'audio' && <AudioPanel />}
        {panel === 'captions' && <CaptionsPanel />}
      </div>
    </aside>
  )
}

function useSelectedClip(): Clip | null {
  return useStudioStore((s) => s.project.clips.find((c) => c.id === s.selectedClipId) || s.project.clips[0] || null)
}

export function MediaPanel() {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  const selectClip = useStudioStore((s) => s.selectClip)
  const addMediaFiles = useStudioStore((s) => s.addMediaFiles)
  const addDemoScene = useStudioStore((s) => s.addDemoScene)
  const fileRef = useRef<HTMLInputElement>(null)
  const mediaClips = project.clips.filter((c) => c.kind !== 'demo')

  return (
    <div className="space-y-4">
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconGrid className="h-4 w-4 text-neon" /> کتێبخانەی میدیا</h3>
        <input ref={fileRef} type="file" accept="video/*,image/*" multiple hidden
          onChange={(e) => { if (e.target.files) void addMediaFiles(e.target.files); e.target.value = '' }} />
        <button onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed border-white/25 bg-white/[.03] px-3 py-4 text-xs font-bold text-white/75 transition hover:border-neon/60 hover:text-white active:scale-[.98]">
          <IconUpload className="h-6 w-6 text-neon" />
          فایلی ڤیدیۆ یان وێنە هەڵبژێرە
          <span className="text-[10px] font-normal text-white/40">یان فایلەکان ڕابکێشە بۆ ناو ستۆدیۆکە</span>
        </button>
      </section>

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconImage className="h-4 w-4 text-violet-300" /> میدیای هێنراوەکان ({mediaClips.length})</h4>
        {mediaClips.length === 0 ? (
          <p className="rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-white/55">
            هێشتا فایلێک نەهێناوە. دیمۆ ئامادەکراوەکان لە خوارەوە دەتوانن دەستپێبکەن.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {mediaClips.map((c) => (
              <div key={c.id} className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
                <div className="relative aspect-video w-full bg-black">
                  {c.kind === 'image' && c.sourceUrl ? (
                    <img src={c.sourceUrl} alt="" className="h-full w-full object-cover" />
                  ) : c.sourceUrl ? (
                    <video src={c.sourceUrl} muted playsInline preload="metadata" className="h-full w-full object-cover"
                      onLoadedData={(e) => { try { e.currentTarget.currentTime = 0.25 } catch { /* noop */ } }} />
                  ) : (
                    <div className="grid h-full place-items-center text-[10px] text-white/50">فایل ونە</div>
                  )}
                  <span className="absolute inset-0 grid place-items-center"><IconPlay className="h-6 w-6 text-white/85 drop-shadow" /></span>
                  <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[9px] text-white" dir="ltr">{c.duration.toFixed(1)}s</span>
                </div>
                <div className="p-1.5">
                  <p className="truncate text-[11px] font-bold" title={c.name}>{c.name}</p>
                  <div className="mt-1 flex gap-1">
                    <button onClick={() => selectClip(c.id)} className="chip flex-1 !px-1 !text-[10px]">هەڵبژاردن</button>
                    <button onClick={() => updateProject((p) => { p.clips = p.clips.filter((x) => x.id !== c.id) }, 'کلێپەکە سڕایەوە')}
                      className="btn-icon !h-7 !w-7 text-red-300" title="سڕینەوە"><IconTrash className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h4 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconFilm className="h-4 w-4 text-amber2" /> دیمۆ ئامادەکراوەکان</h4>
        <div className="grid grid-cols-2 gap-2">
          {DEMO_SCENES.map((s) => (
            <button key={s.id} onClick={() => addDemoScene(s.id, s.nameKu)}
              className="group relative h-16 overflow-hidden rounded-xl text-right ring-1 ring-white/10 transition active:scale-95"
              style={{ background: s.thumb }}>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 pb-1.5 pt-5 text-[11px] font-extrabold text-white">
                + {s.nameKu}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-white/45">
          دیمۆکان بە canvas دەکێشرێن لەناو وێبگەڕەکەدا — بێ هیچ فایلێک لەسەر مۆبایلەکەت دەتوانیت دەستکاری بکەیت و هەناردە بکەیت.
        </p>
      </section>
    </div>
  )
}

function KeyframesSection(props: {
  clip: Clip; time: number; selKfId: string | null
  onSelectKf: (id: string | null) => void; onSeek: (t: number) => void
  patch: (fn: (c: Clip) => void) => void
}) {
  const { clip, time, selKfId } = props
  const updateProject = useStudioStore((s) => s.updateProject)
  const kf = clip.keyframes.find((k) => k.id === selKfId) || null
  const inRange = time >= clip.start && time <= clip.start + clip.duration

  const addAtPlayhead = () => {
    if (!inRange) return
    const vals = clipValuesAt(clip, time)
    const id = clip.keyframes.find((k) => Math.abs(k.time - time) < 0.05)?.id || uid('kf')
    props.patch((c) => {
      const entry = { id, time: Math.round(time * 100) / 100, ...vals }
      const i = c.keyframes.findIndex((k) => Math.abs(k.time - time) < 0.05)
      if (i >= 0) c.keyframes[i] = entry; else c.keyframes.push(entry)
      c.keyframes.sort((a, b) => a.time - b.time)
    })
    props.onSelectKf(id)
  }

  const patchKf = (fn: (k: NonNullable<typeof kf>) => void) => {
    if (!kf) return
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      const k = c?.keyframes.find((x) => x.id === kf.id)
      if (k) fn(k)
    })
  }

  return (
    <section className="space-y-2 border-t border-white/10 pt-3">
      <h4 className="flex items-center gap-1.5 text-sm font-extrabold"><IconDiamond className="h-4 w-4 text-amber-300" /> کیفریمەکان (جووڵە بە کات)</h4>
      <button onClick={addAtPlayhead} disabled={!inRange}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/10 px-2 py-2 text-xs font-bold text-amber-100 transition active:scale-95 disabled:opacity-35">
        <IconDiamond className="h-3.5 w-3.5" /> زیادکردنی کیفریم لە کاتی پەخش
      </button>
      {!inRange && <p className="text-[11px] text-white/45">کاتی پەخش لە دەرەوەی ئەم کلێپەیە — بۆ زیادکردن پەخش ببە بۆ ناو کلێپەکە، یان لە هێڵی کیفریمەکە کلیک بکە.</p>}
      {clip.keyframes.length > 0 && (
        <div className="space-y-1">
          {clip.keyframes.map((k) => (
            <div key={k.id} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] ${k.id === selKfId ? 'border-amber-300/60 bg-amber-400/10' : 'border-white/10 bg-white/[.03]'}`}>
              <button onClick={() => { props.onSelectKf(k.id); props.onSeek(k.time) }} className="flex min-w-0 flex-1 items-center gap-1.5 text-right active:scale-[.98]">
                <span className="inline-block h-2.5 w-2.5 shrink-0 rotate-45 bg-amber-300" />
                <span className="font-mono tabular-nums" dir="ltr">{k.time.toFixed(2)}s</span>
                <span className="truncate text-white/55">ڕووناکی {k.opacity !== undefined ? Math.round(k.opacity * 100) + '%' : '—'} · قەبارە {k.scale !== undefined ? Math.round(k.scale * 100) + '%' : '—'}</span>
              </button>
              <button onClick={() => { props.patch((c) => { c.keyframes = c.keyframes.filter((x) => x.id !== k.id) }); if (k.id === selKfId) props.onSelectKf(null) }}
                className="shrink-0 text-red-300 active:scale-90" title="سڕینەوەی کیفریم"><IconTrash className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      )}
      {kf && (
        <div className="space-y-2 rounded-xl border border-amber-300/30 bg-amber-400/[.06] p-2.5">
          <p className="text-[11px] font-bold text-amber-100">بەهاکانی کیفریم لە <span className="font-mono" dir="ltr">{kf.time.toFixed(2)}s</span></p>
          <SliderRow label="ڕووناکی" value={kf.opacity ?? clip.opacity} min={0} max={1} step={0.02} display={`${Math.round((kf.opacity ?? clip.opacity) * 100)}%`} onChange={(v) => patchKf((k) => { k.opacity = v })} />
          <SliderRow label="قەبارە" value={kf.scale ?? clip.scale} min={0.3} max={3} step={0.02} display={`${Math.round((kf.scale ?? clip.scale) * 100)}%`} onChange={(v) => patchKf((k) => { k.scale = v })} />
          <div className="grid grid-cols-2 gap-2">
            <SliderRow label="شوێن X" value={kf.x ?? clip.x} min={-60} max={60} display={`${Math.round(kf.x ?? clip.x)}%`} onChange={(v) => patchKf((k) => { k.x = v })} />
            <SliderRow label="شوێن Y" value={kf.y ?? clip.y} min={-60} max={60} display={`${Math.round(kf.y ?? clip.y)}%`} onChange={(v) => patchKf((k) => { k.y = v })} />
          </div>
          <SliderRow label="سووڕانەوە" value={kf.rotation ?? clip.rotation} min={-180} max={180} display={`${Math.round(kf.rotation ?? clip.rotation)}°`} onChange={(v) => patchKf((k) => { k.rotation = v })} />
        </div>
      )}
    </section>
  )
}

function MarkersSection(props: { onSeek: (t: number) => void; time: number }) {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  return (
    <section className="space-y-2 border-t border-white/10 pt-3">
      <div className="flex items-center justify-between">
        <h4 className="flex items-center gap-1.5 text-sm font-extrabold"><IconFlag className="h-4 w-4 text-amber-300" /> مارکەرەکان</h4>
        <button onClick={() => updateProject((p) => {
          p.markers.push({ id: uid('marker'), time: Math.round(props.time * 10) / 10, label: `مارکەر ${p.markers.length + 1}`, color: '#f5c542' })
          p.markers.sort((a, b) => a.time - b.time)
        }, 'مارکەر زیادکرا')} className="chip flex items-center gap-1"><IconPlus className="h-3 w-3" /> لە کاتی پەخش</button>
      </div>
      <div className="space-y-1">
        {project.markers.map((m) => (
          <div key={m.id} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.03] px-2 py-1.5 text-[11px]">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rotate-45 rounded-[2px]" style={{ background: m.color }} />
            <button onClick={() => props.onSeek(m.time)} className="min-w-0 flex-1 truncate text-right font-bold active:scale-[.98]" title="ڕۆیشتن بۆ مارکەرەکە">{m.label}</button>
            <span className="font-mono text-white/50" dir="ltr">{m.time.toFixed(1)}s</span>
            <button onClick={() => updateProject((p) => { p.markers = p.markers.filter((x) => x.id !== m.id) })} className="shrink-0 text-red-300 active:scale-90" title="سڕینەوە"><IconTrash className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        {project.markers.length === 0 && <p className="text-[11px] text-white/45">هێشتا مارکەر نییە — لە کاتی پەخشدا دوگمەی M دابگرە.</p>}
      </div>
    </section>
  )
}

export function ClipPanel() {
  const project = useStudioStore((s) => s.project)
  const clip = useSelectedClip()
  const updateProject = useStudioStore((s) => s.updateProject)
  const notify = useStudioStore((s) => s.notify)
  const time = useStudioStore((s) => s.time)
  const selectClip = useStudioStore((s) => s.selectClip)
  const selectedKeyframeId = useStudioStore((s) => s.selectedKeyframeId)
  const selectKeyframe = useStudioStore((s) => s.selectKeyframe)
  const setTime = useStudioStore((s) => s.setTime)

  const patch = (fn: (c: Clip) => void) => {
    if (!clip) return
    updateProject((p) => { const c = p.clips.find((x) => x.id === clip.id); if (c) fn(c) })
  }

  const split = () => {
    if (!clip) return
    if (time <= clip.start + 0.15 || time >= clip.start + clip.duration - 0.15) {
      notify('کاتی پەخش لەناو ئەم کلێپەدا نییە — سەرەتا پەخش ڕەوان بکە')
      return
    }
    updateProject((p) => {
      const c = p.clips.find((x) => x.id === clip.id)
      if (!c) return
      const at = time - c.start
      const second: Clip = {
        ...c, id: uid('clip'), name: `${c.name} (بەش ٢)`, start: time,
        duration: c.duration - at, trimStart: c.trimStart + at * c.speed, transition: 'fade',
      }
      c.duration = at
      c.trimEnd = c.trimStart + at * c.speed
      p.clips.splice(p.clips.findIndex((x) => x.id === c.id) + 1, 0, second)
    }, 'کلێپەکە دابەشکرا لە کاتی پەخش')
  }

  const move = (dir: 1 | -1) => {
    if (!clip) return
    updateProject((p) => {
      const sorted = [...p.clips].sort((a, b) => a.start - b.start)
      const i = sorted.findIndex((c) => c.id === clip.id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= sorted.length) return
      const a = sorted[i], b = sorted[j]
      const tmp = a.start; a.start = b.start; b.start = tmp
    })
  }

  const duplicate = () => {
    if (!clip) return
    const end = project.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
    const copy: Clip = { ...clip, id: uid('clip'), name: `${clip.name} (کۆپی)`, start: end }
    updateProject((p) => { p.clips.push(copy) }, 'کلێپەکە کۆپی کرا')
    selectClip(copy.id)
  }

  return (
    <div className="space-y-4">
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconSliders className="h-4 w-4 text-neon" /> پڕۆژە</h3>
        <input
          className="field mb-2" value={project.name} dir="rtl"
          onChange={(e) => updateProject((p) => { p.name = e.target.value })}
          placeholder="ناوی پڕۆژە"
        />
        <div className="grid grid-cols-3 gap-1.5">
          {[{ label: 'ئاسۆیی 16:9', w: 1280, h: 720 }, { label: 'ڕیڵز 9:16', w: 720, h: 1280 }, { label: 'چوارگۆشە 1:1', w: 960, h: 960 }].map((f) => {
            const on = project.width === f.w && project.height === f.h
            return (
              <button key={f.label} onClick={() => updateProject((p) => { p.width = f.w; p.height = f.h }, 'قەبارەی پڕۆژە گۆڕدرا')}
                className={`rounded-xl border px-2 py-2 text-[11px] font-bold active:scale-95 ${on ? 'grad-bg border-transparent text-white' : 'border-white/10 bg-white/5 text-white/75'}`}>
                {f.label}
              </button>
            )
          })}
        </div>
      </section>

      {!clip ? (
        <p className="rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-white/60">
          هێشتا کلێپێک نییە. لە سەرەوە «هێنانی میدیا» بەکاربهێنە، یان لە هێڵی کاتیدا دیمۆی ئامادەکراو زیاد بکە.
        </p>
      ) : (
        <section className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-extrabold"><IconScissors className="h-4 w-4 text-neon" /> کلێپی هەڵبژێردراو</h3>
          <input className="field" value={clip.name} onChange={(e) => patch((c) => { c.name = e.target.value })} placeholder="ناوی کلێپ" />
          <SliderRow label="دەستپێکی کلێپ لە هێڵی کاتیدا (چرکە)" value={clip.start} min={0} max={Math.max(1, project.clips.reduce((m, c) => m + c.duration, 0))} step={0.1} display={`${clip.start.toFixed(1)}s`} onChange={(v) => patch((c) => { c.start = v })} />
          <SliderRow label="ترێم (دەستپێک)" value={clip.trimStart} min={0} max={Math.max(0.1, clip.trimEnd - 0.2)} step={0.1} display={`${clip.trimStart.toFixed(1)}s`} onChange={(v) => patch((c) => { c.trimStart = v; c.duration = Math.max(0.2, c.trimEnd - v) })} />
          <SliderRow label="ترێم (کۆتایی)" value={clip.trimEnd} min={clip.trimStart + 0.2} max={3600} step={0.1} display={`${clip.trimEnd.toFixed(1)}s`} onChange={(v) => patch((c) => { c.trimEnd = v; c.duration = Math.max(0.2, v - c.trimStart) })} />
          <SliderRow label="خێرایی" value={clip.speed} min={0.25} max={3} step={0.05} display={`${clip.speed.toFixed(2)}×`} onChange={(v) => patch((c) => { c.speed = v })} />
          <SliderRow label="دەنگی کلێپ" value={Math.round(clip.volume * 100)} min={0} max={100} display={`${Math.round(clip.volume * 100)}%`} onChange={(v) => patch((c) => { c.volume = v / 100 })} />
          <SliderRow label="ڕووناکی (Opacity)" value={Math.round(clip.opacity * 100)} min={5} max={100} display={`${Math.round(clip.opacity * 100)}%`} onChange={(v) => patch((c) => { c.opacity = v / 100 })} />
          <SliderRow label="قەبارە" value={Math.round(clip.scale * 100)} min={30} max={300} display={`${Math.round(clip.scale * 100)}%`} onChange={(v) => patch((c) => { c.scale = v / 100 })} />
          <div className="grid grid-cols-2 gap-2">
            <SliderRow label="ژوور (X)" value={clip.x} min={-60} max={60} display={`${clip.x.toFixed(0)}%`} onChange={(v) => patch((c) => { c.x = v })} />
            <SliderRow label="ژێر (Y)" value={clip.y} min={-60} max={60} display={`${clip.y.toFixed(0)}%`} onChange={(v) => patch((c) => { c.y = v })} />
          </div>

          <div>
            <p className="mb-1 text-xs text-white/75">گۆڕەپێ (Transition) لە دەستپێکی کلێپ:</p>
            <div className="flex flex-wrap gap-1.5">
              {TRANSITIONS.map((tr) => (
                <button key={tr.id} onClick={() => patch((c) => { c.transition = tr.id })}
                  className={`chip ${clip.transition === tr.id ? 'chip-on' : ''}`}>{tr.nameKu}</button>
              ))}
            </div>
          </div>
          <SliderRow label="ماوەی گۆڕەپێ (چرکە)" value={clip.transitionDuration} min={0.1} max={3} step={0.1} display={`${clip.transitionDuration.toFixed(1)}s`} onChange={(v) => patch((c) => { c.transitionDuration = v })} />

          <div>
            <p className="mb-1 text-xs text-white/75">جووڵەی دەرچوون لە کۆتایی کلێپ:</p>
            <div className="flex flex-wrap gap-1.5">
              {TRANSITIONS.map((tr) => (
                <button key={tr.id} onClick={() => patch((c) => { c.animationOut = tr.id })}
                  className={`chip ${clip.animationOut === tr.id ? 'chip-on' : ''}`}>{tr.nameKu}</button>
              ))}
            </div>
          </div>

          <SliderRow label="سووڕانەوە (Rotation)" value={clip.rotation} min={-180} max={180} display={`${clip.rotation}°`} onChange={(v) => patch((c) => { c.rotation = v })} />
          <div>
            <p className="mb-1 text-xs text-white/75">گونجاندنی ناو شاشە:</p>
            <div className="flex flex-wrap gap-1.5">
              <button onClick={() => patch((c) => { c.fit = 'cover' })} className={`chip ${clip.fit === 'cover' ? 'chip-on' : ''}`}>پڕکردنەوە (Cover)</button>
              <button onClick={() => patch((c) => { c.fit = 'contain' })} className={`chip ${clip.fit === 'contain' ? 'chip-on' : ''}`}>گونجان (Contain)</button>
              <button onClick={() => patch((c) => { c.flipX = !c.flipX })} className={`chip ${clip.flipX ? 'chip-on' : ''}`}>⇋ هەڵگێڕانەوە</button>
              <button onClick={() => patch((c) => { c.backgroundBlur = !c.backgroundBlur })} className={`chip ${clip.backgroundBlur ? 'chip-on' : ''}`} title="بۆ Contain: پاشبنەمایەکی بلور لە دواوە">پاشبنەمای بلور</button>
            </div>
          </div>

          <div>
            <p className="mb-1 text-xs text-white/75">بڕین (Crop) — % لە هەر لایەکەوە:</p>
            <div className="grid grid-cols-4 gap-1.5">
              {([['top', 'سەرەوە'], ['bottom', 'ژێرەوە'], ['left', 'چەپ'], ['right', 'ڕاست']] as const).map(([key, label]) => (
                <label key={key} className="text-center text-[10px] text-white/60">
                  <input type="number" min={0} max={80} value={clip.crop[key]} dir="ltr"
                    className="field mt-0.5 px-1 py-1 text-center font-mono text-[11px]"
                    onChange={(e) => { const v = Math.max(0, Math.min(80, Number(e.target.value) || 0)); patch((c) => { c.crop = { ...c.crop, [key]: v } }) }} />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-xs text-white/75">ماسک (Mask):</p>
            <div className="flex flex-wrap gap-1.5">
              {MASKS.map((m) => (
                <button key={m.id} onClick={() => patch((c) => { c.mask = m.id })}
                  className={`chip ${clip.mask === m.id ? 'chip-on' : ''}`}>{m.nameKu}</button>
              ))}
            </div>
          </div>

          <KeyframesSection clip={clip} time={time} selKfId={selectedKeyframeId} onSelectKf={selectKeyframe} onSeek={setTime} patch={patch} />
          <MarkersSection onSeek={setTime} time={time} />

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button onClick={split} className="grad-bg flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold text-white active:scale-95"><IconScissors className="h-4 w-4" /> دابەشکردن لە کاتی پەخش</button>
            <button onClick={duplicate} className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2 py-2 text-xs font-bold active:scale-95"><IconCopy className="h-4 w-4" /> دووبارەکردنەوە</button>
            <button onClick={() => move(-1)} className="flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2 py-2 text-xs font-bold active:scale-95"><IconChevronR className="h-4 w-4" /> بردنە پێشەوە</button>
            <button onClick={() => move(1)} className="flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/5 px-2 py-2 text-xs font-bold active:scale-95"><IconChevronL className="h-4 w-4" /> بردنە دواوە</button>
            <button
              onClick={() => { updateProject((p) => { p.clips = p.clips.filter((x) => x.id !== clip.id) }, 'کلێپەکە سڕایەوە') }}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl bg-red-500/20 px-2 py-2 text-xs font-bold text-red-200 active:scale-95"
            >
              <IconTrash className="h-4 w-4" /> سڕینەوەی کلێپ
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

export function TextPanel() {
  const project = useStudioStore((s) => s.project)
  const selectedTextId = useStudioStore((s) => s.selectedTextId)
  const updateProject = useStudioStore((s) => s.updateProject)
  const selectText = useStudioStore((s) => s.selectText)
  const time = useStudioStore((s) => s.time)
  const [draft, setDraft] = useState('دەقی نوێی کوردی')
  const [styleIdx, setStyleIdx] = useState(0)
  const sel = project.texts.find((t) => t.id === selectedTextId) || null

  const add = () => {
    const st = TEXT_STYLES[styleIdx]
    const start = Math.max(0, Math.min(time, 3600))
    const id = uid('text')
    updateProject((p) => {
      p.texts.push({
        id, content: draft.trim() || 'دەق', start, duration: 3.5,
        x: 50, y: 50, fontSize: st.fontSize, color: st.color, background: st.background,
        fontWeight: st.fontWeight, animation: st.animation, align: 'center', opacity: 1,
        borderWidth: 0, borderColor: '#ffffff', shadow: 0,
      })
    }, 'دەقەکە زیادکرا')
    selectText(id)
  }

  const patch = (fn: (t: typeof sel extends null ? never : NonNullable<typeof sel>) => void) => {
    if (!sel) return
    updateProject((p) => { const t = p.texts.find((x) => x.id === sel.id); if (t) fn(t as never) })
  }

  const addTemplate = (tpl: (typeof TEXT_TEMPLATES)[number]) => {
    const id = uid('text')
    updateProject((p) => {
      p.texts.push({
        id, content: tpl.content, start: Math.max(0, Math.min(time, 3600)), duration: 3.5,
        x: 50, y: tpl.y, fontSize: tpl.fontSize, color: tpl.color, background: tpl.background,
        fontWeight: tpl.fontWeight, animation: tpl.animation, align: 'center', opacity: 1,
        borderWidth: tpl.borderWidth, borderColor: tpl.borderColor, shadow: tpl.shadow,
      })
    }, `قالبـی «${tpl.nameKu}» زیادکرا`)
    selectText(id)
  }

  return (
    <div className="space-y-4">
      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconSparkles className="h-4 w-4 text-amber2" /> قالبە دەقە ئامادەکان</h3>
        <div className="grid grid-cols-2 gap-2">
          {TEXT_TEMPLATES.map((tpl) => (
            <button key={tpl.nameKu} onClick={() => addTemplate(tpl)}
              className="overflow-hidden rounded-xl border border-white/10 bg-black/40 px-2 py-2.5 text-center transition hover:border-neon/50 active:scale-95">
              <span className="block truncate font-black" style={{
                color: tpl.color, background: tpl.background || undefined, fontSize: 15,
                textShadow: tpl.shadow > 0 ? '0 3px 10px rgba(0,0,0,.8)' : undefined,
                WebkitTextStroke: tpl.borderWidth > 0 ? `1.5px ${tpl.borderColor}` : undefined,
              }}>{tpl.content}</span>
              <span className="mt-1 block text-[10px] text-white/50">{tpl.nameKu} +</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconText className="h-4 w-4 text-neon" /> دەقی نوێ لە کاتی پەخش</h3>
        <textarea className="field" rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="بنووسە…" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {TEXT_STYLES.map((s, i) => (
            <button key={s.nameKu} onClick={() => setStyleIdx(i)} className={`chip ${styleIdx === i ? 'chip-on' : ''}`}>{s.nameKu}</button>
          ))}
        </div>
        <button onClick={add} className="grad-bg mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-bold text-white active:scale-95">
          <IconPlus className="h-4 w-4" /> زیادکردنی دەق
        </button>
      </section>

      {sel && (
        <section className="space-y-2.5 border-t border-white/10 pt-3">
          <h4 className="text-sm font-extrabold">دەقی هەڵبژێردراو</h4>
          <input
            key={sel.id} className="field" defaultValue={sel.content}
            onBlur={(e) => { const v = e.target.value; if (v !== sel.content) patch((t) => { t.content = v }) }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
          />
          <SliderRow label="دەستپێک (چرکە)" value={sel.start} min={0} max={3600} step={0.1} display={`${sel.start.toFixed(1)}s`} onChange={(v) => patch((t) => { t.start = v })} />
          <SliderRow label="ماوە (چرکە)" value={sel.duration} min={0.5} max={30} step={0.25} display={`${sel.duration.toFixed(2)}s`} onChange={(v) => patch((t) => { t.duration = v })} />
          <SliderRow label="قەبارەی فۆنت" value={sel.fontSize} min={14} max={200} display={`${sel.fontSize}`} onChange={(v) => patch((t) => { t.fontSize = v })} />
          <SliderRow label="کێشی فۆنت" value={sel.fontWeight} min={400} max={900} step={100} onChange={(v) => patch((t) => { t.fontWeight = v })} />
          <div className="grid grid-cols-2 gap-2">
            <SliderRow label="شوێن X" value={sel.x} min={2} max={98} display={`${sel.x.toFixed(0)}%`} onChange={(v) => patch((t) => { t.x = v })} />
            <SliderRow label="شوێن Y" value={sel.y} min={2} max={98} display={`${sel.y.toFixed(0)}%`} onChange={(v) => patch((t) => { t.y = v })} />
          </div>
          <div className="flex items-center gap-2 text-xs text-white/75">
            <span>ڕەنگی دەق:</span>
            <input type="color" value={sel.color.startsWith('#') ? sel.color : '#ffffff'} onChange={(e) => patch((t) => { t.color = e.target.value })} className="h-8 w-12 cursor-pointer rounded bg-transparent" />
            <span className="font-mono text-[10px]" dir="ltr">{sel.color}</span>
            <label className="ms-auto flex items-center gap-1.5">
              <input type="checkbox" checked={!!sel.background} onChange={(e) => patch((t) => { t.background = e.target.checked ? 'rgba(0,0,0,0.55)' : '' })} className="h-4 w-4" />
              پلاک لە دواوە
            </label>
          </div>
          <SliderRow label="کەناری دەق (Border)" value={sel.borderWidth ?? 0} min={0} max={14} display={`${sel.borderWidth ?? 0}px`} onChange={(v) => patch((t) => { t.borderWidth = v })} />
          <SliderRow label="سێبەری دەق (Shadow)" value={Math.round((sel.shadow ?? 0) * 100)} min={0} max={100} display={`${Math.round((sel.shadow ?? 0) * 100)}%`} onChange={(v) => patch((t) => { t.shadow = v / 100 })} />
          {(sel.borderWidth ?? 0) > 0 && (
            <div className="flex items-center gap-2 text-xs text-white/75">
              <span>ڕەنگی کەنار:</span>
              <input type="color" value={sel.borderColor?.startsWith('#') ? sel.borderColor : '#ffffff'} onChange={(e) => patch((t) => { t.borderColor = e.target.value })} className="h-8 w-12 cursor-pointer rounded bg-transparent" />
              <span className="font-mono text-[10px]" dir="ltr">{sel.borderColor}</span>
            </div>
          )}
          <div>
            <p className="mb-1 text-xs text-white/75">جووڵە (Animation):</p>
            <div className="flex flex-wrap gap-1.5">
              {([['none', 'هیچ'], ['fade', 'دەرکەوتن'], ['pop', 'پۆپ'], ['slide', 'سلاید'], ['typewriter', 'تایپکردن']] as const).map(([id, label]) => (
                <button key={id} onClick={() => patch((t) => { t.animation = id })} className={`chip ${sel.animation === id ? 'chip-on' : ''}`}>{label}</button>
              ))}
            </div>
          </div>
          <button onClick={() => updateProject((p) => { p.texts = p.texts.filter((x) => x.id !== sel.id) }, 'دەقەکە سڕایەوە')} className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-red-500/20 px-2 py-2 text-xs font-bold text-red-200 active:scale-95">
            <IconTrash className="h-4 w-4" /> سڕینەوەی دەق
          </button>
        </section>
      )}

      <section>
        <h4 className="mb-2 text-sm font-extrabold">هەموو دەقەکان ({project.texts.length})</h4>
        <div className="space-y-1.5">
          {project.texts.map((t) => (
            <button key={t.id} onClick={() => selectText(t.id)} className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-right text-xs active:scale-[.98] ${t.id === selectedTextId ? 'border-neon/60 bg-neon/15' : 'border-white/10 bg-white/5'}`}>
              <span className="min-w-0 flex-1 truncate font-bold">{t.content}</span>
              <span className="shrink-0 font-mono text-[10px] text-white/50" dir="ltr">{t.start.toFixed(1)}s</span>
            </button>
          ))}
          {project.texts.length === 0 && <p className="text-xs text-white/50">هێشتا دەقێک نییە.</p>}
        </div>
      </section>
    </div>
  )
}

export function FilterPanel() {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  const cur = filterById(project.filterId)
  return (
    <div className="space-y-4">
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-extrabold"><IconFilter className="h-4 w-4 text-neon" /> فلتەری ڤیدیۆ</h3>
          <span className="chip chip-on">{cur.nameKu}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {FILTERS.map((f) => (
            <button key={f.id} onClick={() => updateProject((p) => { p.filterId = f.id })}
              className={`overflow-hidden rounded-xl text-right ring-2 transition active:scale-95 ${project.filterId === f.id ? 'ring-neon' : 'ring-white/10 hover:ring-white/30'}`}>
              <span className="block h-12 w-full" style={{ background: f.thumb }} />
              <span className="block bg-black/40 px-2 py-1 text-[11px] font-bold">{f.nameKu}</span>
            </button>
          ))}
        </div>
        <div className="mt-3">
          <SliderRow label="چڕی فلتەر (Intensity)" value={Math.round(project.filterIntensity * 100)} min={0} max={100} display={`${Math.round(project.filterIntensity * 100)}%`}
            onChange={(v) => updateProject((p) => { p.filterIntensity = v / 100 })} />
        </div>
      </section>

      <section className="border-t border-white/10 pt-3">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-extrabold"><IconSparkles className="h-4 w-4 text-amber2" /> پڕێسێتە ئامادەکان</h3>
        <div className="space-y-1.5">
          {PRESETS.map((pr) => (
            <button
              key={pr.id}
              onClick={() => updateProject((p) => {
                p.filterId = pr.filterId
                p.filterIntensity = pr.filterIntensity
                Object.assign(p.adjustments, { ...DEFAULT_ADJUSTMENTS, ...pr.adjustments })
                for (const eid of Object.keys(p.effects)) p.effects[eid] = { ...p.effects[eid], enabled: pr.effects.includes(eid) }
              }, `پڕێسێتی «${pr.nameKu}» جێبەجێکرا`)}
              className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-right active:scale-[.98]"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-extrabold">{pr.nameKu}</span>
                <span className="block truncate text-[11px] text-white/55">{pr.descKu}</span>
              </span>
              <span className="chip shrink-0">جێبەجێکردن</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}

export function FxPanel() {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-extrabold"><IconSparkles className="h-4 w-4 text-neon" /> کاریگەرییە تایبەتەکان</h3>
      {EFFECTS.map((e) => {
        const st = project.effects[e.id] || { enabled: false, intensity: 0.5 }
        return (
          <div key={e.id} className={`rounded-2xl border p-3 ${st.enabled ? 'border-neon/50 bg-neon/10' : 'border-white/10 bg-white/[.03]'}`}>
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold">{e.nameKu}</span>
                <span className="block text-[11px] text-white/55">{e.descKu}</span>
              </span>
              <button
                onClick={() => updateProject((p) => { p.effects[e.id] = { ...p.effects[e.id], enabled: !p.effects[e.id]?.enabled } })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${st.enabled ? 'grad-bg' : 'bg-white/15'}`}
                aria-label={e.nameKu}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${st.enabled ? 'left-0.5' : 'right-0.5'}`} style={{ insetInlineStart: undefined }} />
              </button>
            </div>
            {st.enabled && (
              <div className="mt-2">
                <SliderRow label="چڕی" value={Math.round(st.intensity * 100)} min={0} max={100} display={`${Math.round(st.intensity * 100)}%`}
                  onChange={(v) => updateProject((p) => { p.effects[e.id] = { ...p.effects[e.id], intensity: v / 100 } })} />
              </div>
            )}
          </div>
        )
      })}
      <p className="text-[11px] leading-relaxed text-white/45">هەمان کاریگەرییانە agent دەتوانێت بە ئامرازی <span className="font-mono" dir="ltr">set_effect</span> لە ڕێگەی MCPـەوە دابکات یان بکوژێنێتەوە.</p>
    </div>
  )
}

export function AdjustPanel() {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  const a = project.adjustments
  const patch = (fn: (x: typeof a) => void) => updateProject((p) => fn(p.adjustments))
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-extrabold"><IconPalette className="h-4 w-4 text-neon" /> ڕەنگ و دەرخستن</h3>
        <button onClick={() => updateProject((p) => { p.adjustments = { ...DEFAULT_ADJUSTMENTS } }, 'ڕەنگەکان ڕیسێتکران')} className="chip flex items-center gap-1"><IconReset className="h-3.5 w-3.5" /> ڕیسێت</button>
      </div>
      <div className="rounded-2xl border border-white/10 p-3" style={{ filter: buildCssFilter(project) }}>
        <div className="h-20 rounded-xl" style={{ background: 'linear-gradient(135deg,#f9a8d4,#fb923c 45%,#4338ca 80%)' }} />
        <p className="mt-1.5 text-center text-[11px] text-white/60">پێشبینینی ڕەنگ — هەمان فلتەر لەسەر سەحنه‌ی سەرەوەش دەبینیت</p>
      </div>
      <SliderRow label="گەشانەوە (Brightness)" value={a.brightness} min={0.3} max={2} step={0.02} display={a.brightness.toFixed(2)} onChange={(v) => patch((x) => { x.brightness = v })} />
      <SliderRow label="جاراوەکی (Contrast)" value={a.contrast} min={0.3} max={2} step={0.02} display={a.contrast.toFixed(2)} onChange={(v) => patch((x) => { x.contrast = v })} />
      <SliderRow label="تێربوونی ڕەنگ (Saturation)" value={a.saturation} min={0} max={2.5} step={0.02} display={a.saturation.toFixed(2)} onChange={(v) => patch((x) => { x.saturation = v })} />
      <SliderRow label="گۆڕانی ڕەنگ (Hue)" value={a.hue} min={-180} max={180} step={1} display={`${a.hue}°`} onChange={(v) => patch((x) => { x.hue = v })} />
      <SliderRow label="ڕەش و سپی (Grayscale)" value={Math.round(a.grayscale * 100)} min={0} max={100} display={`${Math.round(a.grayscale * 100)}%`} onChange={(v) => patch((x) => { x.grayscale = v / 100 })} />
      <SliderRow label="سیپیا (Sepia)" value={Math.round(a.sepia * 100)} min={0} max={100} display={`${Math.round(a.sepia * 100)}%`} onChange={(v) => patch((x) => { x.sepia = v / 100 })} />
      <SliderRow label="نەرمی (Blur)" value={a.blur} min={0} max={10} step={0.2} display={`${a.blur.toFixed(1)}px`} onChange={(v) => patch((x) => { x.blur = v })} />
    </div>
  )
}

export function AudioPanel() {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-extrabold"><IconMusic className="h-4 w-4 text-neon" /> دەنگ و مۆسیقا</h3>
      <div>
        <p className="mb-1 text-xs text-white/75">تراکی مۆسیقا:</p>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => updateProject((p) => { p.audio.music = null })} className={`chip ${!project.audio.music ? 'chip-on' : ''}`}>هیچ</button>
          {MUSIC_OPTIONS.map((m) => (
            <button key={m} onClick={() => updateProject((p) => { p.audio.music = m }, `مۆسیقا دیاریکرا: ${m}`)} className={`chip ${project.audio.music === m ? 'chip-on' : ''}`}>{m}</button>
          ))}
        </div>
      </div>
      <SliderRow label="بەرزی دەنگی گشتی" value={Math.round(project.audio.volume * 100)} min={0} max={100} display={`${Math.round(project.audio.volume * 100)}%`}
        onChange={(v) => updateProject((p) => { p.audio.volume = v / 100 })} />
      <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-bold">
        بێدەنگکردنی هەموو دەنگەکان
        <input type="checkbox" checked={project.audio.muted} onChange={(e) => updateProject((p) => { p.audio.muted = e.target.checked })} className="h-5 w-5" />
      </label>
      <p className="text-[11px] leading-relaxed text-white/50">
        دەنگی کلێپە ڤیدیۆییەکان لە دەستکاری کلێپدا (بەشی «دەستکاری») ڕێک دەخرێت. agent دەتوانێت هەموو ئەمانە بە ئامرازی <span className="font-mono" dir="ltr">set_audio</span> کۆنترۆڵ بکات.
      </p>
    </div>
  )
}

export function CaptionsPanel() {
  const project = useStudioStore((s) => s.project)
  const updateProject = useStudioStore((s) => s.updateProject)
  const time = useStudioStore((s) => s.time)
  const selectedCaptionId = useStudioStore((s) => s.selectedCaptionId)
  const selectCaption = useStudioStore((s) => s.selectCaption)
  const [draft, setDraft] = useState('')

  const addAtPlayhead = () => {
    const text = draft.trim()
    if (!text) return
    const id = uid('cap')
    updateProject((p) => { p.captions.push({ id, text, start: Math.floor(time), end: Math.floor(time) + 3 }) }, 'ژێرنووسەکە زیادکرا')
    setDraft('')
    selectCaption(id)
  }

  return (
    <div className="space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-extrabold"><IconCaption className="h-4 w-4 text-teal-300" /> ژێرنووس بە کوردی</h3>
      <section className="rounded-2xl border border-white/10 bg-white/[.03] p-3">
        <p className="mb-1.5 text-xs font-extrabold">ستایلی ژێرنووس:</p>
        <div className="flex flex-wrap gap-1.5">
          {CAPTION_STYLES.map((cs) => (
            <button key={cs.id} onClick={() => updateProject((p) => { p.captionStyle = cs.id }, `ستایلی ژێرنووس: ${cs.nameKu}`)}
              className={`chip ${project.captionStyle === cs.id ? 'chip-on' : ''}`}>{cs.nameKu}</button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-white/50">{CAPTION_STYLES.find((c) => c.id === project.captionStyle)?.descKu}</p>
      </section>
      <div className="flex gap-1.5">
        <input className="field" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="ژێرنووس لە کاتی پەخش بنووسە…" onKeyDown={(e) => { if (e.key === 'Enter') addAtPlayhead() }} />
        <button onClick={addAtPlayhead} className="grad-bg flex shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-bold text-white active:scale-95"><IconPlus className="h-4 w-4" /> زیادکردن</button>
      </div>
      <button
        onClick={() => updateProject((p) => {
          const lines = [
            'ئەمە ڤیدیۆیەکی کوردییە بە دەستی سیپان ئیفێکتس دروستکراوە',
            'AI agent دەتوانێت بە MCP هەموو دەستکارییەکان بکات',
            'تۆ تەنها سەیر بکە و چێژ لە بینین ببە',
          ]
          const t0 = Math.floor(useStudioStore.getState().time)
          lines.forEach((text, i) => p.captions.push({ id: uid('cap'), text, start: t0 + i * 3, end: t0 + i * 3 + 2.8 }))
        }, 'ژێرنووسی نموونەی کوردی زیادکرا')}
        className="w-full rounded-xl border border-teal-300/30 bg-teal-400/10 px-3 py-2 text-xs font-bold text-teal-100 active:scale-95"
      >
        زیادکردنی ٣ ژێرنووسی نموونەی کوردی
      </button>

      <div className="space-y-2">
        {project.captions.map((c) => (
          <div key={c.id} className={`rounded-xl border p-2.5 ${c.id === selectedCaptionId ? 'border-teal-300/50 bg-teal-400/10' : 'border-white/10 bg-white/[.03]'}`}>
            <div className="flex items-center gap-1.5" onClick={() => selectCaption(c.id)}>
              <input
                key={`${c.id}-${c.text}`} defaultValue={c.text} className="field min-w-0 flex-1 py-1.5 text-xs"
                onBlur={(e) => { const v = e.target.value; if (v !== c.text) updateProject((p) => { const x = p.captions.find((y) => y.id === c.id); if (x) x.text = v }) }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
              />
              <button
                onClick={() => updateProject((p) => { p.captions = p.captions.filter((x) => x.id !== c.id) }, 'ژێرنووسەکە سڕایەوە')}
                className="btn-icon !h-8 !w-8 text-red-300" title="سڕینەوە"
              >
                <IconTrash className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <label className="text-[10px] text-white/55">
                دەستپێک
                <input type="number" step={0.5} min={0} defaultValue={c.start} className="field mt-0.5 py-1 font-mono text-[11px]" dir="ltr"
                  onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) updateProject((p) => { const x = p.captions.find((y) => y.id === c.id); if (x) { x.start = Math.max(0, v); if (x.end <= x.start) x.end = x.start + 1 } }) }} />
              </label>
              <label className="text-[10px] text-white/55">
                کۆتایی
                <input type="number" step={0.5} min={0} defaultValue={c.end} className="field mt-0.5 py-1 font-mono text-[11px]" dir="ltr"
                  onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) updateProject((p) => { const x = p.captions.find((y) => y.id === c.id); if (x) { x.end = Math.max(x.start + 0.3, v) } }) }} />
              </label>
            </div>
          </div>
        ))}
        {project.captions.length === 0 && <p className="text-xs text-white/50">هێشتا ژێرنووس نییە.</p>}
      </div>
    </div>
  )
}

/** Panel registry shared by the desktop aside and the mobile bottom sheet. */
export const PANEL_COMPONENTS: Record<PanelTab, () => JSX.Element> = {
  media: MediaPanel,
  clip: ClipPanel,
  text: TextPanel,
  filter: FilterPanel,
  fx: FxPanel,
  adjust: AdjustPanel,
  audio: AudioPanel,
  captions: CaptionsPanel,
}

export const PANEL_TITLES: Record<PanelTab, string> = {
  media: 'میدیا',
  clip: 'دەستکاری',
  text: 'دەق',
  filter: 'فلتەر',
  fx: 'کاریگەری',
  adjust: 'ڕەنگ',
  audio: 'دەنگ',
  captions: 'ژێرنووس',
}
