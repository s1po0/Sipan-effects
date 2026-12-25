import type { Color, PieceSymbol, Square } from 'chess.js'

export type Side = Color
export type PieceKind = PieceSymbol

export type GameMode = 'ai' | 'local' | 'online'
export type AILevel = 1 | 2 | 3 | 4

export interface HistoryEntry {
  san: string
  from: Square
  to: Square
  color: Side
  piece: PieceKind
  captured?: PieceKind
  promotion?: PieceKind
  flags: string
  fen: string
  moveNumber: number
}

export interface MoveAnimation {
  id: number
  preMoveFen: string
  from: Square
  to: Square
  piece: PieceKind
  color: Side
  capturedSquare?: Square
  capturedPiece?: PieceKind
  promotion?: PieceKind
  rookFrom?: Square
  rookTo?: Square
  isKnight: boolean
  isCapture: boolean
  isCastle: boolean
  isEnPassant: boolean
  givesCheck: boolean
  duelId?: number
  impactU?: number
  tremor?: number
  startedAt: number
  duration: number
}

export interface EmberBurst {
  id: number
  square: Square
  color: Side
  startedAt: number
}

export interface CameraCue {
  id: number
  target: [number, number, number]
  startedAt: number
  duration: number
  impactU?: number
  tremor?: number
}

export interface OnlineRoom {
  id: string
  code: string
  hostId: string
  guestId: string | null
  mySide: Side
  status: 'waiting' | 'playing' | 'finished'
  winner?: Side | 'draw' | null
}

export interface SavedGame {
  pgn: string
  mode: GameMode
  level: AILevel
  flipped: boolean
  savedAt: number
  onlineRoomCode?: string
}
