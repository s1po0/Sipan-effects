import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import type { PieceKind } from '../types'
import { IconClose } from './Icons'

const OPTIONS: Array<{ kind: PieceKind; glyph: string }> = [
  { kind: 'q', glyph: '♕' },
  { kind: 'r', glyph: '♖' },
  { kind: 'b', glyph: '♗' },
  { kind: 'n', glyph: '♘' },
]

export function PromotionPicker() {
  const pending = useGameStore((s) => s.promotionPending)
  const choose = useGameStore((s) => s.choosePromotion)
  const cancel = useGameStore((s) => s.cancelPromotion)
  if (!pending) return null

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="glass w-full max-w-sm rounded-3xl p-5 text-center">
        <div className="flex items-center justify-between">
          <h2 className="gold-text text-lg font-extrabold">{t.promotion}</h2>
          <button onClick={cancel} className="rounded-lg p-1 text-amber-100/60 active:scale-90">
            <IconClose />
          </button>
        </div>
        <p className="mt-1 text-xs text-amber-100/65">{t.promoteTo}</p>
        <div className="mt-4 grid grid-cols-4 gap-2">
          {OPTIONS.map(({ kind, glyph }) => (
            <button
              key={kind}
              onClick={() => choose(kind)}
              className="btn-gold flex flex-col items-center gap-1 rounded-2xl py-3 transition active:scale-95"
            >
              <span className="text-3xl leading-none text-amber-100">{glyph}</span>
              <span className="text-[11px] font-bold">{t.pieces[kind].name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
