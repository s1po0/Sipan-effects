/**
 * Sipan Effects — public remote MCP endpoint (Vercel serverless).
 * Dependency-free JSON-RPC (Streamable HTTP style) over the shared core in
 * mcp-server/core.mjs, so the hosted endpoint exposes exactly the same
 * tools as the local stdio/HTTP server.
 *
 * NOTE: serverless state is in-memory on a warm instance. For durable,
 * file-backed projects run the local server (`npm run mcp` / `npm run mcp:stdio`).
 */
import {
  TOOLS, PROMPTS, callTool, createSession, projectSummary, renderPreviewSvg,
} from '../../mcp-server/core.mjs';

const LIVE_URL = 'https://sipan-effects.vercel.app';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID, Accept',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
};

const session = (globalThis.__sipanSession ||= createSession(null, null));

const txt = (s) => ({ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 2) });
const ok = (o) => ({ content: [txt(o)] });

const RESOURCES = [
  { uri: 'sipan://project', name: 'Sipan project (full JSON)', mimeType: 'application/json', description: 'The current video project an agent is editing' },
  { uri: 'sipan://project/summary', name: 'Sipan project summary', mimeType: 'application/json', description: 'Compact timeline summary' },
  { uri: 'sipan://catalog', name: 'Sipan catalog', mimeType: 'application/json', description: 'Filters, effects, transitions, presets, scenes, music' },
];

function toolResult(name, args) {
  const data = callTool(session, name, args || {});
  if (name === 'render_preview' && data?.svg) {
    const { svg, ...summary } = data;
    return {
      content: [
        txt(summary),
        { type: 'image', data: Buffer.from(svg, 'utf8').toString('base64'), mimeType: 'image/svg+xml' },
      ],
    };
  }
  return ok(data);
}

async function readResource(uri) {
  if (uri === 'sipan://project') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(session.project, null, 2) }] };
  }
  if (uri === 'sipan://project/summary') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(projectSummary(session.project), null, 2) }] };
  }
  if (uri === 'sipan://catalog') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(callTool(session, 'list_catalog', {}), null, 2) }] };
  }
  const m = uri.match(/^sipan:\/\/preview\/([\d.]+)$/);
  if (m) {
    const svg = renderPreviewSvg(session.project, Number(m[1]) || 0);
    return { contents: [{ uri, mimeType: 'image/svg+xml', blob: Buffer.from(svg, 'utf8').toString('base64') }] };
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
      return reply({ tools: TOOLS });
    case 'tools/call':
      try {
        return reply(toolResult(params.name, params.arguments || {}));
      } catch (e) {
        return reply({ isError: true, content: [txt(`Error in ${params.name}: ${e?.message || e}`)] });
      }
    case 'resources/list':
      return reply({ resources: RESOURCES });
    case 'resources/read':
      try {
        return reply(await readResource(String(params.uri || '')));
      } catch (e) {
        return error(-32602, String(e?.message || e));
      }
    case 'resources/templates/list':
      return reply({ resourceTemplates: [{ uriTemplate: 'sipan://preview/{time}', name: 'Sipan preview frame (SVG)', mimeType: 'image/svg+xml' }] });
    case 'prompts/list':
      return reply({ prompts: PROMPTS.map((p) => ({ name: p.name, description: p.description })) });
    case 'prompts/get': {
      const prompt = PROMPTS.find((p) => p.name === params.name);
      if (!prompt) return error(-32602, `Unknown prompt: ${params.name}`);
      return reply({ messages: [{ role: 'user', content: { type: 'text', text: prompt.text } }] });
    }
    default:
      return notify ? null : error(-32601, `Method not found: ${method}`);
  }
}

export default async function handler(req, res) {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return; }
  const summary = projectSummary(session.project);

  if (req.method === 'GET') {
    if (String(req.headers.accept || '').includes('text/event-stream')) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream');
      res.end(': sipan-effects-mcp ready\n\n');
    } else {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        status: 'ok',
        server: 'sipan-effects-mcp',
        version: '2.0.0',
        mcp_endpoint: '/api/mcp',
        live_url: LIVE_URL,
        revision: session.project.revision,
        project_name: session.project.name,
        duration: summary.duration,
        tools: TOOLS.map((t) => t.name),
        resources: RESOURCES.map((r) => r.uri),
        prompts: PROMPTS.map((p) => p.name),
        auth_required: false,
        state_persistence: 'in-memory on warm instance — run the local MCP server for a durable project file',
      }));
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
