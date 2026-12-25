// Newroz Chess — authoritative move validator.
// Every online action (create, join, move, resign, state) is validated here with chess.js.
// Clients have SELECT-only RLS policies; writes use the service role inside this function.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4'
import { Chess } from 'npm:chess.js@1.4.0'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function makeCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (!token) return json({ error: 'unauthorized' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) return json({ error: 'server_misconfigured' }, 500)
  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Verify the JWT with Supabase Auth — never trust an unsigned payload.
  const { data: authData, error: authError } = await db.auth.getUser(token)
  const uid = authData?.user?.id
  if (authError || !uid) return json({ error: 'unauthorized' }, 401)

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'bad_json' }, 400)
  }

  const action = String(body.action ?? '')

  try {
    if (action === 'create') {
      const code = makeCode()
      const { data, error } = await db
        .from('newroz_games')
        .insert({ code, white_player_id: uid, status: 'waiting', pgn: '', fen: START_FEN })
        .select('*')
        .single()
      if (error) return json({ error: error.message }, 400)
      return json({ game: data, side: 'w' })
    }

    if (action === 'join') {
      const code = String(body.code ?? '').trim().toUpperCase()
      if (code.length < 4) return json({ error: 'invalid_code' }, 400)
      const { data: game, error: findErr } = await db
        .from('newroz_games')
        .select('*')
        .eq('code', code)
        .maybeSingle()
      if (findErr) return json({ error: findErr.message }, 500)
      if (!game) return json({ error: 'room_not_found' }, 404)
      if (game.white_player_id === uid) return json({ game, side: 'w' })
      // Returning guest rejoins their own seat instead of seeing room_full.
      if (game.black_player_id === uid) return json({ game, side: 'b' })
      if (game.black_player_id && game.black_player_id !== uid) return json({ error: 'room_full' }, 409)
      if (game.status === 'finished') return json({ error: 'room_finished' }, 409)
      const { data, error } = await db
        .from('newroz_games')
        .update({ black_player_id: uid, status: 'playing', updated_at: new Date().toISOString() })
        .eq('id', game.id)
        .eq('status', 'waiting')
        .is('black_player_id', null)
        .select('*')
        .maybeSingle()
      if (error) return json({ error: error.message }, 400)
      if (!data) return json({ error: 'room_full' }, 409)
      return json({ game: data, side: 'b' })
    }

    if (action === 'state') {
      const code = String(body.code ?? '').trim().toUpperCase()
      const { data: game, error } = await db.from('newroz_games').select('*').eq('code', code).maybeSingle()
      if (error) return json({ error: error.message }, 500)
      if (!game) return json({ error: 'room_not_found' }, 404)
      if (game.white_player_id !== uid && game.black_player_id !== uid && game.status !== 'waiting') {
        return json({ error: 'forbidden' }, 403)
      }
      const { data: moves } = await db
        .from('newroz_moves')
        .select('ply, san, from_sq, to_sq, promotion, player_id, fen')
        .eq('game_id', game.id)
        .order('ply', { ascending: true })
      const side = game.white_player_id === uid ? 'w' : game.black_player_id === uid ? 'b' : null
      return json({ game, moves: moves ?? [], side })
    }

    if (action === 'resign') {
      const gameId = String(body.gameId ?? '')
      const { data: game, error } = await db.from('newroz_games').select('*').eq('id', gameId).maybeSingle()
      if (error || !game) return json({ error: 'room_not_found' }, 404)
      if (game.white_player_id !== uid && game.black_player_id !== uid) return json({ error: 'forbidden' }, 403)
      if (game.status === 'finished') return json({ game })
      const winner = game.white_player_id === uid ? 'b' : 'w'
      const { data, error: updErr } = await db
        .from('newroz_games')
        .update({ status: 'finished', winner, win_reason: 'resign', updated_at: new Date().toISOString() })
        .eq('id', game.id)
        .select('*')
        .single()
      if (updErr) return json({ error: updErr.message }, 400)
      return json({ game: data })
    }

    if (action === 'move') {
      const gameId = String(body.gameId ?? '')
      const from = String(body.from ?? '')
      const to = String(body.to ?? '')
      const promotion = body.promotion ? String(body.promotion) : undefined
      if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to)) {
        return json({ error: 'invalid_squares' }, 400)
      }
      if (promotion && !['q', 'r', 'b', 'n'].includes(promotion)) {
        return json({ error: 'invalid_promotion' }, 400)
      }

      const { data: game, error } = await db.from('newroz_games').select('*').eq('id', gameId).maybeSingle()
      if (error || !game) return json({ error: 'room_not_found' }, 404)
      if (game.status !== 'playing') return json({ error: 'game_not_active' }, 409)
      const side = game.white_player_id === uid ? 'w' : game.black_player_id === uid ? 'b' : null
      if (!side) return json({ error: 'forbidden' }, 403)

      const chess = new Chess()
      if (game.pgn) {
        try { chess.loadPgn(game.pgn) } catch { return json({ error: 'corrupt_state' }, 500) }
      }
      if (chess.turn() !== side) return json({ error: 'not_your_turn' }, 409)

      let move
      try {
        move = chess.move({ from, to, promotion: promotion ?? 'q' })
      } catch {
        return json({ error: 'illegal_move' }, 400)
      }
      if (!move) return json({ error: 'illegal_move' }, 400)

      const { count } = await db
        .from('newroz_moves')
        .select('id', { count: 'exact', head: true })
        .eq('game_id', game.id)
      const ply = (count ?? 0) + 1
      const fen = chess.fen()
      const pgn = chess.pgn()

      const { error: moveErr } = await db.from('newroz_moves').insert({
        game_id: game.id,
        ply,
        san: move.san,
        from_sq: from,
        to_sq: to,
        promotion: promotion ?? null,
        player_id: uid,
        fen,
      })
      if (moveErr) return json({ error: moveErr.message }, 409)

      const gameOver = chess.isGameOver()
      const winner = chess.isCheckmate()
        ? chess.turn() === 'w' ? 'b' : 'w'
        : gameOver ? 'draw' : null
      const reason = chess.isCheckmate() ? 'checkmate'
        : chess.isStalemate() ? 'stalemate'
        : chess.isThreefoldRepetition() ? 'repetition'
        : chess.isDrawByFiftyMoves() ? 'fifty'
        : chess.isInsufficientMaterial() ? 'insufficient'
        : gameOver ? 'draw' : null

      const { data: updated, error: updErr } = await db
        .from('newroz_games')
        .update({
          pgn,
          fen,
          status: gameOver ? 'finished' : 'playing',
          winner,
          win_reason: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', game.id)
        .select('*')
        .single()
      if (updErr) return json({ error: updErr.message }, 400)

      return json({ ok: true, san: move.san, fen, pgn, ply, gameOver, winner, reason, game: updated })
    }

    return json({ error: 'unknown_action' }, 400)
  } catch (err) {
    return json({ error: String(err) }, 500)
  }
})
