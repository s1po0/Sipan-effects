import { playStyle } from '../audio/sound'
import { BATTLE_IMPACT, BATTLE_MS, battleStyle } from '../scene/battle'
import { Chess, type Move, type Square } from 'chess.js'
import { create } from 'zustand'
import { playSound } from '../audio/sound'
import { engine } from '../engine/stockfish'
import { pickDuelMove } from '../scene/duels'
import type {
  AILevel,
  CameraCue,
  EmberBurst,
  GameMode,
  HistoryEntry,
  MoveAnimation,
  OnlineRoom,
  PieceKind,
  SavedGame,
  Side,
} from '../types'

const SAVE_KEY = 'newroz-chess-save-v1'
const SETTINGS_KEY = 'newroz-chess-settings-v1'

let animSeq = 1
let burstSeq = 1
let cameraSeq = 1
let lastDuelId: number | null = null

function findKingSquare(chess: Chess, side: Side): Square | null {
  for (const row of chess.board()) {
    for (const p of row) {
      if (p && p.type === 'k' && p.color === side) return p.square
    }
  }
  return null
}

function buildHistory(chess: Chess): HistoryEntry[] {
  return chess.history({ verbose: true }).map((m, i) => ({
    san: m.san,
    from: m.from,
    to: m.to,
    color: m.color,
    piece: m.piece,
    captured: m.captured,
    promotion: m.promotion,
    flags: m.flags,
    fen: m.after,
    moveNumber: Math.floor(i / 2) + 1,
  }))
}

function buildCaptured(chess: Chess) {
  const byWhite: PieceKind[] = []
  const byBlack: PieceKind[] = []
  // Material difference from the starting army tells us which pieces were captured.
  const initial: Record<PieceKind, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 }
  const count: Record<Side, Record<PieceKind, number>> = {
    w: { ...initial },
    b: { ...initial },
  }
  for (const row of chess.board()) {
    for (const p of row) {
      if (p) count[p.color][p.type]--
    }
  }
  const order: PieceKind[] = ['q', 'r', 'b', 'n', 'p']
  for (const kind of order) {
    for (let i = 0; i < count.b[kind]; i++) byWhite.push(kind)
    for (let i = 0; i < count.w[kind]; i++) byBlack.push(kind)
  }
  return { byWhite, byBlack }
}

function makeAnimation(chessBefore: Chess, move: Move, givesCheck: boolean): MoveAnimation {
  const isCastle = move.flags.includes('k') || move.flags.includes('q')
  const isEnPassant = move.flags.includes('e')
  const isKnight = move.piece === 'n'
  const isCapture = Boolean(move.captured)
  let rookFrom: Square | undefined
  let rookTo: Square | undefined
  if (isCastle) {
    const rank = move.color === 'w' ? '1' : '8'
    if (move.flags.includes('k')) {
      rookFrom = `h${rank}` as Square
      rookTo = `f${rank}` as Square
    } else {
      rookFrom = `a${rank}` as Square
      rookTo = `d${rank}` as Square
    }
  }
  const capturedSquare = isCapture
    ? (isEnPassant ? (`${move.to[0]}${move.from[1]}` as Square) : move.to)
    : undefined
  return {
    id: animSeq++,
    preMoveFen: chessBefore.fen(),
    from: move.from,
    to: move.to,
    piece: move.piece,
    color: move.color,
    capturedSquare,
    capturedPiece: move.captured,
    promotion: move.promotion,
    rookFrom,
    rookTo,
    isKnight,
    isCapture,
    isCastle,
    isEnPassant,
    givesCheck,
    startedAt: performance.now(),
    // Captures play one of 100 distinct Battle-Chess-style duels; duel-specific
    // timing, impact point and camera tremor are assigned by commitMove.
    duration: isCapture ? 1350 : isKnight ? 620 : 440,
  }
}

export interface GameOver {
  kind: 'checkmate' | 'stalemate' | 'draw'
  winner?: Side
  reason?: 'repetition' | 'fifty' | 'insufficient' | 'resign'
}

interface PromotionPending {
  from: Square
  to: Square
  color: Side
}

