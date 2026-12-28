// Sipan Effects — public MCP endpoint (Supabase Edge Function / Deno).
//
// ONE link PER PROJECT (the app's MCP panel shows the link for the
// project currently open):
//   https://cbkddsztcivllpwzflkx.supabase.co/functions/v1/sipan-mcp/<projectId>
//
// Any AI (Claude custom connector, Claude Code, Cursor…) connects to the
// project's own link and works on that project's cloud copy — even while
// the phone app is closed. Project state persists in Postgres table
// `sipan_mcp_state` (one row per project id), so the app pulls the AI's
// changes with "لە MCP وەربگرە" and pushes its own with "بۆ MCP بنێرە".
// The bare URL (no id) maps to the legacy 'main' row for compatibility.
//
// The shared pure-JS core (mcp-server/core.mjs) is fetched from the repo
// over jsDelivr at cold start (single source of truth, no Node APIs).

const CORE_URLS = [
  'https://cdn.jsdelivr.net/gh/s1po0/Sipan-effects@arena/ba4f205c-sipan-effects/mcp-server/core.mjs',
  'https://raw.githubusercontent.com/s1po0/Sipan-effects/arena/ba4f205c-sipan-effects/mcp-server/core.mjs',
];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID, Accept',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// deno-lint-ignore no-explicit-any
type Any = any;

let core: Any = null;
// One in-memory session per project row (warm isolates only; Postgres is
// the durable copy and is re-read on cold start / first touch per row).
const sessions = new Map<string, Any>();
const sessionLoadings = new Map<string, Promise<Any>>();

async function loadCore(): Promise<Any> {
  if (core) return core;
  let lastErr: unknown = null;
  for (const url of CORE_URLS) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`core fetch ${res.status} ${url}`);
      const src = await res.text();
      // Data-URL import: plain fetch transport, no Deno remote-module graph.
      core = await import(`data:text/javascript;base64,${b64(src)}`) as Any;
      return core;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

/** Project id from the URL path after the function slug; 'main' if absent. */
function rowIdFromUrl(req: Request): string {
  try {
    const pathname = new URL(req.url).pathname;
    const marker = '/sipan-mcp/';
    const idx = pathname.indexOf(marker);
    if (idx === -1) return 'main';
    const seg = decodeURIComponent(pathname.slice(idx + marker.length).split('/')[0] || '');
    // ids look like 'project-xxxx'; accept word chars and dashes only.
    if (/^[A-Za-z0-9_-]{1,128}$/.test(seg)) return seg;
    return 'main';
  } catch {
    return 'main';
  }
}

async function dbGetProject(rowId: string): Promise<unknown> {
  if (!SUPABASE_URL || !SERVICE_KEY) return null;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/sipan_mcp_state?id=eq.${encodeURIComponent(rowId)}&select=project`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? (rows[0]?.project ?? null) : null;
}

async function dbPutProject(rowId: string, project: unknown): Promise<void> {
  if (!SUPABASE_URL || !SERVICE_KEY) return;
  await fetch(`${SUPABASE_URL}/rest/v1/sipan_mcp_state`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ id: rowId, project, updated_at: new Date().toISOString() }),
  });
}

async function dbPing(note: string): Promise<void> {
  if (!SUPABASE_URL || !SERVICE_KEY) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/sipan_mcp_pings`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({ ts: new Date().toISOString(), note: note.slice(0, 200) }),
    });
  } catch {
    /* heartbeat is diagnostic only */
  }
}

async function getSession(rowId: string): Promise<Any> {
  const existing = sessions.get(rowId);
  if (existing) return existing;
  let loading = sessionLoadings.get(rowId);
  if (!loading) {
    loading = (async () => {
      const c = await loadCore();
      let initial: unknown = null;
      try {
        initial = await dbGetProject(rowId);
      } catch {
        initial = null;
      }
      // No row yet: start BLANK (never the demo) with this project's id.
      const seed = initial ?? (rowId === 'main' ? c.blankProject() : { ...c.blankProject(), id: rowId });
      if (!initial) {
        try { await dbPutProject(rowId, seed); } catch { /* best-effort */ }
      }
      const sess = c.createSession({ project: seed });
      sessions.set(rowId, sess);
      return sess;
    })().catch((e) => {
      sessionLoadings.delete(rowId);
      throw e;
    });
    sessionLoadings.set(rowId, loading);
  }
  return loading;
}

const txt = (s: unknown) => ({ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 2) });
const ok = (o: unknown) => ({ content: [txt(o)] });

function b64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CH)));
  }
  return btoa(bin);
}

const RESOURCES = [
  { uri: 'sipan://project', name: 'Sipan project (full JSON)', mimeType: 'application/json', description: 'The current video project an agent is editing' },
  { uri: 'sipan://project/summary', name: 'Sipan project summary', mimeType: 'application/json', description: 'Compact timeline summary' },
  { uri: 'sipan://catalog', name: 'Sipan catalog', mimeType: 'application/json', description: 'Filters, effects, transitions, presets, scenes, music' },
];

async function toolResult(rowId: string, name: string, args: Any): Promise<Any> {
  const c = await loadCore();
  const sess = await getSession(rowId);
  // Optimistic concurrency: a studio push must name the server revision
  // it was edited against. Stale pushes are rejected so the studio can
  // reload + three-way merge instead of overwriting agent edits.
  // (Agents calling import_project without baseRevision are unaffected.)
  if (name === 'import_project' && typeof args?.baseRevision === 'number') {
    if (args.baseRevision !== sess.project.revision) {
      return { isError: true, content: [txt(`STALE_BASE_REVISION server=${sess.project.revision} base=${args.baseRevision}`)] };
    }
  }
  const before = JSON.stringify(sess.project ?? null);
  const data = c.callTool(sess, name, args || {});
  if (JSON.stringify(sess.project ?? null) !== before) {
    try {
      await dbPutProject(rowId, sess.project);
    } catch {
      /* persist best-effort; in-memory session still correct on warm isolate */
    }
  }
  if (name === 'render_preview' && data?.svg) {
    const { svg, ...summary } = data;
    return {
      content: [
        txt(summary),
        { type: 'image', data: b64(svg), mimeType: 'image/svg+xml' },
      ],
    };
  }
  return ok(data);
}

