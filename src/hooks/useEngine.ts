import { useEffect, useRef } from 'react'
import { engine } from '../engine/stockfish'
import { useGameStore } from '../store/useGameStore'
import type { AILevel } from '../types'

let searchToken = 0

/**
 * Lazily boots Stockfish lite single-threaded WASM only when needed:
 * for AI moves or for Living Sky evaluations in 2-player / online games.
 */
export function useEngine() {
  const mode = useGameStore((s) => s.mode)
  const level = useGameStore((s) => s.level)
  const fen = useGameStore((s) => s.chess.fen())
  const animation = useGameStore((s) => s.animation)
  const gameOver = useGameStore((s) => s.gameOver)
  const aiThinking = useGameStore((s) => s.aiThinking)
  const skyEnabled = useGameStore((s) => s.skyEnabled)
  const lowQuality = useGameStore((s) => s.lowQuality)
  const evalTimer = useRef<number | null>(null)

  useEffect(() => {
    engine.setEvalListener((info) => {
      const s = useGameStore.getState()
      if (s.skyEnabled) s.setEval(info.whiteScore, info.text)
    })
    return () => engine.setEvalListener(null)
  }, [])

  // Invalidate any in-flight AI answer when the player undoes or starts a new game.
  useEffect(() => useGameStore.subscribe((state, prev) => {
    if (state.history.length < prev.history.length) searchToken++
  }), [])

  // Cancel in-flight AI searches when the game mode or level changes.
  useEffect(() => {
    searchToken++
    engine.cancel()
    useGameStore.getState().setAiThinking(false)
  }, [mode, level])

  // AI turn
  useEffect(() => {
    const s = useGameStore.getState()
    if (mode !== 'ai' || s.chess.turn() !== 'b' || gameOver || animation || aiThinking) return
    const token = ++searchToken
    s.setAiThinking(true)
    const myFen = fen
    const myLevel = level as AILevel
    const run = async () => {
      try {
        const move = await engine.bestMove(myFen, myLevel)
        if (token !== searchToken) return
        const cur = useGameStore.getState()
        if (cur.mode !== 'ai' || cur.chess.fen() !== myFen || cur.gameOver) return
        if (move) {
          cur.commitMove(move.from, move.to, move.promotion)
          // Refresh the sky from White's perspective for the new position.
          void engine.evaluate(cur.chess.fen(), useGameStore.getState().lowQuality ? 6 : 8).catch(() => {})
        }
      } catch (err) {
        console.warn('[Newroz] engine search failed', err)
      } finally {
        if (token === searchToken) useGameStore.getState().setAiThinking(false)
      }
    }
    void run()
  }, [mode, level, fen, animation, gameOver, aiThinking])

  // Living Sky evaluation in non-AI modes (no moves played by the engine)
  useEffect(() => {
    if (mode === 'ai' || !skyEnabled) {
      if (!skyEnabled) useGameStore.getState().setEval(0, '0.0')
      return
    }
    if (evalTimer.current) window.clearTimeout(evalTimer.current)
    evalTimer.current = window.setTimeout(() => {
      void engine.evaluate(fen, lowQuality ? 6 : 9).catch(() => {})
    }, 220)
    return () => {
      if (evalTimer.current) window.clearTimeout(evalTimer.current)
    }
  }, [mode, fen, skyEnabled, lowQuality])
}
