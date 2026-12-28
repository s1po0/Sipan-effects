import { useEffect, useMemo, useState } from 'react'
import type { CharacterMode, CharacterOverlay } from '../types'
import {
  EYE_COLORS, HAIR_COLORS, PEOPLE, SKIN_TONES, makeCharacter, personById, projectDuration, uid,
} from '../model/catalog'
import { personThumbnail } from '../character/scene'
import { useStudioStore } from '../store/useStudioStore'
import { IconCopy, IconFlip, IconPerson, IconPlus, IconTrash } from './Icons'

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
      <input type="range" min={props.min} max={props.max} step={props.step ?? 1} value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))} className="w-full" dir="ltr" />
    </label>
  )
}

function ColorRow(props: {
  label: string; value: string; presets?: string[]; onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-xs text-white/75">{props.label}</span>
      <input type="color" value={props.value} onChange={(e) => props.onChange(e.target.value)}
        className="h-8 w-10 shrink-0 cursor-pointer rounded-lg border border-white/20 bg-transparent p-0.5" aria-label={props.label} />
      <div className="flex flex-wrap gap-1.5">
        {(props.presets || []).map((hex) => (
          <button
            key={hex}
            onClick={() => props.onChange(hex)}
            className={`h-6 w-6 rounded-full border-2 transition active:scale-90 ${props.value.toLowerCase() === hex.toLowerCase() ? 'border-white' : 'border-white/25'}`}
            style={{ background: hex }}
            title={hex}
          />
        ))}
      </div>
    </div>
  )
}

const MODES: { id: CharacterMode; label: string }[] = [
  { id: 'drop', label: 'فیزیا (کەوتن و هەڵگەڕە)' },
  { id: 'walk', label: 'ڕۆیشتن' },
  { id: 'still', label: 'وەستان' },
]

