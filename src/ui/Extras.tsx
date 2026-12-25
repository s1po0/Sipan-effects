import { Chess, type Square } from 'chess.js'
import { useRef, useState } from 'react'
import { useGameStore } from '../store/useGameStore'
import type { Side } from '../types'

/** Mate-in-one chapters of the Kawa legend. */
export const CHAPTERS = [
  { title: '١. دەرگای کۆشک', text: 'کاوە دەگاتە دەرگای زەحاک. بە یەک جووڵە ماتی بکە.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1' },
  { title: '٢. ئەسپی چیا', text: 'ئەسپەکە ڕێگایەک دەزانێت کە کەس نایزانێت.', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1' },
  { title: '٣. ئاگری پیر', text: 'شاژن و فیل بەیەکەوە تاریکی دەبڕن.', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4' },
  { title: '٤. چەکوشی کاوە', text: 'دوا لێدان. زەحاک هیچ ڕێگایەکی نییە.', fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1' },
]

/** Loads a position into the running game (move history starts over from here). */
function loadFen(fen: string) {
  useGameStore.getState().chess.load(fen)
  useGameStore.setState({
    history: [], selected: null, legalTargets: [], animation: null, lastMove: null,
    checkSquare: null, gameOver: null, flipped: false,
  })
}

/** Newroz power: once per side, call a fallen pawn back to an empty square of its own second rank. */
function revive(side: Side): boolean {
  const { chess } = useGameStore.getState()
  if (chess.board().flat().filter((p) => p?.type === 'p' && p.color === side).length >= 8) return false
  const rank = side === 'w' ? '2' : '7'
  for (const file of 'decfbgah') {
    const sq = `${file}${rank}` as Square
    if (chess.get(sq)) continue
    const next = new Chess(chess.fen())
    next.put({ type: 'p', color: side }, sq)
    if (next.inCheck()) continue // the power may not leave your own king in check
    const parts = next.fen().split(' ')
    parts[1] = side === 'w' ? 'b' : 'w'
    parts[3] = '-'
    if (new Chess(parts.join(' ')).inCheck()) continue // nor give an instant check
    loadFen(parts.join(' '))
    return true
  }
  return false
}

export function Extras() {
  const [open, setOpen] = useState(false)
  const [chapter, setChapter] = useState<number | null>(null)
  const [power, setPower] = useState(false)
  const chess = useGameStore((s) => s.chess)
  const mode = useGameStore((s) => s.mode)
  const gameOver = useGameStore((s) => s.gameOver)
  const animation = useGameStore((s) => s.animation)
  const history = useGameStore((s) => s.history)
  const used = useRef<{ game: unknown; sides: Set<Side> }>({ game: null, sides: new Set() })
  const storyGame = useRef<unknown>(null)
  if (used.current.game !== chess) used.current = { game: chess, sides: new Set() }

  const start = (i: number) => {
    useGameStore.getState().newGame({ mode: 'local', silent: true })
    loadFen(CHAPTERS[i].fen)
    storyGame.current = useGameStore.getState().chess
    setChapter(i)
    setPower(false)
    setOpen(false)
  }

  const inStory = chapter !== null && mode === 'local' && storyGame.current === chess // a new game leaves the story
  const solved = inStory && gameOver?.kind === 'checkmate' && gameOver.winner === 'w'
  const failed = inStory && !animation && history.length > 0 && !solved
  const turn = chess.turn()
  const canPower = power && !inStory && (mode === 'local' || (mode === 'ai' && turn === 'w')) &&
    !gameOver && !animation && !used.current.sides.has(turn)

  const btn = 'glass rounded-xl px-3 py-2 text-[11px] font-bold text-amber-200 active:scale-95'
  return (
    <>
      <div className="absolute right-2.5 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
        <button className={btn} onClick={() => setOpen(true)}>چیرۆک</button>
        {!inStory && mode !== 'online' && (
          <button className={`${btn} ${power ? 'ring-1 ring-amber-400' : 'opacity-70'}`} onClick={() => setPower(!power)}>
            مۆدی هێز
          </button>
        )}
        {canPower && (
          <button className="btn-gold rounded-xl px-3 py-2 text-[11px] font-bold"
            onClick={() => { if (revive(turn)) used.current.sides.add(turn) }}>
            گەڕاندنەوەی سەرباز
          </button>
        )}
      </div>

      {inStory && (
        <div className="glass absolute inset-x-6 top-40 z-20 rounded-2xl p-3 text-center text-[11px] text-amber-100">
          <div className="font-bold text-amber-300">{CHAPTERS[chapter].title}</div>
          <div className="mt-1">{solved ? 'سەرکەوتیت!' : failed ? 'ئەمە مات نەبوو.' : CHAPTERS[chapter].text}</div>
          <div className="mt-2 flex justify-center gap-2">
            {failed && <button className={btn} onClick={() => start(chapter)}>دووبارە</button>}
            {solved && chapter < CHAPTERS.length - 1 && <button className={btn} onClick={() => start(chapter + 1)}>قۆناغی دواتر</button>}
            <button className={btn} onClick={() => { setChapter(null); useGameStore.getState().newGame({ mode: 'ai' }) }}>دەرچوون</button>
          </div>
        </div>
      )}

      {open && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-5" onClick={() => setOpen(false)}>
          <div className="glass w-full max-w-sm space-y-2 rounded-3xl p-4">
            <h2 className="gold-text text-center text-lg font-extrabold">داستانی کاوە</h2>
            {CHAPTERS.map((c, i) => (
              <button key={c.title} className={`${btn} w-full`} onClick={() => start(i)}>{c.title}</button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