interface Settings {
  skyEnabled: boolean
  soundEnabled: boolean
  lowQuality: boolean
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { skyEnabled: true, soundEnabled: true, lowQuality: false, ...JSON.parse(raw) }
  } catch { /* ignore */ }
  // Sensible default for mid-range phones
  const low = typeof navigator !== 'undefined' && /Android|iPhone/i.test(navigator.userAgent) &&
    (navigator.hardwareConcurrency || 8) <= 4
  return { skyEnabled: true, soundEnabled: true, lowQuality: low }
}

function persist(state: {
  chess: Chess
  mode: GameMode
  level: AILevel
  flipped: boolean
  online: OnlineRoom | null
}) {
  try {
    const saved: SavedGame = {
      pgn: state.chess.pgn(),
      mode: state.mode,
      level: state.level,
      flipped: state.flipped,
      savedAt: Date.now(),
      onlineRoomCode: state.online?.code,
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved))
  } catch { /* ignore */ }
}

function loadSaved(): SavedGame | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedGame
    if (!parsed.pgn) return null
    return parsed
  } catch { return null }
}

export interface GameState {
  chess: Chess
  mode: GameMode
  level: AILevel
  history: HistoryEntry[]
  capturedByWhite: PieceKind[]
  capturedByBlack: PieceKind[]
  selected: Square | null
  legalTargets: Square[]
  promotionPending: PromotionPending | null
  animation: MoveAnimation | null
  bursts: EmberBurst[]
  cameraCue: CameraCue | null
  checkSquare: Square | null
  evalWhite: number
  evalText: string
  skyEnabled: boolean
  soundEnabled: boolean
  lowQuality: boolean
  topView: boolean
  flipped: boolean
  aiThinking: boolean
  gameOver: GameOver | null
  online: OnlineRoom | null
  onlineBusy: boolean
  onlineError: string | null
  settingsOpen: boolean
  historyOpen: boolean
  onlineOpen: boolean
  hasSavedGame: boolean
  fireIgnition: number
  lastMove: { from: Square; to: Square } | null

  setMode: (mode: GameMode) => void
  setLevel: (level: AILevel) => void
  newGame: (opts?: { mode?: GameMode; level?: AILevel; silent?: boolean }) => void
  resumeSaved: () => void
  selectSquare: (sq: Square | null) => void
  tryMove: (from: Square, to: Square) => boolean
  choosePromotion: (piece: PieceKind) => void
  cancelPromotion: () => void
  commitMove: (from: Square, to: Square, promotion?: PieceKind, remote?: boolean) => boolean
  finishAnimation: () => void
  removeBurst: (id: number) => void
  dismissCameraCue: () => void
  undo: () => void
  setEval: (whiteScore: number, text?: string) => void
  toggleSky: () => void
  toggleSound: () => void
  toggleLowQuality: () => void
  toggleTopView: () => void
  toggleFlip: () => void
  setAiThinking: (v: boolean) => void
  setSettingsOpen: (v: boolean) => void
  setHistoryOpen: (v: boolean) => void
  setOnlineOpen: (v: boolean) => void
  setOnline: (room: OnlineRoom | null) => void
  setOnlineBusy: (v: boolean) => void
  setOnlineError: (msg: string | null) => void
  applyOnlineMove: (san: string, fen: string) => void
  loadOnlineGame: (pgn: string, room: OnlineRoom) => void
  setOnlineResult: (winner: Side | 'draw' | null, reason?: GameOver['reason']) => void
  syncAutoFlip: () => void
  clearSave: () => void
}

const saved = loadSaved()
const initialSettings = loadSettings()
const initialChess = new Chess()
let initialHistory: HistoryEntry[] = []
let initialCaptured = { byWhite: [] as PieceKind[], byBlack: [] as PieceKind[] }
if (saved) {
  try {
    initialChess.loadPgn(saved.pgn)
    initialHistory = buildHistory(initialChess)
    initialCaptured = buildCaptured(initialChess)
  } catch { /* corrupted save ignored */ }
}

