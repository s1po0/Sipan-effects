import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import type { AILevel, GameMode } from '../types'
import { IconCpu, IconGlobe, IconRefresh, IconTop, IconUndo, IconUsers } from './Icons'

export function ControlDock({ onOpenOnline }: { onOpenOnline: () => void }) {
  const mode = useGameStore((s) => s.mode)
  const level = useGameStore((s) => s.level)
  const topView = useGameStore((s) => s.topView)
  const historyLen = useGameStore((s) => s.history.length)
  const gameOver = useGameStore((s) => s.gameOver)
  const online = useGameStore((s) => s.online)
  const setMode = useGameStore((s) => s.setMode)
  const setLevel = useGameStore((s) => s.setLevel)
  const newGame = useGameStore((s) => s.newGame)
  const undo = useGameStore((s) => s.undo)
  const toggleTopView = useGameStore((s) => s.toggleTopView)

  const chooseMode = (m: GameMode) => {
    if (m === 'online') {
      setMode('online')
      onOpenOnline()
      return
    }
    if (mode !== m) newGame({ mode: m })
  }

  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-[max(0.6rem,env(safe-area-inset-bottom))] z-20 flex justify-center sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2">
      <div className="pointer-events-auto glass w-full max-w-md rounded-2xl px-2.5 py-2 sm:w-auto sm:min-w-[440px]">
        {/* Mode tabs */}
        <div className="flex items-center gap-1.5">
          {([
            { m: 'ai' as const, label: t.vsAI, icon: <IconCpu className="h-4 w-4" /> },
            { m: 'local' as const, label: t.twoPlayers, icon: <IconUsers className="h-4 w-4" /> },
            { m: 'online' as const, label: t.online, icon: <IconGlobe className="h-4 w-4" /> },
          ]).map(({ m, label, icon }) => (
            <button
              key={m}
              onClick={() => chooseMode(m)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-bold transition active:scale-95 ${
                mode === m
                  ? 'btn-gold shadow-glow'
                  : 'text-amber-100/60 hover:text-amber-100/90'
              }`}
            >
              {icon}
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* AI level chips */}
        {mode === 'ai' && (
          <div className="mt-2 flex items-center gap-1 rounded-xl bg-black/25 p-1">
            <span className="px-2 text-[10px] font-semibold text-amber-100/55">{t.level}</span>
            {([1, 2, 3, 4] as AILevel[]).map((lv) => (
              <button
                key={lv}
                onClick={() => setLevel(lv)}
                className={`flex-1 rounded-lg py-1.5 text-[10px] font-bold transition active:scale-95 ${
                  level === lv ? 'bg-amber-400/25 text-amber-200 ring-1 ring-amber-400/50' : 'text-amber-100/50'
                }`}
              >
                {t.levels[lv]}
              </button>
            ))}
          </div>
        )}

        {/* Online room badge */}
        {mode === 'online' && online && (
          <div className="mt-2 flex items-center justify-between rounded-xl bg-black/25 px-3 py-1.5 text-[10px] text-amber-100/80">
            <span>{online.mySide === 'w' ? t.youWhite : t.youBlack}</span>
            <span className="font-mono tracking-widest text-amber-300" dir="ltr">{online.code}</span>
          </div>
        )}

        {/* Actions */}
        <div className="mt-2 flex items-center gap-1.5">
          <button
            onClick={undo}
            disabled={!historyLen || mode === 'online'}
            className="glass-soft flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold text-amber-100/85 transition active:scale-95 disabled:opacity-35"
          >
            <IconUndo className="h-4 w-4" />
            <span>{t.undo}</span>
          </button>
          <button
            onClick={toggleTopView}
            className={`glass-soft flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold transition active:scale-95 ${
              topView ? 'text-amber-300 ring-1 ring-amber-400/50' : 'text-amber-100/85'
            }`}
          >
            <IconTop className="h-4 w-4" />
            <span>{topView ? t.normalView : t.topView}</span>
          </button>
          <button
            onClick={() => newGame()}
            className="btn-gold flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-bold transition active:scale-95"
          >
            <IconRefresh className="h-4 w-4" />
            <span>{t.newGame}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