async function readResource(rowId: string, uri: string): Promise<Any> {
  const c = await loadCore();
  const sess = await getSession(rowId);
  if (uri === 'sipan://project') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(sess.project, null, 2) }] };
  }
  if (uri === 'sipan://project/summary') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(c.projectSummary(sess.project), null, 2) }] };
  }
  if (uri === 'sipan://catalog') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(c.callTool(sess, 'list_catalog', {}), null, 2) }] };
  }
  const m = uri.match(/^sipan:\/\/preview\/([\d.]+)$/);
  if (m) {
    const svg = c.renderPreviewSvg(sess.project, Number(m[1]) || 0);
    return { contents: [{ uri, mimeType: 'image/svg+xml', blob: b64(svg) }] };
  }
  throw new Error(`Unknown resource: ${uri}`);
}

async function handleRpc(rowId: string, msg: Any): Promise<Any> {
  const c = await loadCore();
  const { id, method, params = {} } = msg || {};
  const notify = id === undefined || id === null;
  const reply = (result: unknown) => (notify ? null : { jsonrpc: '2.0', id, result });
  const error = (code: number, message: string) => (notify ? null : { jsonrpc: '2.0', id, error: { code, message } });

  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: params.protocolVersion || '2025-06-18',
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: 'sipan-effects-mcp', version: '2.0.0' },
      });
    case 'ping':
      return reply({});
    case 'logging/setLevel':
      return reply({});
    case 'tools/list':
      return reply({ tools: c.TOOLS });
    case 'tools/call':
      try {
        return reply(await toolResult(rowId, String(params.name || ''), params.arguments || {}));
      } catch (e) {
        return reply({ isError: true, content: [txt(`Error in ${params.name}: ${e instanceof Error ? e.message : String(e)}`)] });
      }
    case 'resources/list':
      return reply({ resources: RESOURCES });
    case 'resources/read':
      try {
        return reply(await readResource(rowId, String(params.uri || '')));
      } catch (e) {
        return error(-32602, e instanceof Error ? e.message : String(e));
      }
    case 'resources/templates/list':
      return reply({ resourceTemplates: [{ uriTemplate: 'sipan://preview/{time}', name: 'Sipan preview frame (SVG)', mimeType: 'image/svg+xml' }] });
    case 'prompts/list':
      return reply({ prompts: (c.PROMPTS || []).map((p: Any) => ({ name: p.name, description: p.description })) });
    case 'prompts/get': {
      const prompt = (c.PROMPTS || []).find((p: Any) => p.name === params.name);
      if (!prompt) return error(-32602, `Unknown prompt: ${params.name}`);
      return reply({ messages: [{ role: 'user', content: { type: 'text', text: prompt.text } }] });
    }
    default:
      return notify ? null : error(-32601, `Method not found: ${method}`);
  }
}

function jsonResponse(status: number, body: unknown, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extraHeaders },
  });
}

Deno.serve(async (req: Request) => {
  const method = req.method.toUpperCase();
  const rowId = rowIdFromUrl(req);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  try {
    const c = await loadCore();

    if (method === 'GET') {
      const accept = req.headers.get('accept') || '';
      if (accept.includes('text/event-stream')) {
        return new Response(': sipan-effects-mcp ready\n\n', {
          status: 200,
          headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' },
        });
      }
      const sess = await getSession(rowId);
      await dbPing('get-ok:' + rowId);
      const summary = c.projectSummary(sess.project);
      return jsonResponse(200, {
        status: 'ok',
        server: 'sipan-effects-mcp',
        version: '2.0.0',
        project_id: rowId,
        revision: sess.project?.revision,
        project_name: sess.project?.name,
        duration: summary?.duration,
        tools: (c.TOOLS || []).map((t: Any) => t.name),
        auth_required: false,
        state_persistence: 'supabase-postgres (sipan_mcp_state, one row per project)',
      });
    }

    if (method !== 'POST') {
      return jsonResponse(405, { error: 'method_not_allowed' });
    }

    const raw = await req.text();
    let body: Any;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      return jsonResponse(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }

    const wantsSse = (req.headers.get('accept') || '').includes('text/event-stream');
    const msgs = Array.isArray(body) ? body : [body];
    const out: Any[] = [];
    for (const m of msgs) {
      const r = await handleRpc(rowId, m);
      if (r) out.push(r);
    }

    const extra: Record<string, string> = {};
    const isInitialize = msgs.some((m: Any) => m && m.method === 'initialize');
    if (isInitialize) extra['Mcp-Session-Id'] = 'sipan-' + rowId;

    if (out.length === 0) {
      return new Response(null, { status: 202, headers: { ...CORS, ...extra } });
    }
    const payload = Array.isArray(body) ? out : out[0];
    if (wantsSse) {
      const frame = out.map((o: Any) => `event: message\ndata: ${JSON.stringify(o)}\n\n`).join('');
      return new Response(frame, {
        status: 200,
        headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', ...extra },
      });
    }
    return jsonResponse(200, payload, extra);
  } catch (e) {
    await dbPing('error:' + rowId + ': ' + (e instanceof Error ? e.message : String(e)));
    return jsonResponse(500, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32603, message: e instanceof Error ? e.message : String(e) },
    });
  }
});
