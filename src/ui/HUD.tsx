import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import { IconFlame, IconGear, IconHistory, IconSky } from './Icons'

function statusText() {
  const s = useGameStore.getState()
  if (s.gameOver) {
    if (s.gameOver.kind === 'checkmate') return s.gameOver.winner === 'w' ? t.kawaWins : t.zahhakWins
    if (s.gameOver.kind === 'stalemate') return t.stalemate
    if (s.gameOver.reason === 'repetition') return t.drawRepetition
    if (s.gameOver.reason === 'fifty') return t.drawFifty
    if (s.gameOver.reason === 'insufficient') return t.drawInsufficient
    return t.draw
  }
  if (s.aiThinking) return t.thinking
  if (s.checkSquare) return t.check
  if (s.mode === 'ai') return s.chess.turn() === 'w' ? t.yourTurn : t.zahhakTurn
  if (s.mode === 'local') return s.chess.turn() === 'w' ? t.kawaTurn : t.zahhakTurn
  if (s.online?.status === 'waiting') return t.waiting
  return s.online?.mySide === s.chess.turn() ? t.yourTurn : (s.online?.mySide === 'w' ? t.zahhakTurn : t.kawaTurn)
}

export function HUD() {
  const mode = useGameStore((s) => s.mode)
  const skyEnabled = useGameStore((s) => s.skyEnabled)
  const evalWhite = useGameStore((s) => s.evalWhite)
  const evalText = useGameStore((s) => s.evalText)
  const checkSquare = useGameStore((s) => s.checkSquare)
  const gameOver = useGameStore((s) => s.gameOver)
  const online = useGameStore((s) => s.online)
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen)
  const setHistoryOpen = useGameStore((s) => s.setHistoryOpen)
  const toggleSky = useGameStore((s) => s.toggleSky)

  const whitePct = 50 + evalWhite * 46
  const evalLabel = Math.abs(evalWhite) < 0.06 ? t.evalEven : evalWhite > 0 ? t.evalWhite : t.evalBlack

  return (
    <>
      {/* Top bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
        <div className="pointer-events-auto glass rounded-2xl px-3.5 py-2 sm:px-4">
          <div className="flex items-center gap-2">
            <IconFlame className="h-5 w-5 text-amber-400 shrink-0" />
            <h1 className="gold-text text-base font-extrabold tracking-tight sm:text-lg">{t.title}</h1>
          </div>
          <p className="mt-0.5 text-[10px] text-amber-100/55 sm:text-xs">{t.subtitle}</p>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={toggleSky}
            aria-label={t.livingSky}
            className={`glass flex h-10 w-10 items-center justify-center rounded-xl transition ${skyEnabled ? 'text-amber-300' : 'text-stone-400 opacity-70'}`}
          >
            <IconSky />
          </button>
          <button
            onClick={() => setHistoryOpen(true)}
            aria-label={t.history}
            className="glass flex h-10 w-10 items-center justify-center rounded-xl text-amber-200/90 transition active:scale-95"
          >
            <IconHistory />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label={t.settings}
            className="glass flex h-10 w-10 items-center justify-center rounded-xl text-amber-200/90 transition active:scale-95"
          >
            <IconGear />
          </button>
        </div>
      </header>

      {/* Status pill */}
      <div className="pointer-events-none absolute inset-x-0 top-[max(4.6rem,calc(env(safe-area-inset-top)+4.2rem))] z-20 flex justify-center px-3">
        <div
          className={`glass-soft flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold sm:text-xs ${
            gameOver
              ? 'text-amber-200 border-amber-400/50'
              : checkSquare
                ? 'text-red-300 border-red-500/60 animate-pulse'
                : 'text-amber-100/85'
          }`}
        >
          {(checkSquare || gameOver?.winner === 'w') && <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_#f00]" />}
          <span>{statusText()}</span>
          {mode === 'online' && online && (
            <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200" dir="ltr">
              {online.code}
            </span>
          )}
        </div>
      </div>

      {/* Living Sky evaluation gauge */}
      {skyEnabled && (
        <div className="pointer-events-none absolute left-2.5 top-1/2 z-20 -translate-y-1/2 sm:left-4">
          <div className="flex flex-col items-center gap-1.5">
            <span className="rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-red-300" dir="ltr">Z</span>
            <div className="relative h-28 w-2.5 overflow-hidden rounded-full border border-amber-300/35 bg-[#171018] shadow-lg sm:h-36 sm:w-3">
              <div
                className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#f5d28a] to-[#d9a441] transition-all duration-700"
                style={{ height: `${whitePct}%` }}
              />
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/30" />
            </div>
            <span className="rounded-md bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-amber-200" dir="ltr">K</span>
            <span className="mt-0.5 rounded-md bg-black/55 px-1 py-0.5 font-mono text-[9px] text-amber-100/80" dir="ltr">
              {evalText}
            </span>
            <span className="text-[8px] text-amber-100/45">{evalLabel}</span>
          </div>
        </div>
      )}
    </>
  )
}
