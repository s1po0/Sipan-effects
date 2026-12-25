import { useCallback, useEffect, useRef } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useGameStore } from '../store/useGameStore'
import type { OnlineRoom, Side } from '../types'
import { callEdge, supabase } from './supabase'

type GameRow = {
  id: string
  code: string
  white_player_id: string
  black_player_id: string | null
  pgn: string
  fen: string
  status: 'waiting' | 'playing' | 'finished'
  winner: Side | 'draw' | null
  win_reason: string | null
}

function toRoom(row: GameRow, mySide: Side): OnlineRoom {
  return {
    id: row.id,
    code: row.code,
    hostId: row.white_player_id,
    guestId: row.black_player_id,
    mySide,
    status: row.status,
    winner: row.winner,
  }
}

function setUrlRoom(code: string | null) {
  try {
    const url = new URL(window.location.href)
    if (code) url.searchParams.set('room', code)
    else url.searchParams.delete('room')
    window.history.replaceState({}, '', url.toString())
  } catch { /* ignore */ }
}

export function useOnline() {
  const channelRef = useRef<RealtimeChannel | null>(null)
  const sentPly = useRef(0)
  const room = useGameStore((s) => s.online)
  const history = useGameStore((s) => s.history)
  const mode = useGameStore((s) => s.mode)

  const unsubscribe = useCallback(() => {
    if (channelRef.current) {
      void supabase.removeChannel(channelRef.current)
      channelRef.current = null
    }
  }, [])

  const resync = useCallback(async (code: string) => {
    const data = await callEdge('state', { code })
    const row = data.game as unknown as GameRow | undefined
    if (!row || !data.side) return
    const s = useGameStore.getState()
    const r = toRoom(row, data.side)
    s.loadOnlineGame(row.pgn || '', r)
    sentPly.current = (data.moves ?? []).length
    if (row.status === 'finished') {
      s.setOnlineResult(row.winner, (row.win_reason as 'resign' | undefined) ?? undefined)
    }
  }, [])

  const subscribe = useCallback((r: OnlineRoom) => {
    unsubscribe()
    const ch = supabase
      .channel(`newroz:${r.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'newroz_moves', filter: `game_id=eq.${r.id}` },
        (payload) => {
          const row = payload.new as { san: string; fen: string; ply: number }
          const s = useGameStore.getState()
          if (row.ply === sentPly.current + 1) {
            sentPly.current = row.ply
            s.applyOnlineMove(row.san, row.fen)
          } else if (row.ply > sentPly.current + 1) {
            void resync(r.code).catch(() => {})
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'newroz_games', filter: `id=eq.${r.id}` },
        (payload) => {
          const row = payload.new as GameRow
          const s = useGameStore.getState()
          if (!s.online) return
          s.setOnline({
            ...s.online,
            guestId: row.black_player_id,
            status: row.status,
            winner: row.winner,
          })
          if (row.status === 'finished' && !s.gameOver) {
            s.setOnlineResult(row.winner, (row.win_reason as 'resign' | undefined) ?? undefined)
          } else if (row.status === 'playing' && row.fen && row.fen !== s.chess.fen()) {
            void resync(r.code).catch(() => {})
          }
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          useGameStore.getState().setOnlineError('realtime')
        } else if (status === 'SUBSCRIBED') {
          useGameStore.getState().setOnlineError(null)
        }
      })
    channelRef.current = ch
  }, [unsubscribe, resync])

  const createRoom = useCallback(async () => {
    const s = useGameStore.getState()
    s.setOnlineBusy(true)
    s.setOnlineError(null)
    try {
      const data = await callEdge('create')
      if (!data.game || !data.side) throw new Error('create_failed')
      const row = data.game as unknown as GameRow
      const r = toRoom(row, data.side)
      sentPly.current = 0
      s.newGame({ mode: 'online', silent: true })
      const cur = useGameStore.getState()
      cur.setOnline(r)
      cur.setOnlineOpen(true)
      setUrlRoom(r.code)
      subscribe(r)
      return r
    } catch (err) {
      useGameStore.getState().setOnlineError(String(err instanceof Error ? err.message : err))
      return null
    } finally {
      useGameStore.getState().setOnlineBusy(false)
    }
  }, [subscribe])

  const joinRoom = useCallback(async (code: string) => {
    const s = useGameStore.getState()
    s.setOnlineBusy(true)
    s.setOnlineError(null)
    try {
      const clean = code.trim().toUpperCase()
      const data = await callEdge('join', { code: clean })
      if (!data.game || !data.side) throw new Error('join_failed')
      const row = data.game as unknown as GameRow
      const r = toRoom(row, data.side)
      sentPly.current = 0
      useGameStore.getState().loadOnlineGame(row.pgn || '', r)
      // Don't resend the last move already in the loaded PGN on refresh.
      sentPly.current = useGameStore.getState().history.length
      const cur = useGameStore.getState()
      cur.setOnlineOpen(true)
      if (row.status === 'finished') cur.setOnlineResult(row.winner)
      setUrlRoom(r.code)
      subscribe(r)
      // Catch up on any moves made between join and subscription
      void resync(r.code).catch(() => {})
      return r
    } catch (err) {
      useGameStore.getState().setOnlineError(String(err instanceof Error ? err.message : err))
      return null
    } finally {
      useGameStore.getState().setOnlineBusy(false)
    }
  }, [subscribe, resync])

  const resign = useCallback(async () => {
    const s = useGameStore.getState()
    if (!s.online) return
    try {
      await callEdge('resign', { gameId: s.online.id })
    } catch (err) {
      s.setOnlineError(String(err instanceof Error ? err.message : err))
    }
  }, [])

  const leaveRoom = useCallback(() => {
    unsubscribe()
    setUrlRoom(null)
    sentPly.current = 0
    const s = useGameStore.getState()
    s.setOnline(null)
    s.setOnlineError(null)
    s.newGame({ mode: 'ai', silent: true })
  }, [unsubscribe])

  // Send locally made moves to the authoritative Edge Function.
  useEffect(() => {
    if (mode !== 'online' || !room || room.status !== 'playing') return
    const last = history[history.length - 1]
    if (!last || last.color !== room.mySide) return
    if (sentPly.current >= history.length) return
    sentPly.current = history.length
    void callEdge('move', {
      gameId: room.id,
      from: last.from,
      to: last.to,
      promotion: last.promotion,
    }).catch((err) => {
      useGameStore.getState().setOnlineError(String(err instanceof Error ? err.message : err))
      void resync(room.code).catch(() => {})
    })
  }, [history, room, mode, resync])

  // Re-subscribe if the room changes (e.g. after resuming a saved online game).
  useEffect(() => {
    if (mode === 'online' && room && !channelRef.current) subscribe(room)
    if (mode !== 'online') unsubscribe()
  }, [mode, room, subscribe, unsubscribe])

  useEffect(() => () => unsubscribe(), [unsubscribe])

  return { createRoom, joinRoom, resign, leaveRoom, resync, subscribe }
}