export const useGameStore = create<GameState>((set, get) => ({
  chess: initialChess,
  mode: saved?.mode ?? 'ai',
  level: saved?.level ?? 2,
  history: initialHistory,
  capturedByWhite: initialCaptured.byWhite,
  capturedByBlack: initialCaptured.byBlack,
  selected: null,
  legalTargets: [],
  promotionPending: null,
  animation: null,
  bursts: [],
  cameraCue: null,
  checkSquare: initialChess.inCheck() ? findKingSquare(initialChess, initialChess.turn()) : null,
  evalWhite: 0,
  evalText: '0.0',
  skyEnabled: initialSettings.skyEnabled,
  soundEnabled: initialSettings.soundEnabled,
  lowQuality: initialSettings.lowQuality,
  topView: false,
  flipped: saved?.mode === 'ai' ? false : (saved?.flipped ?? false),
  aiThinking: false,
  gameOver: initialChess.isGameOver()
    ? initialChess.isCheckmate()
      ? { kind: 'checkmate', winner: initialChess.turn() === 'w' ? 'b' : 'w' }
      : { kind: 'stalemate' }
    : null,
  online: null,
  onlineBusy: false,
  onlineError: null,
  settingsOpen: false,
  historyOpen: false,
  onlineOpen: false,
  hasSavedGame: Boolean(saved && initialHistory.length > 0),
  fireIgnition: 0.35,
  lastMove: initialHistory.length
    ? { from: initialHistory[initialHistory.length - 1].from, to: initialHistory[initialHistory.length - 1].to }
    : null,

  setMode: (mode) => {
    set({ mode, online: mode === 'online' ? get().online : null })
  },

  setLevel: (level) => set({ level }),

  newGame: (opts) => {
    const s = get()
    engine.cancel()
    const mode = opts?.mode ?? s.mode
    const level = opts?.level ?? s.level
    lastDuelId = null
    const chess = new Chess()
    set({
      chess,
      mode,
      level,
      history: [],
      capturedByWhite: [],
      capturedByBlack: [],
      selected: null,
      legalTargets: [],
      promotionPending: null,
      animation: null,
      bursts: [],
      cameraCue: null,
      checkSquare: null,
      gameOver: null,
      aiThinking: false,
      evalWhite: 0,
      evalText: '0.0',
      lastMove: null,
      online: mode === 'online' ? s.online : null,
      onlineError: null,
      onlineOpen: mode === 'online' ? s.onlineOpen : false,
      fireIgnition: 0.35,
      flipped: mode === 'online' ? s.flipped : false,
      hasSavedGame: false,
    })
    if (!opts?.silent) playSound('newGame', s.soundEnabled)
    persist(get())
  },

  resumeSaved: () => {
    const s = loadSaved()
    if (!s) return
    const chess = new Chess()
    try { chess.loadPgn(s.pgn) } catch { return }
    lastDuelId = null
    const cap = buildCaptured(chess)
    set({
      chess,
      mode: s.mode,
      level: s.level,
      flipped: s.flipped,
      history: buildHistory(chess),
      capturedByWhite: cap.byWhite,
      capturedByBlack: cap.byBlack,
      selected: null,
      legalTargets: [],
      animation: null,
      bursts: [],
      cameraCue: null,
      checkSquare: chess.inCheck() ? findKingSquare(chess, chess.turn()) : null,
      gameOver: chess.isGameOver()
        ? chess.isCheckmate()
          ? { kind: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' }
          : { kind: 'stalemate' }
        : null,
    })
  },

  selectSquare: (sq) => {
    const s = get()
    if (s.animation || s.gameOver || s.promotionPending) return
    if (s.mode === 'ai' && s.chess.turn() !== 'w') return
    if (s.mode === 'online' && (!s.online || s.online.status !== 'playing' || s.online.mySide !== s.chess.turn())) return
    if (sq === null) {
      set({ selected: null, legalTargets: [] })
      return
    }
    if (s.selected) {
      // Tap a legal destination
      if (s.legalTargets.includes(sq)) {
        s.tryMove(s.selected, sq)
        return
      }
      // Tap another friendly piece to switch selection
      const piece = s.chess.get(sq)
      if (piece && piece.color === s.chess.turn()) {
        const targets = s.chess.moves({ square: sq, verbose: true }).map((m) => m.to)
        playSound('select', s.soundEnabled)
        set({ selected: sq, legalTargets: targets })
        return
      }
      set({ selected: null, legalTargets: [] })
      return
    }
    const piece = s.chess.get(sq)
    if (!piece || piece.color !== s.chess.turn()) return
    const targets = s.chess.moves({ square: sq, verbose: true }).map((m) => m.to)
    playSound('select', s.soundEnabled)
    set({ selected: sq, legalTargets: targets })
  },

  tryMove: (from, to) => {
    const s = get()
    const candidates = s.chess.moves({ square: from, verbose: true }).filter((m) => m.to === to)
    if (!candidates.length) return false
    if (candidates.some((m) => m.promotion)) {
      set({ promotionPending: { from, to, color: s.chess.turn() }, selected: null, legalTargets: [] })
      return true
    }
    return s.commitMove(from, to)
  },

  choosePromotion: (piece) => {
    const p = get().promotionPending
    if (!p) return
    set({ promotionPending: null })
    get().commitMove(p.from, p.to, piece)
  },

  cancelPromotion: () => set({ promotionPending: null }),

  commitMove: (from, to, promotion, remote) => {
    const s = get()
    const before = new Chess(s.chess.fen())
    let move: Move | null
    try {
      move = s.chess.move({ from, to, promotion: promotion ?? 'q' })
    } catch {
      return false
    }
    if (!move) return false

    const givesCheck = s.chess.inCheck()
    const anim = makeAnimation(before, move, givesCheck)
    const cap = buildCaptured(s.chess)
    const history = buildHistory(s.chess)
    if (anim.isCapture) {
      const captureCount = Math.max(0, history.filter((h) => h.captured).length - 1)
      const duel = pickDuelMove(anim, captureCount, lastDuelId)
      anim.duelId = duel.id
      anim.impactU = BATTLE_IMPACT
      anim.tremor = duel.tremor
      anim.duration = BATTLE_MS
      playStyle(battleStyle(anim.piece, anim.color), BATTLE_MS * BATTLE_IMPACT, s.soundEnabled)
      lastDuelId = duel.id
    }
    const gameOver: GameOver | null = s.chess.isCheckmate()
      ? { kind: 'checkmate', winner: s.chess.turn() === 'w' ? 'b' : 'w' }
      : s.chess.isStalemate()
        ? { kind: 'stalemate' }
        : s.chess.isThreefoldRepetition()
          ? { kind: 'draw', reason: 'repetition' }
          : s.chess.isDrawByFiftyMoves()
            ? { kind: 'draw', reason: 'fifty' }
            : s.chess.isInsufficientMaterial()
              ? { kind: 'draw', reason: 'insufficient' }
              : s.chess.isDraw()
                ? { kind: 'draw' }
                : null

    // Sound cues: capture clashes are triggered on impact by FightFx.
    if (move.flags.includes('p')) playSound('promote', s.soundEnabled)
    else if (move.flags.includes('k') || move.flags.includes('q')) playSound('castle', s.soundEnabled)
    else if (move.captured) playSound('lunge', s.soundEnabled)
    else playSound('move', s.soundEnabled)

    const impactU = anim.impactU ?? 0.4
    const bursts = anim.capturedSquare
      ? [...s.bursts, { id: burstSeq++, square: anim.capturedSquare, color: (move.color === 'w' ? 'b' : 'w') as Side, startedAt: anim.startedAt + anim.duration * impactU }]
      : s.bursts

    const cameraCue: CameraCue | null = anim.isCapture && !s.lowQuality
      ? {
          id: cameraSeq++,
          target: squareToWorld(anim.capturedSquare ?? to),
          startedAt: anim.startedAt,
          duration: Math.max(1050, anim.duration - 110),
          impactU,
          tremor: anim.tremor,
        }
      : s.cameraCue

    const nextFire = gameOver?.kind === 'checkmate'
      ? (gameOver.winner === 'w' ? 1 : 0)
      : s.fireIgnition

    set({
      chess: s.chess,
      history,
      capturedByWhite: cap.byWhite,
      capturedByBlack: cap.byBlack,
      selected: null,
      legalTargets: [],
      promotionPending: null,
      animation: anim,
      bursts,
      cameraCue,
      checkSquare: givesCheck ? findKingSquare(s.chess, s.chess.turn()) : null,
      gameOver,
      lastMove: { from: move.from, to: move.to },
      fireIgnition: nextFire,
      // Flip only after the move animation finishes (in finishAnimation).
      flipped: s.flipped,
    })
    persist(get())
    return true
  },

  finishAnimation: () => {
    const s = get()
    const anim = s.animation
    if (!anim) return
    set({
      animation: null,
      flipped: s.mode === 'local' ? s.chess.turn() === 'b' : s.flipped,
    })
    if (anim.givesCheck && !s.gameOver) playSound('check', s.soundEnabled)
    if (s.gameOver) {
      playSound(s.gameOver.winner === 'w' ? 'win' : s.gameOver.winner === 'b' ? 'lose' : 'draw', s.soundEnabled)
    }
  },

  removeBurst: (id) => set((s) => ({ bursts: s.bursts.filter((b) => b.id !== id) })),
  dismissCameraCue: () => set({ cameraCue: null }),

  undo: () => {
    const s = get()
    if (!s.history.length || s.mode === 'online') return
    engine.cancel()
    // In AI mode: while Black is to move, only the AI's reply is pending, so
    // undo 1 ply (the player's move); otherwise undo the player + AI pair.
    const plies = s.mode === 'ai'
      ? (s.chess.turn() === 'b' ? 1 : Math.min(2, s.history.length))
      : 1
    for (let i = 0; i < plies; i++) s.chess.undo()
    const cap = buildCaptured(s.chess)
    const history = buildHistory(s.chess)
    set({
      chess: s.chess,
      history,
      capturedByWhite: cap.byWhite,
      capturedByBlack: cap.byBlack,
      selected: null,
      legalTargets: [],
      promotionPending: null,
      animation: null,
      bursts: [],
      cameraCue: null,
      checkSquare: s.chess.inCheck() ? findKingSquare(s.chess, s.chess.turn()) : null,
      gameOver: null,
      aiThinking: false,
      lastMove: history.length ? { from: history[history.length - 1].from, to: history[history.length - 1].to } : null,
      flipped: s.mode === 'local' ? s.chess.turn() === 'b' : s.flipped,
    })
    playSound('undo', s.soundEnabled)
    persist(get())
  },

  setEval: (whiteScore, text) => set((s) => ({
    evalWhite: Math.max(-1, Math.min(1, whiteScore)),
    evalText: text ?? s.evalText,
  })),

  toggleSky: () => {
    const v = !get().skyEnabled
    set({ skyEnabled: v })
    persistSettings(get())
  },
  toggleSound: () => {
    const v = !get().soundEnabled
    set({ soundEnabled: v })
    persistSettings(get())
  },
  toggleLowQuality: () => {
    const v = !get().lowQuality
    set({ lowQuality: v })
    persistSettings(get())
  },
  toggleTopView: () => set((s) => ({ topView: !s.topView })),
  toggleFlip: () => set((s) => ({ flipped: !s.flipped })),
  setAiThinking: (v) => set({ aiThinking: v }),
  setSettingsOpen: (v) => set({ settingsOpen: v }),
  setHistoryOpen: (v) => set({ historyOpen: v }),
  setOnlineOpen: (v) => set({ onlineOpen: v }),
  setOnline: (room) => set({ online: room }),
  setOnlineBusy: (v) => set({ onlineBusy: v }),
  setOnlineError: (msg) => set({ onlineError: msg }),

  applyOnlineMove: (san, fen) => {
    const s = get()
    const before = new Chess(s.chess.fen())
    let move: Move | null = null
    try {
      move = s.chess.move(san)
    } catch {
      return
    }
    if (!move) return
    const h = buildHistory(s.chess)
    const givesCheck = s.chess.inCheck()
    const anim = makeAnimation(before, move, givesCheck)
    const cap = buildCaptured(s.chess)
    const gameOver: GameOver | null = s.chess.isCheckmate()
      ? { kind: 'checkmate', winner: s.chess.turn() === 'w' ? 'b' : 'w' }
      : s.chess.isStalemate() ? { kind: 'stalemate' } : s.chess.isDraw() ? { kind: 'draw' } : null
    if (move.flags.includes('p')) playSound('promote', s.soundEnabled)
    else if (move.flags.includes('k') || move.flags.includes('q')) playSound('castle', s.soundEnabled)
    else if (move.captured) playSound('capture', s.soundEnabled)
    else playSound('move', s.soundEnabled)
    set({
      chess: s.chess,
      history: h,
      capturedByWhite: cap.byWhite,
      capturedByBlack: cap.byBlack,
      selected: null,
      legalTargets: [],
      animation: anim,
      bursts: anim.capturedSquare ? [...s.bursts, { id: burstSeq++, square: anim.capturedSquare, color: (move.color === 'w' ? 'b' : 'w') as Side, startedAt: anim.startedAt + anim.duration * 0.62 }] : s.bursts,
      cameraCue: anim.isCapture && !s.lowQuality ? { id: cameraSeq++, target: squareToWorld(anim.capturedSquare ?? move.to), startedAt: anim.startedAt, duration: 900 } : s.cameraCue,
      checkSquare: givesCheck ? findKingSquare(s.chess, s.chess.turn()) : null,
      gameOver,
      lastMove: { from: move.from, to: move.to },
      fireIgnition: gameOver?.kind === 'checkmate' ? (gameOver.winner === 'w' ? 1 : 0) : s.fireIgnition,
    })
    persist(get())
  },

  loadOnlineGame: (pgn, room) => {
    const chess = new Chess()
    if (pgn) {
      try { chess.loadPgn(pgn) } catch { /* keep starting position */ }
    }
    const cap = buildCaptured(chess)
    const history = buildHistory(chess)
    set({
      chess,
      history,
      capturedByWhite: cap.byWhite,
      capturedByBlack: cap.byBlack,
      mode: 'online',
      online: room,
      flipped: room.mySide === 'b',
      onlineError: null,
      selected: null,
      legalTargets: [],
      animation: null,
      bursts: [],
      cameraCue: null,
      aiThinking: false,
      checkSquare: chess.inCheck() ? findKingSquare(chess, chess.turn()) : null,
      gameOver: chess.isGameOver()
        ? chess.isCheckmate()
          ? { kind: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' }
          : { kind: 'stalemate' }
        : null,
      lastMove: history.length ? { from: history[history.length - 1].from, to: history[history.length - 1].to } : null,
    })
    persist(get())
  },

  setOnlineResult: (winner, reason) => set((s) => ({
    online: s.online ? { ...s.online, status: 'finished', winner: winner ?? 'draw' } : null,
    gameOver: winner === 'w' || winner === 'b'
      ? { kind: 'checkmate', winner, reason }
      : { kind: 'draw', reason },
    fireIgnition: winner === 'w' ? 1 : winner === 'b' ? 0 : s.fireIgnition,
  })),

  syncAutoFlip: () => {
    const s = get()
    if (s.mode === 'local') set({ flipped: s.chess.turn() === 'b' })
  },

  clearSave: () => {
    try { localStorage.removeItem(SAVE_KEY) } catch { /* ignore */ }
    set({ hasSavedGame: false })
  },
}))

function persistSettings(s: { skyEnabled: boolean; soundEnabled: boolean; lowQuality: boolean }) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      skyEnabled: s.skyEnabled,
      soundEnabled: s.soundEnabled,
      lowQuality: s.lowQuality,
    }))
  } catch { /* ignore */ }
}

export function squareToWorld(square: string): [number, number, number] {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return [file - 3.5, 0.55, 3.5 - rank]
}

export function canHumanMove(s: GameState): boolean {
  if (s.gameOver || s.animation || s.aiThinking || s.promotionPending) return false
  if (s.mode === 'ai' && s.chess.turn() !== 'w') return false
  if (s.mode === 'online' && (!s.online || s.online.status !== 'playing' || s.online.mySide !== s.chess.turn())) return false
  return true
}
