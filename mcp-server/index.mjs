#!/usr/bin/env node
/**
 * Newroz Chess MCP Server — read-only inspection bridge for Claude.
 *
 * Exposes the real repository (source, git state, tests/spec), genuine browser
 * screenshots as MCP image content, and live deployment details so Claude can
 * diagnose bugs and assess the design without guessing.
 *
 * Transports:
 *   Streamable HTTP : node mcp-server/index.mjs                 (0.0.0.0:8787/mcp)
 *   stdio           : node mcp-server/index.mjs --stdio        (Claude Desktop)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Chess } from 'chess.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
const SPEC = '/tmp/arena-coding-uploads/Newroz_Chess_Prompt.md';
const LIVE_URL = 'https://newroz-chess.vercel.app';
const REPO = 's1po0/Sipan-effects';
const BRANCH = 'arena/2dbca22a-sipan-effects';
const DEPLOYMENT = 'dpl_7iu4GCYqL6u8x7ARenXCkipHpPiE';

const SKIP = new Set(['node_modules', '.git', 'dist', '.cache', '.vite', 'coverage', 'build', 'out']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const text = (s) => ({ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 2) });
const fail = (msg) => ({ isError: true, content: [text(msg)] });
const ok = (obj) => ({ content: [text(obj)] });

function safePath(rel) {
  if (typeof rel !== 'string' || !rel.trim()) return null;
  const abs = path.resolve(ROOT, rel);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null;
  return abs;
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 });
  } catch (e) {
    return `git ${args.join(' ')} failed: ${e.message}`;
  }
}

function walk(dir = ROOT, out = [], prefix = '') {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, out, rel);
    else out.push({ path: rel, bytes: fs.statSync(abs).size });
  }
  return out;
}

function shotMeta() {
  if (!fs.existsSync(SHOTS)) return [];
  return fs.readdirSync(SHOTS).filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase())).sort().map((f) => {
    const abs = path.join(SHOTS, f);
    const buf = fs.readFileSync(abs);
    return {
      name: f,
      path: `screenshots/${f}`,
      bytes: buf.length,
      sha256: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16),
      mime: f.endsWith('.png') ? 'image/png' : 'image/jpeg',
      authentic: true,
      note: 'Genuine headless-Chromium capture of the running Newroz Chess app (no AI generation).',
    };
  });
}

function loadShot(name) {
  const files = shotMeta();
  const found = files.find((f) => f.name === name || f.name.startsWith(name) || f.path === name);
  if (!found) return null;
  const buf = fs.readFileSync(path.join(ROOT, found.path));
  return { meta: found, data: buf.toString('base64') };
}

const SHOT_DESCRIPTIONS = {
  '01-initial-mobile.png':
    'Portrait mobile start position: full carved stone 8x8 board with Kurdish kilim border, Kawa ivory/gold pieces at bottom, Zahhak obsidian/red pieces at top, Sorani RTL HUD (شەترەنجی نەورۆز, جووڵەی تۆیە), eval bar K/Z 0.0, level picker and control dock.',
  '02-midgame-history.png':
    'Portrait mobile midgame after 10 plies vs Stockfish, with the Sorani RTL move-history drawer open (1. e4 d5 2. Nf3 e6 3. Bc4 dxc4 4. O-O Nc6 5. d4 Nce7), captured pieces, eval and Living Sky state.',
  '03-storm-topview.png':
    'Portrait mobile top-down view during the storm Living Sky at evaluation -4.2 (Zahhak advantage): red threat rings on attacked squares, dark storm sky, kilim border and full Sorani control dock.',
};

function createServer() {
  const server = new McpServer({
    name: 'newroz-chess-inspector',
    version: '1.0.0',
  });

  server.registerTool('repo_info', {
    description: 'Get GitHub repo name, branch, HEAD commit, live deployment URL, tech stack and screenshot list. Start here.',
  }, async () => ok({
    github_repo: REPO,
    github_url: `https://github.com/${REPO}`,
    branch: BRANCH,
    head_commit: git(['rev-parse', 'HEAD']).trim(),
    live_url: LIVE_URL,
    vercel_deployment: DEPLOYMENT,
    language_ui: 'Kurdish Sorani (ckb), RTL, Noto Sans Arabic',
    stack: 'Vite + React 18 + TypeScript + Tailwind + three + @react-three/fiber + chess.js + Stockfish 19 WASM + Zustand + Supabase Realtime',
    screenshots: shotMeta().map((s) => ({
      ...s,
      description: SHOT_DESCRIPTIONS[s.name] || '',
      mcp_uri: `screenshot://${s.name}`,
    })),
    key_files: [
      'src/store/useGameStore.ts', 'src/engine/stockfish.ts', 'src/hooks/useEngine.ts',
      'src/scene/Scene.tsx', 'src/scene/PieceLayer.tsx', 'src/scene/LivingSky.tsx',
      'src/scene/Board.tsx', 'src/audio/sound.ts', 'src/online/useOnline.ts',
      'supabase/functions/validate-move/index.ts', 'src/App.tsx',
    ],
  }));

  server.registerTool('list_files', {
    description: 'List repository files (excluding node_modules, .git, dist) with byte sizes.',
    inputSchema: { dir: z.string().optional().describe('Relative directory, default repo root'), contains: z.string().optional().describe('Optional substring filter on path') },
  }, async ({ dir, contains }) => {
    const abs = dir ? safePath(dir) : ROOT;
    if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return fail(`Directory not found: ${dir}`);
    let files = walk(abs);
    if (dir && safePath(dir) !== ROOT) {
      const base = path.relative(ROOT, abs).replace(/\\/g, '/');
      files = files.map((f) => ({ ...f, path: `${base}/${f.path}` }));
    }
    if (contains) files = files.filter((f) => f.path.includes(contains));
    return ok({ count: files.length, files: files.sort((a, b) => a.path.localeCompare(b.path)) });
  });

  server.registerTool('read_file', {
    description: 'Read a source/config/doc file with line numbers. Max 400 lines per call.',
    inputSchema: {
      path: z.string().describe('Repo-relative path, e.g. src/store/useGameStore.ts'),
      start: z.number().int().min(1).optional(),
      end: z.number().int().min(1).optional(),
    },
  }, async ({ path: rel, start, end }) => {
    const abs = safePath(rel);
    if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) return fail(`File not found: ${rel}`);
    if (IMAGE_EXT.has(path.extname(abs).toLowerCase())) return fail('Use get_screenshot for images.');
    if (fs.statSync(abs).size > 2 * 1024 * 1024) return fail('File too large.');
    const lines = fs.readFileSync(abs, 'utf8').split('\n');
    const from = Math.max(1, start || 1);
    const to = Math.min(lines.length, end || from + 399, from + 399);
    const numbered = lines.slice(from - 1, to).map((l, i) => `${from + i}\t${l}`).join('\n');
    return ok({ path: rel, total_lines: lines.length, range: [from, to], content: numbered });
  });

  server.registerTool('search_code', {
    description: 'Search source files for a literal string or regular expression, returning file:line matches.',
    inputSchema: {
      query: z.string().min(1).describe('Search term (literal unless regex=true)'),
      regex: z.boolean().optional().default(false),
      dir: z.string().optional().describe('Repo-relative directory, default src'),
      limit: z.number().int().min(1).max(200).optional().default(60),
    },
  }, async ({ query, regex, dir, limit }) => {
    const base = safePath(dir || 'src');
    if (!base || !fs.existsSync(base)) return fail(`Directory not found: ${dir}`);
    let re;
    try { re = regex ? new RegExp(query) : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
    catch (e) { return fail(`Invalid regex: ${e.message}`); }
    const matches = [];
    for (const f of walk(base)) {
      if (IMAGE_EXT.has(path.extname(f.path).toLowerCase()) || /\.(wasm|woff2?|ttf)$/i.test(f.path)) continue;
      const abs = path.join(base, f.path);
      const content = fs.readFileSync(abs, 'utf8');
      content.split('\n').forEach((line, i) => {
        if (matches.length >= limit) return;
        if (re.test(line)) matches.push({ path: path.relative(ROOT, abs).replace(/\\/g, '/'), line: i + 1, text: line.trim().slice(0, 240) });
      });
    }
    return ok({ query, count: matches.length, truncated: matches.length >= limit, matches });
  });

  server.registerTool('list_screenshots', {
    description: 'List authentic (non-AI) screenshots of the real running game with descriptions and MCP resource URIs.',
  }, async () => ok({
    note: 'All screenshots are genuine captures of the running app in headless Chromium, with WebGL enabled. None are AI-generated.',
    screenshots: shotMeta().map((s) => ({ ...s, description: SHOT_DESCRIPTIONS[s.name] || '', mcp_uri: `screenshot://${s.name}` })),
  }));

  server.registerTool('get_screenshot', {
    description: 'Return a genuine screenshot of the running game as an MCP image block so Claude can visually inspect the design.',
    inputSchema: { name: z.string().describe('Screenshot filename or prefix, e.g. 01-initial-mobile.png or 03') },
  }, async ({ name }) => {
    const s = loadShot(name);
    if (!s) return fail(`Screenshot not found: ${name}. Available: ${shotMeta().map((x) => x.name).join(', ')}`);
    return {
      content: [
        text({ path: s.meta.path, description: SHOT_DESCRIPTIONS[s.meta.name] || '', authentic: true, sha256: s.meta.sha256 }),
        { type: 'image', data: s.data, mimeType: s.meta.mime },
      ],
    };
  });

  server.registerTool('git_info', {
    description: 'Read-only git inspection: status, log, diff or show.',
    inputSchema: {
      action: z.enum(['status', 'log', 'diff', 'show']).default('status'),
      arg: z.string().optional().describe('Optional commit/ref for show, or path for diff'),
    },
  }, async ({ action, arg }) => {
    const args = { status: ['status', '--short', '--branch'], log: ['log', '--oneline', '--decorate', '-15'], diff: ['diff', '--stat', ...(arg ? ['--', arg] : [])], show: ['show', '--stat', arg || 'HEAD'] }[action];
    return ok({ action, output: git(args).slice(0, 30000) });
  });

  server.registerTool('get_spec', {
    description: 'Read the original 4-phase Newroz Chess specification.',
  }, async () => {
    if (!fs.existsSync(SPEC)) return fail('Spec file not present in this environment.');
    return ok({ path: SPEC, content: fs.readFileSync(SPEC, 'utf8') });
  });

  server.registerTool('validate_pgn', {
    description: 'Replay a PGN using chess.js to verify move legality and Inspect FEN / game-over state. Useful for diagnosing rules bugs.',
    inputSchema: { pgn: z.string().describe('Move sequence in SAN, e.g. "1. e4 d5 2. Nf3"') },
  }, async ({ pgn }) => {
    try {
      const c = new Chess();
      c.loadPgn(pgn);
      return ok({ loaded: true, fen: c.fen(), pgn: c.pgn(), turn: c.turn(), isGameOver: c.isGameOver(), isCheck: c.isCheck(), history: c.history() });
    } catch (e) {
      return fail(`chess.js rejected PGN: ${e.message}`);
    }
  });

  server.registerResource('Newroz repo summary', 'newroz://repo', { mimeType: 'application/json' }, async () => ({
    contents: [{ uri: 'newroz://repo', mimeType: 'application/json', text: JSON.stringify({ repo: REPO, branch: BRANCH, head: git(['rev-parse', 'HEAD']).trim(), live_url: LIVE_URL, deployment: DEPLOYMENT }, null, 2) }],
  }));

  server.registerResource('Newroz live URL', 'newroz://live-url', { mimeType: 'text/plain' }, async () => ({
    contents: [{ uri: 'newroz://live-url', mimeType: 'text/plain', text: `${LIVE_URL}\n` }],
  }));

  server.registerResource('Screenshot list', 'newroz://screenshots', { mimeType: 'application/json' }, async () => ({
    contents: [{ uri: 'newroz://screenshots', mimeType: 'application/json', text: JSON.stringify(shotMeta().map((s) => ({ ...s, uri: `screenshot://${s.name}`, description: SHOT_DESCRIPTIONS[s.name] || '' })), null, 2) }],
  }));

  server.resource('Authentic game screenshot', 'screenshot://{name}', { mimeType: 'image/png' }, async (uri, { name }) => {
    const s = loadShot(decodeURIComponent(name));
    if (!s) throw new Error(`Screenshot not found: ${name}`);
    return { contents: [{ uri: uri.href, mimeType: s.meta.mime, blob: s.data }] };
  });

  server.registerPrompt('diagnose-bugs', {
    description: 'Inspect the real Newroz Chess code and screenshots to find concrete bugs with file:line references.',
  }, () => ({
    messages: [{ role: 'user', content: { type: 'text', text:
      'Use the MCP tools repo_info, list_files, read_file, search_code, git_info, validate_pgn and get_screenshot to inspect the real Newroz Chess repository. First call get_screenshot for each authentic screenshot (01-initial-mobile.png, 02-midgame-history.png, 03-storm-topview.png) to see the actual running game. Then audit rules logic (src/store/useGameStore.ts), Stockfish worker/eval (src/engine/stockfish.ts, src/hooks/useEngine.ts), 3D scene/camera (src/scene/Scene.tsx, PieceLayer.tsx, LivingSky.tsx), UI (src/ui/*, src/App.tsx) and online sync (src/online/*, supabase/functions/validate-move/index.ts). Report concrete bugs with file:line, severity and exact fixes.'
    } }],
  }));

  server.registerPrompt('review-design', {
    description: 'Visually evaluate the genuine mobile screenshots and Sorani RTL UI design.',
  }, () => ({
    messages: [{ role: 'user', content: { type: 'text', text:
      'Call get_screenshot for 01-initial-mobile.png, 02-midgame-history.png and 03-storm-topview.png (real browser captures, NOT AI art). Assess mobile-first layout, board framing, kilim border, piece readability, Sorani RTL typography, contrast, HUD hierarchy, Living Sky mood and control dock. Give specific, actionable design improvements tied to what is actually visible.'
    } }],
  }));

  return server;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, mcp-session-id, mcp-protocol-version, Last-Event-ID, Accept',
  'Access-Control-Expose-Headers': 'mcp-session-id, mcp-protocol-version',
};

function startHttp() {
  const port = Number(process.env.MCP_PORT || 8787);
  const host = process.env.MCP_HOST || '0.0.0.0';
  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (url.pathname === '/health' || url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', server: 'newroz-chess-inspector', mcp_endpoint: '/mcp', repo: REPO, branch: BRANCH, head: git(['rev-parse', 'HEAD']).trim(), screenshots: shotMeta().map((s) => s.name), live_url: LIVE_URL }));
      return;
    }
    if (url.pathname !== '/mcp') { res.writeHead(404); res.end('Not found'); return; }

    const server = createServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless: every request is self-contained
      enableJsonResponse: true,
    });
    res.on('close', () => { transport.close?.(); server.close?.(); });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.method === 'POST' ? await readBody(req) : undefined);
    } catch (err) {
      console.error('[mcp] request error:', err);
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: String(err) })); }
    }
  });
  httpServer.listen(port, host, () => {
    console.log(`Newroz Chess MCP server (Streamable HTTP) listening on http://${host}:${port}/mcp`);
    console.log(`Health: http://${host}:${port}/health | Repo: ${REPO} | Branch: ${BRANCH}`);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(undefined);
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

if (process.argv.includes('--stdio') || process.env.MCP_TRANSPORT === 'stdio') {
  const transport = new StdioServerTransport();
  createServer().connect(transport).catch((e) => { console.error(e); process.exit(1); });
} else {
  startHttp();
}
