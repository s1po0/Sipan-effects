import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import type { PieceKind, Side } from '../types'
import { IconClose } from './Icons'

const GLYPH: Record<Side, Record<PieceKind, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
}

export function HistoryDrawer() {
  const open = useGameStore((s) => s.historyOpen)
  const setOpen = useGameStore((s) => s.setHistoryOpen)
  const history = useGameStore((s) => s.history)
  const byWhite = useGameStore((s) => s.capturedByWhite)
  const byBlack = useGameStore((s) => s.capturedByBlack)

  if (!open) return null

  const rows: Array<{ n: number; w?: string; b?: string }> = []
  for (const h of history) {
    let row = rows.find((r) => r.n === h.moveNumber)
    if (!row) {
      row = { n: h.moveNumber }
      rows.push(row)
    }
    if (h.color === 'w') row.w = h.san
    else row.b = h.san
  }

  return (
    <div className="absolute inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div
        className="glass relative flex h-full w-[min(86vw,360px)] flex-col rounded-r-none border-r-0 p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3">
          <h2 className="gold-text text-base font-extrabold">{t.history}</h2>
          <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-amber-100/60 active:scale-90">
            <IconClose />
          </button>
        </div>

        {/* Captured pieces */}
        <div className="space-y-1.5 rounded-xl bg-black/25 p-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-[10px] text-amber-200/70">{t.whiteArmy}</span>
            <div className="flex flex-wrap gap-0.5" dir="ltr">
              {byBlack.length ? byBlack.map((p, i) => <span key={i} className="text-base leading-none text-amber-100">{GLYPH.w[p]}</span>) : <span className="text-amber-100/25">—</span>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-20 shrink-0 text-[10px] text-red-300/75">{t.blackArmy}</span>
            <div className="flex flex-wrap gap-0.5" dir="ltr">
              {byWhite.length ? byWhite.map((p, i) => <span key={i} className="text-base leading-none text-red-200">{GLYPH.b[p]}</span>) : <span className="text-amber-100/25">—</span>}
            </div>
          </div>
        </div>

        {/* Move list */}
        <div className="no-scrollbar mt-3 flex-1 space-y-1 overflow-y-auto pl-1">
          {rows.length === 0 && <p className="py-8 text-center text-xs text-amber-100/40">{t.cameraHint}</p>}
          {rows.map((r) => (
            <div key={r.n} className="flex items-center gap-1 rounded-lg bg-black/15 px-2 py-1.5 text-xs" dir="ltr">
              <span className="w-6 text-right font-mono text-[10px] text-amber-300/50">{r.n}.</span>
              <span className="flex-1 font-mono font-semibold text-amber-100">{r.w ?? ''}</span>
              <span className="flex-1 font-mono font-semibold text-red-200/90">{r.b ?? ''}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
