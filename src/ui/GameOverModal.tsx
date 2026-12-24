import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import { IconFlame, IconRefresh } from './Icons'

export function GameOverModal() {
  const gameOver = useGameStore((s) => s.gameOver)
  const online = useGameStore((s) => s.online)
  const newGame = useGameStore((s) => s.newGame)

  if (!gameOver) return null

  let title: string = t.draw
  let desc = ''
  let isKawa = false
  if (gameOver.kind === 'checkmate') {
    isKawa = gameOver.winner === 'w'
    title = isKawa ? t.kawaWins : t.zahhakWins
    desc = isKawa ? t.kawaWinsDesc : t.zahhakWinsDesc
  } else if (gameOver.kind === 'stalemate') {
    title = t.stalemate
  } else if (gameOver.reason === 'resign') {
    isKawa = gameOver.winner === 'w'
    title = isKawa ? t.kawaWins : t.zahhakWins
    desc = t.opponentResigned
  } else if (gameOver.reason === 'repetition') title = t.drawRepetition
  else if (gameOver.reason === 'fifty') title = t.drawFifty
  else if (gameOver.reason === 'insufficient') title = t.drawInsufficient

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]">
      <div className="glass w-full max-w-sm rounded-3xl p-6 text-center shadow-glow">
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${
          isKawa ? 'bg-amber-500/20 text-amber-300' : 'bg-red-700/25 text-red-300'
        }`}>
          <IconFlame className="h-8 w-8" />
        </div>
        <h2 className={`mt-4 text-2xl font-extrabold ${isKawa ? 'gold-text' : 'ember-text'}`}>{title}</h2>
        {desc && <p className="mt-2 text-xs leading-relaxed text-amber-100/70">{desc}</p>}
        {online?.status === 'finished' && (
          <p className="mt-3 rounded-xl bg-black/25 py-2 text-[11px] text-amber-200/75" dir="ltr">
            {online.code}
          </p>
        )}
        {online?.status !== 'finished' && (
          <button
            onClick={() => newGame()}
            className="btn-gold mt-5 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold shadow-glow transition active:scale-95"
          >
            <IconRefresh className="h-4 w-4" />
            {t.playAgain}
          </button>
        )}
      </div>
    </div>
  )
}
