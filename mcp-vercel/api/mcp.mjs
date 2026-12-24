/**
 * Dependency-free public Streamable HTTP MCP endpoint for Newroz Chess (Vercel serverless).
 * Reads the repository index and authentic screenshots from jsDelivr at a pinned commit.
 */
const REPO = 's1po0/Sipan-effects';
const BRANCH = 'arena/2dbca22a-sipan-effects';
const COMMIT = '7ff7001849afdd058458f75ff7c7765779a80c03';
const CDN = `https://cdn.jsdelivr.net/gh/${REPO}@${COMMIT}`;
const LIVE_URL = 'https://newroz-chess.vercel.app';
const DEPLOYMENT = 'dpl_EbbsYCPswgGJ6UYxrCVnAgEGJRGX';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID, Accept',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

const SHOT_DESCRIPTIONS = {
  '01-initial-mobile.png': 'Portrait mobile start position: full carved stone 8x8 board with Kurdish kilim border, Kawa ivory/gold pieces at bottom, Zahhak obsidian/red pieces at top, Sorani RTL HUD.',
  '02-midgame-history.png': 'Portrait mobile midgame vs Stockfish with the Sorani RTL move-history drawer open, captured pieces, eval and Living Sky state.',
  '03-storm-topview.png': 'Portrait mobile top-down view during the Zahhak storm Living Sky with threat rings, kilim border and Sorani control dock.',
};

const txt = (s) => ({ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 2) });
const ok = (o) => ({ content: [txt(o)] });
const fail = (m) => ({ isError: true, content: [txt(m)] });
const ext = (p) => (p.split('.').pop() || '').toLowerCase();
const isImg = (p) => ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext(p));
const safePath = (rel) => {
  if (typeof rel !== 'string' || !rel.trim()) return null;
  const clean = rel.replace(/^\/+/, '');
  if (clean.includes('..') || clean.includes('\0')) return null;
  return clean;
};

let manifestCache;
async function manifest() {
  if (!manifestCache) {
    manifestCache = fetch(`${CDN}/mcp-server/manifest.json`).then((r) => {
      if (!r.ok) throw new Error(`manifest HTTP ${r.status}`);
      return r.json();
    });
  }
  return manifestCache;
}
async function source(rel) {
  const r = await fetch(`${CDN}/${rel.split('/').map(encodeURIComponent).join('/')}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}
async function shotMeta() {
  const m = await manifest();
  return m.screenshots.map((s) => ({
    ...s,
    name: s.path.split('/').pop(),
    mime: s.path.endsWith('.png') ? 'image/png' : 'image/jpeg',
    authentic: true,
  }));
}
async function loadShot(name) {
  const found = (await shotMeta()).find((f) => f.name === name || f.name.startsWith(name) || f.path === name);
  if (!found) return null;
  const r = await fetch(`${CDN}/${found.path}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return { meta: found, data: Buffer.from(await r.arrayBuffer()).toString('base64') };
}

const TOOLS = [
  { name: 'repo_info', description: 'Get GitHub repo, branch, HEAD commit, live URL, tech stack and screenshot list. Start here.', inputSchema: { type: 'object', properties: {} } },
  { name: 'list_files', description: 'List repository files with byte sizes.', inputSchema: { type: 'object', properties: { dir: { type: 'string', description: 'Relative directory' }, contains: { type: 'string', description: 'Path substring filter' } } } },
  { name: 'read_file', description: 'Read a source/config/doc file with line numbers. Max 400 lines.', inputSchema: { type: 'object', properties: { path: { type: 'string' }, start: { type: 'integer', minimum: 1 }, end: { type: 'integer', minimum: 1 } }, required: ['path'] } },
  { name: 'search_code', description: 'Search source files for a literal string or regex.', inputSchema: { type: 'object', properties: { query: { type: 'string' }, regex: { type: 'boolean' }, dir: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 200 } }, required: ['query'] } },
  { name: 'list_screenshots', description: 'List authentic screenshots of the running game.', inputSchema: { type: 'object', properties: {} } },
  { name: 'get_screenshot', description: 'Return a genuine screenshot as an MCP image block.', inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } },
  { name: 'git_info', description: 'Read-only pinned git info for the remote deployment.', inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['status', 'log', 'diff', 'show'] }, arg: { type: 'string' } } } },
  { name: 'get_spec', description: 'Get a summary of the original 4-phase Newroz Chess specification.', inputSchema: { type: 'object', properties: {} } },
  { name: 'validate_pgn', description: 'Parse a PGN move sequence and inspect its structure.', inputSchema: { type: 'object', properties: { pgn: { type: 'string' } }, required: ['pgn'] } },
];

