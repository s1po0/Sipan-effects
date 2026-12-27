/** Minimal MCP Streamable-HTTP client for the Sipan Effects studio.
 *  All calls use RELATIVE urls (/api/mcp) — Vite proxies them server-side
 *  to the local MCP server (npm run mcp), so this also works behind the
 *  live-preview host. The browser never talks to localhost directly. */

export interface McpHealth {
  status: string
  server: string
  revision?: number
  tools?: string[]
  project_name?: string
  [k: string]: unknown
}

let rpcId = 0

export async function mcpHealth(): Promise<McpHealth> {
  const r = await fetch('/api/health', { headers: { Accept: 'application/json' } })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return (await r.json()) as McpHealth
}

async function rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
  const id = ++rpcId
  const r = await fetch('/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  })
  if (!r.ok) throw new Error(`MCP HTTP ${r.status}`)
  const data = await r.json().catch(() => null)
  if (data?.error) throw new Error(data.error.message || JSON.stringify(data.error))
  return data?.result
}

export async function mcpInitialize(): Promise<void> {
  await rpc('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'sipan-effects-studio', version: '2.0.0' },
  })
}

export interface ToolResultData {
  [k: string]: unknown
}

export async function mcpCallTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResultData> {
  const result = await rpc('tools/call', { name, arguments: args })
  const blocks: any[] = result?.content || []
  const textBlock = blocks.find((b) => b.type === 'text')
  if (result?.isError) throw new Error(textBlock?.text || 'MCP tool error')
  if (textBlock?.text) {
    try { return JSON.parse(textBlock.text) as ToolResultData } catch { return { text: textBlock.text } }
  }
  return { blocks }
}
