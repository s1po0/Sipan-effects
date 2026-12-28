import { createSession, callTool, TOOLS, type McpSession } from '../../mcp-server/core.mjs';
import { useStudioStore } from '../store/useStudioStore';

/**
 * Shared JSON-RPC handler used by the native LAN server (Android plugin).
 * Mirrors the hosted endpoint in mcp-vercel/api/mcp.mjs but runs inside
 * the app so it can push/pull the *live* project that is open on screen.
 */

export function isRelativeApiPath(path: string): boolean {
  const p = path.split('?')[0];
  return p === '/mcp' || p === '/api/mcp' || p === '/health' || p === '/';
}

// One shared session so initialize/tools/list/call stay consistent.
let session: McpSession | null = null;

function seedFromStore(): McpSession {
  const current = useStudioStore.getState().project;
  const initial = current ? { project: JSON.parse(JSON.stringify(current)) } : undefined;
  return createSession(initial);
}

function getSession(): McpSession {
  if (!session) {
    session = seedFromStore();
    return session;
  }
  // Follow the project currently open in the app when it changed externally
  // (user edited something on screen between agent calls and the session
  // object identity no longer matches). Tool results still write back via
  // loadProject below, which is the same path the panel's pull uses.
  const current = useStudioStore.getState().project;
  if ((session.project as unknown) !== (current as unknown)) {
    session = seedFromStore();
  }
  return session;
}

function applyExternalProject(project: unknown): void {
  // Same path as the MCP panel's pull: normalize + commit (undoable).
  useStudioStore.getState().loadProject(project as never);
}

export async function handleNativeRequest(
  method: string,
  path: string,
  body: string,
): Promise<{ status: number; body: string }> {
  const cleanPath = path.split('?')[0];
  const upper = method.toUpperCase();

  if (cleanPath === '/health') {
    return {
      status: 200,
      body: JSON.stringify({
        ok: true,
        service: 'sipan-effects-mcp',
        transport: 'native-lan',
        tools: TOOLS.length,
      }),
    };
  }

  if (upper === 'GET') {
    return {
      status: 200,
      body: JSON.stringify({
        name: 'sipan-effects-mcp',
        version: '1.0.0',
        description: 'Sipan Effects MCP server (on-device LAN). POST JSON-RPC to /mcp.',
        tools: TOOLS.length,
      }),
    };
  }

  if (upper !== 'POST') {
    return { status: 405, body: JSON.stringify({ error: 'method not allowed' }) };
  }

  let rpc: { id?: unknown; method?: string; params?: Record<string, unknown> } | null = null;
  try {
    rpc = JSON.parse(body || '{}');
  } catch {
    return {
      status: 400,
      body: JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }),
    };
  }
  if (!rpc || typeof rpc.method !== 'string') {
    return {
      status: 400,
      body: JSON.stringify({ jsonrpc: '2.0', id: rpc?.id ?? null, error: { code: -32600, message: 'Invalid Request' } }),
    };
  }

  const id = rpc.id ?? null;
  const params = (rpc.params ?? {}) as Record<string, unknown>;
  const sess = getSession();

  try {
    switch (rpc.method) {
      case 'initialize': {
        return {
          status: 200,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: '2024-11-05',
              capabilities: { tools: {} },
              serverInfo: { name: 'sipan-effects', version: '2.0.0' },
            },
          }),
        };
      }
      case 'ping':
        return { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id, result: {} }) };
      case 'tools/list':
        return { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id, result: { tools: TOOLS } }) };
      case 'tools/call': {
        const name = String(params.name ?? '');
        const args = (params.arguments ?? {}) as Record<string, unknown>;
        const before = JSON.stringify(sess.project ?? null);
        const result = callTool(sess, name, args);
        // Core replaces session.project on mutation; JSON compare also
        // catches any in-place mutation. Write back through the store so
        // the editor shows the agent's changes immediately (and undoable).
        if (JSON.stringify(sess.project ?? null) !== before) {
          applyExternalProject(sess.project);
        }
        return { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id, result }) };
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return { status: 204, body: '' };
      default:
        return {
          status: 200,
          body: JSON.stringify({
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${rpc.method}` },
          }),
        };
    }
  } catch (err) {
    return {
      status: 200,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
      }),
    };
  }
}