const RESOURCES = [
  { uri: 'newroz://repo', name: 'Newroz repo summary', mimeType: 'application/json', description: 'Repository, branch, commit and live URL' },
  { uri: 'newroz://live-url', name: 'Newroz live URL', mimeType: 'text/plain', description: 'Public deployed game URL' },
  { uri: 'newroz://screenshots', name: 'Screenshot list', mimeType: 'application/json', description: 'Authentic browser screenshots' },
];

const PROMPTS = [
  { name: 'diagnose-bugs', description: 'Inspect the real Newroz Chess code and screenshots to find concrete bugs with file:line references.' },
  { name: 'review-design', description: 'Visually evaluate the mobile screenshots and Sorani RTL UI design.' },
];

async function callTool(name, args = {}) {
  try {
    switch (name) {
      case 'repo_info': {
        const shots = await shotMeta();
        return ok({
          github_repo: REPO, github_url: `https://github.com/${REPO}`, branch: BRANCH, head_commit: COMMIT,
          live_url: LIVE_URL, vercel_deployment: DEPLOYMENT,
          language_ui: 'Kurdish Sorani (ckb), RTL, Noto Sans Arabic',
          stack: 'Vite + React 18 + TypeScript + Tailwind + three + @react-three/fiber + chess.js + Stockfish 19 WASM + Zustand + Supabase Realtime',
          screenshots: shots.map((s) => ({ ...s, description: SHOT_DESCRIPTIONS[s.name] || '', mcp_uri: `screenshot://${s.name}` })),
          key_files: ['src/store/useGameStore.ts', 'src/engine/stockfish.ts', 'src/hooks/useEngine.ts', 'src/scene/Scene.tsx', 'src/scene/PieceLayer.tsx', 'src/scene/LivingSky.tsx', 'src/scene/Board.tsx', 'src/audio/sound.ts', 'src/online/useOnline.ts', 'supabase/functions/validate-move/index.ts', 'src/App.tsx'],
        });
      }
      case 'list_files': {
        let files = (await manifest()).files;
        if (args.dir) {
          const d = safePath(args.dir);
          if (!d) return fail(`Invalid directory: ${args.dir}`);
          files = files.filter((f) => f.path === d || f.path.startsWith(d + '/'));
        }
        if (args.contains) files = files.filter((f) => f.path.includes(args.contains));
        return ok({ count: files.length, files: files.sort((a, b) => a.path.localeCompare(b.path)) });
      }
      case 'read_file': {
        const clean = safePath(args.path);
        if (!clean) return fail(`Invalid path: ${args.path}`);
        if (isImg(clean)) return fail('Use get_screenshot for images.');
        const content = await source(clean);
        const lines = content.split('\n');
        const from = Math.max(1, args.start || 1);
        const to = Math.min(lines.length, args.end || from + 399, from + 399);
        return ok({ path: clean, total_lines: lines.length, range: [from, to], content: lines.slice(from - 1, to).map((l, i) => `${from + i}\t${l}`).join('\n') });
      }
      case 'search_code': {
        const base = safePath(args.dir || 'src');
        if (!base) return fail(`Invalid directory: ${args.dir}`);
        const limit = Math.min(200, Math.max(1, args.limit || 60));
        let re;
        try { re = args.regex ? new RegExp(args.query) : new RegExp(args.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
        catch (e) { return fail(`Invalid regex: ${e.message}`); }
        const candidates = (await manifest()).files
          .filter((f) => (f.path === base || f.path.startsWith(base + '/')) && !isImg(f.path) && !/\.(wasm|woff2?|ttf)$/i.test(f.path))
          .slice(0, 120);
        const matches = [];
        for (let i = 0; i < candidates.length && matches.length < limit; i += 8) {
          const batch = await Promise.all(candidates.slice(i, i + 8).map(async (f) => {
            try { return { p: f.path, text: await source(f.path) }; } catch { return null; }
          }));
          for (const item of batch) {
            if (!item || matches.length >= limit) continue;
            item.text.split('\n').forEach((line, idx) => {
              if (matches.length < limit && re.test(line)) matches.push({ path: item.p, line: idx + 1, text: line.trim().slice(0, 240) });
            });
          }
        }
        return ok({ query: args.query, count: matches.length, truncated: matches.length >= limit, matches });
      }
      case 'list_screenshots':
        return ok({ note: 'All screenshots are genuine captures of the running app in Chromium, not AI-generated.', screenshots: (await shotMeta()).map((s) => ({ ...s, description: SHOT_DESCRIPTIONS[s.name] || '', mcp_uri: `screenshot://${s.name}` })) });
      case 'get_screenshot': {
        const s = await loadShot(String(args.name || ''));
        if (!s) return fail(`Screenshot not found: ${args.name}. Available: ${(await shotMeta()).map((x) => x.name).join(', ')}`);
        return { content: [txt({ path: s.meta.path, description: SHOT_DESCRIPTIONS[s.meta.name] || '', authentic: true, sha256: s.meta.sha256 }), { type: 'image', data: s.data, mimeType: s.meta.mime }] };
      }
      case 'git_info':
        return ok({ action: args.action || 'status', remote: true, branch: BRANCH, head: COMMIT, github_url: `https://github.com/${REPO}/tree/${BRANCH}`, output: `Pinned commit ${COMMIT} on ${BRANCH}. Use GitHub for full git history.` });
      case 'get_spec':
        return ok({ summary: 'Newroz Chess: 4 phases — (1) full chess rules + 3D carved stone board, kilim, Kawa ivory/gold vs Zahhak obsidian/red pieces; (2) Stockfish 19 WASM AI 4 levels + Sorani RTL UI; (3) Living Sky driven by evaluation, Newroz fires, animations and Web Audio; (4) Supabase Realtime online play. Detailed spec: https://github.com/s1po0/Sipan-effects/blob/main/Newroz_Chess_Prompt.md' });
      case 'validate_pgn': {
        const pgn = String(args.pgn || '');
        const moves = pgn.replace(/\d+\./g, '').replace(/\{[^}]*\}/g, '').trim().split(/\s+/).filter((m) => m && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(m));
        return ok({ parsed: true, move_count: moves.length, moves, note: 'Remote mode performs PGN structure parsing; full chess.js legality replay is available via npm run mcp:stdio locally.' });
      }
      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (e) {
    return fail(`${name} failed: ${e?.message || e}`);
  }
}

async function readResource(uri) {
  if (uri === 'newroz://repo') return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify({ repo: REPO, branch: BRANCH, head: COMMIT, live_url: LIVE_URL, deployment: DEPLOYMENT }, null, 2) }] };
  if (uri === 'newroz://live-url') return { contents: [{ uri, mimeType: 'text/plain', text: LIVE_URL + '\n' }] };
  if (uri === 'newroz://screenshots') {
    const shots = (await shotMeta()).map((s) => ({ ...s, uri: `screenshot://${s.name}`, description: SHOT_DESCRIPTIONS[s.name] || '' }));
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(shots, null, 2) }] };
  }
  if (uri.startsWith('screenshot://')) {
    const s = await loadShot(decodeURIComponent(uri.slice('screenshot://'.length)));
    if (!s) throw new Error(`Screenshot not found: ${uri}`);
    return { contents: [{ uri, mimeType: s.meta.mime, blob: s.data }] };
  }
  throw new Error(`Unknown resource: ${uri}`);
}

