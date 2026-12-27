#!/usr/bin/env node
/**
 * Sipan Effects MCP Server — full AI-agent control of the Kurdish video studio.
 *
 *   node mcp-server/index.mjs            Streamable HTTP  http://0.0.0.0:8787/mcp
 *   node mcp-server/index.mjs --stdio    stdio transport (Claude Desktop / Claude Code)
 *
 * The editor state lives in mcp-server/state/project.json (local mode) and is
 * shared with the web studio: the studio's MCP panel pushes/pulls the exact
 * same project JSON, and can live-sync agent edits. All tool logic is in
 * core.mjs — this file is only transport (SDK) + persistence.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  TOOLS, PROMPTS, callTool, createSession, projectSummary, serializeSession,
} from './core.mjs';

const HERE = fileURLToPath(import.meta.url);
const STATE_FILE = process.env.SIPAN_MCP_STATE || path.join(path.dirname(HERE), 'state', 'project.json');
const REPO = 's1po0/Sipan-effects';

let editor = null;
function getEditor() {
  if (editor) return editor;
  let initial = null;
  if (process.env.MCP_REMOTE !== '1') {
    try {
      if (fs.existsSync(STATE_FILE)) initial = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    } catch { initial = null; }
  }
  editor = createSession(initial, (data) => {
    if (process.env.MCP_REMOTE === '1') return;
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(data, null, 2));
  });
  return editor;
}

const text = (s) => ({ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 2) });

/** Convert a tool's JSON-schema properties into a Zod raw shape for the SDK. */
function zodShape(jsonSchema) {
  const shape = {};
  for (const [key, prop] of Object.entries(jsonSchema?.properties || {})) {
    let zod;
    const types = Array.isArray(prop.type) ? prop.type : [prop.type];
    if (types.includes('number')) zod = z.number();
    else if (types.includes('boolean')) zod = z.boolean();
    else if (types.includes('object')) zod = z.record(z.any());
    else if (types.includes('array')) zod = z.array(z.any());
    else zod = z.string();
    if (prop.description) zod = zod.describe(prop.description);
    shape[key] = zod.optional();
  }
  return shape;
}

export function createMcpServer() {
  const session = getEditor();
  const server = new McpServer({ name: 'sipan-effects-mcp', version: '2.0.0' });

  for (const tool of TOOLS) {
    server.registerTool(tool.name, {
      description: tool.description,
      inputSchema: zodShape(tool.inputSchema),
    }, async (args) => {
      try {
        const data = callTool(session, tool.name, args || {});
        if (tool.name === 'render_preview' && data?.svg) {
          const { svg, ...summary } = data;
          return {
            content: [
              text(summary),
              { type: 'image', data: Buffer.from(svg, 'utf8').toString('base64'), mimeType: 'image/svg+xml' },
            ],
          };
        }
        return { content: [text(data)] };
      } catch (e) {
        return { isError: true, content: [text(`Error in ${tool.name}: ${e?.message || e}`)] };
      }
    });
  }

  for (const prompt of PROMPTS) {
    server.registerPrompt(prompt.name, { description: prompt.description }, () => ({
      messages: [{ role: 'user', content: { type: 'text', text: prompt.text } }],
    }));
  }

  server.registerResource('Sipan project (full JSON)', 'sipan://project', { mimeType: 'application/json' }, async () => ({
    contents: [{ uri: 'sipan://project', mimeType: 'application/json', text: JSON.stringify(session.project, null, 2) }],
  }));
  server.registerResource('Sipan project summary', 'sipan://project/summary', { mimeType: 'application/json' }, async () => ({
    contents: [{ uri: 'sipan://project/summary', mimeType: 'application/json', text: JSON.stringify(projectSummary(session.project), null, 2) }],
  }));
  server.registerResource('Sipan catalog', 'sipan://catalog', { mimeType: 'application/json' }, async () => ({
    contents: [{ uri: 'sipan://catalog', mimeType: 'application/json', text: JSON.stringify(callTool(session, 'list_catalog', {}), null, 2) }],
  }));
  server.resource('Sipan preview frame (SVG)', 'sipan://preview/{time}', { mimeType: 'image/svg+xml' }, async (uri, { time }) => {
    const data = callTool(session, 'render_preview', { time: Number(time) || 0 });
    return { contents: [{ uri: uri.href, mimeType: 'image/svg+xml', blob: Buffer.from(data.svg, 'utf8').toString('base64') }] };
  });

  return server;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, mcp-session-id, mcp-protocol-version, Last-Event-ID, Accept',
  'Access-Control-Expose-Headers': 'mcp-session-id, mcp-protocol-version',
};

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

export async function handleMcpRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const session = getEditor();
  const summary = projectSummary(session.project);
  if (url.pathname === '/health' || url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      server: 'sipan-effects-mcp',
      version: '2.0.0',
      mcp_endpoint: '/mcp',
      repo: REPO,
      revision: session.project.revision,
      project_name: session.project.name,
      duration: summary.duration,
      clips: summary.clips,
      tools: TOOLS.map((t) => t.name),
      resources: ['sipan://project', 'sipan://project/summary', 'sipan://catalog', 'sipan://preview/{time}'],
      prompts: PROMPTS.map((p) => p.name),
      auth_required: false,
    }));
    return;
  }
  if (url.pathname.startsWith('/.well-known/')) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'no_oauth_required' }));
    return;
  }
  if (url.pathname !== '/mcp') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found — use POST /mcp (JSON-RPC) or GET /health' }));
    return;
  }

  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless: every request is self-contained
    enableJsonResponse: true,
  });
  res.on('close', () => { transport.close?.(); server.close?.(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.method === 'POST' ? await readBody(req) : undefined);
  } catch (err) {
    console.error('[sipan-mcp] request error:', err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(err) }));
    }
  }
}

function startHttp() {
  const port = Number(process.env.MCP_PORT || 8787);
  const host = process.env.MCP_HOST || '0.0.0.0';
  http.createServer(handleMcpRequest).listen(port, host, () => {
    const s = projectSummary(getEditor().project);
    console.log(`Sipan Effects MCP (Streamable HTTP) listening on http://${host}:${port}/mcp`);
    console.log(`Health: http://${host}:${port}/health | Project: "${s.name}" rev ${s.revision} | Tools: ${TOOLS.length}`);
  });
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === HERE;
if (invokedDirectly) {
  if (process.argv.includes('--stdio') || process.env.MCP_TRANSPORT === 'stdio') {
    createMcpServer().connect(new StdioServerTransport()).catch((e) => { console.error(e); process.exit(1); });
  } else {
    startHttp();
  }
}

export { serializeSession };
