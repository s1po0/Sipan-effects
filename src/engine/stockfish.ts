import { Chess, type Square } from 'chess.js'
import type { AILevel, PieceKind } from '../types'

export interface EngineMove {
  from: Square
  to: Square
  promotion?: PieceKind
}

export interface EvalInfo {
  /** -1 (Black crushing) .. +1 (White crushing), from White's perspective */
  whiteScore: number
  /** Human-readable advantage, e.g. "+1.4", "M3" */
  text: string
  depth: number
}

interface PendingSearch {
  fen: string
  turn: 'w' | 'b'
  resolve: (move: EngineMove | null) => void
  reject: (err: Error) => void
  lastEval: EvalInfo | null
  cancelled: boolean
}

const LEVEL_CONFIG: Record<AILevel, { skill: number; depth: number; movetime: number }> = {
  1: { skill: 0, depth: 1, movetime: 60 },
  2: { skill: 3, depth: 4, movetime: 260 },
  3: { skill: 10, depth: 8, movetime: 700 },
  4: { skill: 20, depth: 16, movetime: 1500 },
}

function normalizeScore(cpOrMate: number, isMate: boolean, turn: 'w' | 'b'): number {
  const whiteValue = turn === 'w' ? cpOrMate : -cpOrMate
  if (isMate) {
    const sign = Math.sign(whiteValue)
    return sign * Math.max(0.82, 1 - Math.abs(whiteValue) * 0.02)
  }
  return Math.tanh(whiteValue / 620)
}

function formatEval(cpOrMate: number, isMate: boolean, turn: 'w' | 'b'): string {
  const whiteValue = turn === 'w' ? cpOrMate : -cpOrMate
  if (isMate) return `${whiteValue > 0 ? '+' : '-'}M${Math.abs(whiteValue)}`
  const pawns = whiteValue / 100
  if (Math.abs(pawns) < 0.15) return '0.0'
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
}

class EngineClient {
  private worker: Worker | null = null
  private ready = false
  private queue: string[] = []
  private current: PendingSearch | null = null
  private evalListener: ((info: EvalInfo) => void) | null = null
  private readyResolvers: Array<() => void> = []

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    const url = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`
    const w = new Worker(url)
    this.worker = w
    w.onmessage = (e: MessageEvent) => this.handleLine(String(e.data ?? ''))
    w.onerror = (e) => {
      console.error('[Stockfish] worker error', e)
      this.ready = false
    }
    this.send('uci')
    this.send('isready')
    return w
  }

  private send(cmd: string) {
    if (!this.ready && cmd !== 'uci' && cmd !== 'isready') {
      this.queue.push(cmd)
      return
    }
    this.worker?.postMessage(cmd)
  }

  private handleLine(line: string) {
    if (line === 'uciok') {
      this.send('setoption name Skill Level value 20')
      return
    }
    if (line === 'readyok') {
      if (!this.ready) {
        this.ready = true
        const pending = this.queue.splice(0)
        pending.forEach((c) => this.worker?.postMessage(c))
      }
      this.readyResolvers.splice(0).forEach((r) => r())
      return
    }
    if (line.startsWith('info ') && this.current && !this.current.cancelled) {
      const depthMatch = line.match(/\bdepth (\d+)/)
      const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/)
      if (scoreMatch) {
        const isMate = scoreMatch[1] === 'mate'
        const raw = Number(scoreMatch[2])
        const info: EvalInfo = {
          whiteScore: normalizeScore(raw, isMate, this.current.turn),
          text: formatEval(raw, isMate, this.current.turn),
          depth: depthMatch ? Number(depthMatch[1]) : 0,
        }
        this.current.lastEval = info
        this.evalListener?.(info)
      }
      return
    }
    if (line.startsWith('bestmove ')) {
      const cur = this.current
      if (!cur) return
      this.current = null
      if (cur.cancelled) {
        cur.resolve(null)
        return
      }
      const token = line.split(/\s+/)[1]
      if (!token || token === '(none)') {
        cur.resolve(null)
        return
      }
      const from = token.slice(0, 2) as Square
      const to = token.slice(2, 4) as Square
      const promotion = token.length > 4 ? (token[4] as PieceKind) : undefined
      cur.resolve({ from, to, promotion })
    }
  }

  setEvalListener(fn: ((info: EvalInfo) => void) | null) {
    this.evalListener = fn
  }

  async waitReady(): Promise<void> {
    this.ensureWorker()
    if (this.ready) return
    await new Promise<void>((resolve) => this.readyResolvers.push(resolve))
  }

  /** Interrupt any running search; stale results are discarded by sequence. */
  cancel() {
    if (this.current) {
      this.current.cancelled = true
      this.send('stop')
      const cur = this.current
      this.current = null
      cur.resolve(null)
    }
  }

  private beginSearch(fen: string): PendingSearch {
    this.cancel()
    const turn = (fen.split(' ')[1] === 'b' ? 'b' : 'w') as 'w' | 'b'
    const pending: PendingSearch = {
      fen,
      turn,
      resolve: () => {},
      reject: () => {},
      lastEval: null,
      cancelled: false,
    }
    this.current = pending
    this.send('ucinewgame')
    this.send(`position fen ${fen}`)
    return pending
  }

  /** Compute the best move for the given level (1..4). */
  async bestMove(fen: string, level: AILevel): Promise<EngineMove | null> {
    await this.waitReady()
    const cfg = LEVEL_CONFIG[level]
    this.send(`setoption name Skill Level value ${cfg.skill}`)
    const pending = this.beginSearch(fen)
    this.send(`go depth ${cfg.depth} movetime ${cfg.movetime}`)
    const move = await new Promise<EngineMove | null>((resolve) => {
      pending.resolve = resolve
    })
    // Level 1 plays human-like beginner blunders: 45% chance to pick a random legal move.
    if (move && level === 1 && Math.random() < 0.45) {
      const chess = new Chess(fen)
      const legal = chess.moves({ verbose: true })
      if (legal.length) {
        const pick = legal[Math.floor(Math.random() * legal.length)]
        return { from: pick.from, to: pick.to, promotion: pick.promotion }
      }
    }
    return move
  }

  /** Static-evaluate a position for the Living Sky without playing a move. */
  async evaluate(fen: string, depth = 8): Promise<EvalInfo | null> {
    await this.waitReady()
    const pending = this.beginSearch(fen)
    const order = fen.split(' ')[1] === 'b' ? 'b' : 'w'
    this.send(`go depth ${depth} movetime 180`)
    await new Promise<EngineMove | null>((resolve) => {
      pending.resolve = resolve
    })
    // `go` always emits a bestmove; the last info score is our evaluation.
    void order
    return pending.lastEval
  }

  dispose() {
    this.cancel()
    this.worker?.terminate()
    this.worker = null
    this.ready = false
  }
}

export const engine = new EngineClient()