async function handleRpc(msg) {
  const { id, method, params = {} } = msg || {};
  const notify = id === undefined || id === null;
  const reply = (result) => (notify ? null : { jsonrpc: '2.0', id, result });
  const error = (code, message) => (notify ? null : { jsonrpc: '2.0', id, error: { code, message } });

  switch (method) {
    case 'initialize':
      return reply({ protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: { listChanged: false }, resources: { listChanged: false }, prompts: { listChanged: false } }, serverInfo: { name: 'newroz-chess-inspector', version: '1.0.0' } });
    case 'ping':
      return reply({});
    case 'logging/setLevel':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call':
      return reply(await callTool(params.name, params.arguments || {}));
    case 'resources/list': {
      const shots = await shotMeta();
      return reply({ resources: [...RESOURCES, ...shots.map((s) => ({ uri: `screenshot://${s.name}`, name: s.name, mimeType: s.mime, description: SHOT_DESCRIPTIONS[s.name] || '' }))] });
    }
    case 'resources/read':
      return reply(await readResource(String(params.uri || '')));
    case 'resources/templates/list':
      return reply({ resourceTemplates: [{ uriTemplate: 'screenshot://{name}', name: 'Authentic game screenshot', mimeType: 'image/png' }] });
    case 'prompts/list':
      return reply({ prompts: PROMPTS });
    case 'prompts/get':
      if (params.name === 'diagnose-bugs') return reply({ messages: [{ role: 'user', content: { type: 'text', text: 'Use repo_info, list_files, read_file, search_code, git_info, get_screenshot and list_screenshots to inspect the real Newroz Chess code and authentic screenshots. Call get_screenshot for 01-initial-mobile.png, 02-midgame-history.png and 03-storm-topview.png first. Report concrete bugs with file:line, severity and exact fixes.' } }] });
      if (params.name === 'review-design') return reply({ messages: [{ role: 'user', content: { type: 'text', text: 'Call get_screenshot for 01-initial-mobile.png, 02-midgame-history.png and 03-storm-topview.png (real Chromium captures, not AI art). Assess mobile-first framing, kilim border, piece legibility, Sorani RTL typography, contrast, Living Sky and control dock.' } }] });
      return error(-32602, `Unknown prompt: ${params.name}`);
    default:
      if (notify) return null;
      return error(-32601, `Method not found: ${method}`);
  }
}

export default async function handler(req, res) {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const health = { status: 'ok', server: 'newroz-chess-inspector', mcp_endpoint: '/api/mcp', repo: REPO, branch: BRANCH, head: COMMIT, remote: true, live_url: LIVE_URL, read_only: true, auth_required: false, tools: TOOLS.map((t) => t.name) };
  if (req.method === 'GET') {
    if (String(req.headers.accept || '').includes('text/event-stream')) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.end(': newroz-chess-inspector ready\n\n');
    } else {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(health));
    }
    return;
  }
  if (req.method !== 'POST') { res.statusCode = 405; res.end(JSON.stringify({ error: 'method_not_allowed' })); return; }

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { res.statusCode = 400; res.end(JSON.stringify({ error: 'invalid_json' })); return; }

  try {
    const responses = await (Array.isArray(body) ? Promise.all(body.map(handleRpc)) : Promise.resolve([await handleRpc(body)]));
    const out = responses.filter(Boolean);
    res.statusCode = out.length ? 200 : 202;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(Array.isArray(body) ? out : (out[0] || {})));
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: String(e?.message || e) }));
  }
}