export function CharacterPanel() {
  const project = useStudioStore((s) => s.project)
  const time = useStudioStore((s) => s.time)
  const selectedId = useStudioStore((s) => s.selectedCharacterId)
  const selectCharacter = useStudioStore((s) => s.selectCharacter)
  const updateProject = useStudioStore((s) => s.updateProject)
  const notify = useStudioStore((s) => s.notify)
  const [thumbs, setThumbs] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    void (async () => {
      const out: Record<string, string> = {}
      for (const p of PEOPLE) {
        try { out[p.id] = await personThumbnail(p.id, p) } catch { /* thumbnail optional */ }
        if (!alive) return
      }
      if (alive) setThumbs(out)
    })()
    return () => { alive = false }
  }, [])

  const chars = project.characters || []
  const sel: CharacterOverlay | null = useMemo(
    () => chars.find((c) => c.id === selectedId) || chars[0] || null,
    [chars, selectedId],
  )
  const duration = projectDuration(project)

  const patchSel = (patch: Partial<CharacterOverlay>, msg?: string) => {
    if (!sel) return
    updateProject((p) => {
      const c = (p.characters || []).find((x) => x.id === sel.id)
      if (c) Object.assign(c, patch)
    }, msg)
  }

  const addPerson = (personId: string) => {
    const remaining = Math.max(1.5, duration - time)
    const ch = makeCharacter({
      personId,
      start: Math.max(0, time),
      duration: Math.min(5, remaining),
      x: 50,
      y: personById(personId).id === 'waldo' ? 52 : 55,
    })
    updateProject((p) => { p.characters.push(ch) }, 'مرۆڤێکی 3D زیادکرا')
    selectCharacter(ch.id)
  }

  const duplicateSel = () => {
    if (!sel) return
    const copy = makeCharacter({ ...sel, id: uid('char'), x: Math.min(90, sel.x + 8), start: sel.start + 0.4 })
    updateProject((p) => { p.characters.push(copy) }, 'کۆپی دروستکرا')
    selectCharacter(copy.id)
  }

  const removeSel = () => {
    if (!sel) return
    updateProject((p) => { p.characters = (p.characters || []).filter((x) => x.id !== sel.id) }, 'مرۆڤەکە سڕایەوە')
    selectCharacter(null)
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-white/80">
          <IconPerson className="h-4 w-4" /> مرۆڤێک هەڵبژێرە و زیاد بکە
        </p>
        <div className="grid grid-cols-4 gap-2">
          {PEOPLE.map((p) => (
            <button
              key={p.id}
              onClick={() => addPerson(p.id)}
              className="group overflow-hidden rounded-xl border border-white/10 bg-white/5 transition hover:border-neon/60 active:scale-95"
              title={`${p.nameKu} — زیادکردن`}
            >
              {thumbs[p.id] ? (
                <img src={thumbs[p.id]} alt={p.nameKu} className="h-20 w-full object-contain p-1" draggable={false} />
              ) : (
                <span className="grid h-20 place-items-center text-white/40"><IconPerson className="h-8 w-8" /></span>
              )}
              <span className="flex items-center justify-center gap-1 pb-1.5 text-[10px] font-bold text-white/75">
                <IconPlus className="h-3 w-3" />{p.nameKu}
              </span>
            </button>
          ))}
        </div>
      </div>

      {chars.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chars.map((c, i) => (
            <button
              key={c.id}
              onClick={() => selectCharacter(c.id)}
              className={`chip ${sel?.id === c.id ? 'chip-on' : ''}`}
            >
              {personById(c.personId).nameKu} {chars.length > 1 ? `#${i + 1}` : ''}
            </button>
          ))}
        </div>
      )}

      {!sel ? (
        <p className="rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-white/55">
          هێشتا هیچ مرۆڤێکی 3D نییە. لە سەرەوە کەسێک هەڵبژێرە — دەکەوێتە سەر ڤیدیۆکە بە فیزیای کەوتن و هەڵگەڕە، وە دەتوانیت پێست، قژ، چاو، کراس و پانتۆڵی بگۆڕیت.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            <button onClick={duplicateSel} className="btn-icon" title="کۆپی (دووبارەکردنەوە)"><IconCopy className="h-4 w-4" /></button>
            <button onClick={() => patchSel({ flipX: !sel.flipX })} className={`btn-icon ${sel.flipX ? 'border-neon/60 text-neon' : ''}`} title="وەگەڕاندنەوەی ئاسۆیی"><IconFlip className="h-4 w-4" /></button>
            <button onClick={removeSel} className="btn-icon hover:!text-red-300" title="سڕینەوە"><IconTrash className="h-4 w-4" /></button>
            <span className="ms-auto text-[11px] text-white/45">{personById(sel.personId).nameKu}</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => patchSel({ mode: m.id }, m.id === 'drop' ? 'فیزیا: کەوتن لە سەرەوە' : m.id === 'walk' ? 'ڕۆیشتن دەستیپێکرد' : undefined)}
                className={`rounded-lg px-1 py-1.5 text-[11px] font-bold transition active:scale-95 ${sel.mode === m.id ? 'grad-bg text-white' : 'bg-white/5 text-white/60'}`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <SliderRow label="دەستپێکردن" value={sel.start} min={0} max={Math.max(0.1, duration - 0.3)} step={0.1} display={`${sel.start.toFixed(1)}s`} onChange={(v) => patchSel({ start: v })} />
          <SliderRow label="ماوە" value={sel.duration} min={0.4} max={60} step={0.2} display={`${sel.duration.toFixed(1)}s`} onChange={(v) => patchSel({ duration: v })} />
          <SliderRow label="قەبارە" value={sel.scale} min={0.12} max={1.6} step={0.01} display={`${Math.round(sel.scale * 100)}%`} onChange={(v) => patchSel({ scale: v })} />
          <SliderRow label="شوێن ئاسۆیی (چەپ–ڕاست)" value={sel.x} min={0} max={100} step={0.5} display={`${Math.round(sel.x)}%`} onChange={(v) => patchSel({ x: v })} />
          <SliderRow label={sel.mode === 'drop' ? 'بەرزیی دەستپێک' : 'شوێن ستوونی'} value={sel.y} min={2} max={100} step={0.5} display={`${Math.round(sel.y)}%`} onChange={(v) => patchSel({ y: v })} />

          {sel.mode === 'walk' && (
            <SliderRow label="خێرای ڕۆیشتن (نێگەتیڤ = بۆ چەپ)" value={sel.vx} min={-60} max={60} step={1} display={`${sel.vx}%/s`} onChange={(v) => patchSel({ vx: v })} />
          )}
          {sel.mode === 'drop' && (
            <>
              <SliderRow label="خێرای هاوێتن ئاسۆیی" value={sel.vx} min={-80} max={80} step={1} display={`${sel.vx}%/s`} onChange={(v) => patchSel({ vx: v })} />
              <SliderRow label="خێرای هەڵدەری سەرەکی (نێگەتیڤ = بۆ سەرەوە)" value={sel.vy} min={-300} max={150} step={2} display={`${sel.vy}%/s`} onChange={(v) => patchSel({ vy: v })} />
              <SliderRow label="کێشکردن (Gravity)" value={sel.gravity} min={0} max={600} step={5} display={`${sel.gravity}`} onChange={(v) => patchSel({ gravity: v })} />
              <SliderRow label="هەڵگەڕە (Bounce)" value={sel.bounce} min={0} max={0.95} step={0.05} display={`${Math.round(sel.bounce * 100)}%`} onChange={(v) => patchSel({ bounce: v })} />
              <SliderRow label="سووڕانەوە لە کەوتنەدا" value={sel.spin} min={-360} max={360} step={5} display={`${sel.spin}°/s`} onChange={(v) => patchSel({ spin: v })} />
              <SliderRow label="ئاستی زەوی (قاچ لەوێ دەوەستێت)" value={sel.groundY} min={30} max={105} step={1} display={`${sel.groundY}%`} onChange={(v) => patchSel({ groundY: v })} />
            </>
          )}

          <SliderRow label="ڕووناکی (Opacity)" value={sel.opacity} min={0} max={1} step={0.05} display={`${Math.round(sel.opacity * 100)}%`} onChange={(v) => patchSel({ opacity: v })} />

          <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <p className="text-xs font-bold text-white/85">ڕەنگەکانی جەستە</p>
            <ColorRow label="پێست" value={sel.skin} presets={SKIN_TONES} onChange={(v) => patchSel({ skin: v })} />
            <ColorRow label="قژ" value={sel.hair} presets={HAIR_COLORS} onChange={(v) => patchSel({ hair: v })} />
            <ColorRow label="چاو" value={sel.eyes} presets={EYE_COLORS} onChange={(v) => patchSel({ eyes: v })} />
            <ColorRow label="کراس" value={sel.shirt} onChange={(v) => patchSel({ shirt: v })} />
            <ColorRow label="پانتۆڵ" value={sel.pants} onChange={(v) => patchSel({ pants: v })} />
            <ColorRow label="پێڵاو" value={sel.shoes} onChange={(v) => patchSel({ shoes: v })} />
            <button
              onClick={() => patchSel({ waldoPattern: !sel.waldoPattern })}
              className={`chip ${sel.waldoPattern ? 'chip-on' : ''}`}
            >
              خەتخەتی والدۆ لە کراسەکەدا {sel.waldoPattern ? '✓' : ''}
            </button>
          </div>

          <p className="text-[10px] leading-relaxed text-white/35">
            مرۆڤە 3D ـەکان لە «Lowpoly People + Waldo» ـی Loïc Norgeot ـەوە (Sketchfab)، بە مۆڵەتی CC-BY 4.0.
          </p>
        </div>
      )}
    </div>
  )
}

