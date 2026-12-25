# شەترەنجی نەورۆز · Newroz Chess

A premium, mobile-first 3D chess game: **Kawa the Blacksmith vs. Zahhak**, on a carved stone board at a Zagros mountain summit. Built with Vite + React + TypeScript + Tailwind + Three.js / React Three Fiber, `chess.js` for all rules, Stockfish 19 lite single-threaded WASM in a Web Worker, Zustand, and Supabase Realtime.

## Run locally

```bash
npm install
npm run dev
```

The dev server binds to `0.0.0.0:5173`. Production build: `npm run build`.

## Phases implemented

1. **Board, pieces, full rules** — procedural Lathe/Extrude pieces (one component per piece in `src/scene/pieces/`), carved stone board with a Kurdish kilim CanvasTexture border, full `chess.js` rules including castling (king + rook animated), en passant, promotion picker, undo, move history, captured pieces, and localStorage resume.
2. **AI and UI** — lazy-loaded Stockfish lite single-threaded WASM worker (`public/engine/`), 4 difficulty levels, Sorani (Kurdish) RTL UI with Noto Sans Arabic, limited orbit camera, top-view toggle, auto-flip in local 2-player mode.
3. **Living Sky, animations, sound** — custom GLSL sky dome + lighting + Zagros mountains + Newroz peak fires driven by engine evaluation normalized to White's perspective (`tanh(cp/620)`, mate scores mapped to ±1), smooth transitions with an off toggle, checkmate fire cascade / extinction, gliding pieces, knight arc leaps, capture ember shatter with skippable camera zoom, check king pulse, and 100% Web Audio API synthesized sounds.
4. **Online play with Supabase Realtime** — `newroz_games` / `newroz_moves` tables with RLS (participants SELECT only), both tables in the `supabase_realtime` publication, and the `validate-move` Edge Function (`supabase/functions/validate-move/index.ts`) which authoritatively validates create/join/move/resign/state with `chess.js` using the service role.

## Supabase setup

The migration lives in `supabase/migrations/0001_newroz.sql` and the Edge Function in `supabase/functions/validate-move/index.ts`.
Client env vars (see `.env.example`):

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...           # publishable/anon key (public by design)
VITE_SUPABASE_FUNCTION_URL=.../functions/v1/validate-move
```

Online games authenticate with anonymous sign-in when enabled, and otherwise fall back to an instant auto-confirmed guest account so two devices can play with no signup friction. Share the 6-character room code or the `?room=CODE` link.

## Performance

DPR capped at 2 (1.25 in low-quality mode), shared cached geometries/materials, instanced-friendly effects, lazy engine boot, and a low-quality toggle that disables shadows, antialiasing and capture camera zoom.

## MCP server (public, credential-free)

The Newroz Chess inspector is a read-only Model Context Protocol server that lets any MCP
client (Claude, Cursor, ChatGPT, Claude Code, …) inspect the actual repository and view the
**genuine** browser screenshots as MCP image blocks (no AI-generated mockups).

Public Streamable HTTP endpoint (no auth, CORS enabled):

```
https://newroz-chess.vercel.app/api/mcp
```

Add it as a remote MCP server in any client:

```json
{
  "mcpServers": {
    "newroz-chess": {
      "type": "http",
      "url": "https://newroz-chess.vercel.app/api/mcp"
    }
  }
}
```

`GET /api/mcp` returns health JSON; `POST /api/mcp` handles Streamable HTTP JSON-RPC.
The handler in `mcp-vercel/api/mcp.mjs` reads the pinned repository snapshot from jsDelivr.

Local development (`mcp-server/index.mjs`):

```bash
npm run mcp            # Streamable HTTP on 0.0.0.0:8787/mcp
npm run mcp:stdio      # stdio transport for Claude Desktop
```

Claude Desktop / Claude Code stdio config (`mcp-server/claude-config.json`):

```json
{
  "mcpServers": {
    "newroz-chess": {
      "command": "node",
      "args": ["/home/user/Sipan-effects/mcp-server/index.mjs", "--stdio"]
    }
  }
}
```

## Custom 3D piece figurines

All 12 Kawa (ivory stone + gold) and Zahhak (obsidian + glowing lava) GLB figurines are bundled in `public/models/` (`wk.glb` … `bp.glb`) and mapped by `public/models/manifest.json`. They are mesh-optimized (~3–5k triangles, ~50–70 KB each) while preserving the sculpted details, gold relief, torch flames and red lava emissive materials. If a model is missing or fails to load, the built-in procedural piece is used as a fallback.

Drop `public/background.jpg` for an optional Zagros panorama behind the peaks (automatically tinted by the live evaluation).

Tools: `repo_info`, `list_files`, `read_file`, `search_code`, `list_screenshots`,
`get_screenshot` (returns real PNG image blocks), `git_info`, `get_spec`, `validate_pgn`.
Resources: `newroz://repo`, `newroz://live-url`, `newroz://screenshots`, `screenshot://{name}`.
Prompts: `diagnose-bugs`, `review-design`.
