/** Minimal MCP client for the Sipan Effects studio.
 *
 * Transports, in priority order:
 *  1. Your own MCP link (set in the MCP panel — e.g. your PC running
 *     `npm run mcp` on the LAN, or your own Vercel deployment).
 *  2. The project's own public MCP (Supabase Edge Function):
 *     https://cbkddsztcivllpwzflkx.supabase.co/functions/v1/sipan-mcp/<projectId>
 *     (supabase/functions/sipan-mcp/ — one row per project in Postgres
 *     sipan_mcp_state; works even when the app is closed).
 *  3. Same-origin `/api/mcp` (web deployment with the API alongside).
 *  3b. On-device LAN server (Android): the native plugin listens on the
 *     phone's Wi-Fi (port 8787) and forwards to the in-app handler —
 *     external agents on the same Wi-Fi use http://<phone-ip>:8787/mcp.
 *  4. Embedded engine: the same pure-JS core (mcp-server/core.mjs) imported
 *     into the bundle and run in-process. This is what makes MCP WORK
 *     inside the Android APK, where no server can listen — the panel's
 *     push / pull / live-sync all function on-device.
 */

import { callTool, createSession, TOOLS, type McpSession } from '../../mcp-server/core.mjs'
import { useStudioStore } from '../store/useStudioStore'

export interface McpHealth {
  status: string
  server: string
  revision?: number
  tools?: string[]
  project_name?: string
  /** Which transport answered: remote HTTP server or the on-device engine. */
  mode?: 'remote' | 'embedded'
  /** RPC endpoint that answered, when remote. */
  endpoint?: string
  [k: string]: unknown
}

/** Public MCP base (Supabase Edge Function). A project's own MCP link
 * appends its id: `${MCP_BASE_URL}/<projectId>` (supabase/functions/sipan-mcp/). */
export const MCP_BASE_URL = 'https://cbkddsztcivllpwzflkx.supabase.co/functions/v1/sipan-mcp'
/** Back-compat: the bare base URL (legacy shared 'main' project row). */
export const DEFAULT_MCP_URL = MCP_BASE_URL

function currentProjectId(): string {
  try {
    const p = useStudioStore.getState().project
    return p && typeof p.id === 'string' ? p.id : ''
  } catch { return '' }
}

/** This project's own MCP link (falls back to the shared endpoint). */
export function projectMcpUrl(projectId: string = currentProjectId()): string {
  const id = projectId.trim()
  if (id && /^[A-Za-z0-9_-]{1,128}$/.test(id)) return `${MCP_BASE_URL}/${encodeURIComponent(id)}`
  return MCP_BASE_URL
}

const MCP_URL_KEY = 'sipan-effects:mcp-url'

export function getCustomMcpUrl(): string {
  try { return localStorage.getItem(MCP_URL_KEY) || '' } catch { return '' }
}

/** The link to hand to external AI agents (Claude/Cursor/etc.). */
export function getMcpLink(): string {
  // Per-project link: custom override wins, else the open project's own
  // MCP URL. The LAN server URL is shown separately when running.
  return getCustomMcpUrl().trim() || projectMcpUrl()
}

export function setCustomMcpUrl(url: string): void {
  try {
    if (url.trim()) localStorage.setItem(MCP_URL_KEY, url.trim())
    else localStorage.removeItem(MCP_URL_KEY)
  } catch { /* storage unavailable */ }
  mode = null
  activeRemote = null
}

/** On-device LAN server URL (Android plugin), e.g. http://192.168.1.5:8787/mcp */
let lanMcpUrl = ''
export function setLanMcpUrl(url: string): void {
  lanMcpUrl = url.trim()
  if (lanMcpUrl) { mode = null; activeRemote = null }
}
export function getLanMcpUrl(): string { return lanMcpUrl }

interface RemoteTarget { health: string; rpc: string }

function normalizeTarget(raw: string): RemoteTarget | null {
  const base = raw.trim().replace(/\/+$/, '')
  if (!base) return null
  try {
    const u = new URL(base)
    // Supabase Edge Function endpoint: the URL itself is the RPC endpoint
    // and answers GET health checks on the same URL.
    if (u.pathname.includes('/functions/v1/')) return { rpc: base, health: base }
    if (u.pathname.endsWith('/mcp')) return { rpc: base, health: `${u.origin}/health` }
    return { rpc: `${base}/mcp`, health: `${base}/health` }
  } catch { return null }
}

function candidates(): RemoteTarget[] {
  const list: RemoteTarget[] = []
  const custom = normalizeTarget(getCustomMcpUrl())
  if (custom) list.push(custom)
  const perProject = normalizeTarget(projectMcpUrl())
  if (perProject) list.push(perProject)
  const lan = normalizeTarget(lanMcpUrl)
  if (lan) list.push(lan)
  list.push({ health: '/api/health', rpc: '/api/mcp' })
  return list
}

let rpcId = 0
let mode: 'remote' | 'embedded' | null = null
let activeRemote: RemoteTarget | null = null
let activeProjectId: string | null = null

/** If the user switched projects, forget the old project's remote target
 * so the next probe goes to the new project's own MCP URL. */
function resetIfProjectChanged(): void {
  const id = currentProjectId()
  if (activeProjectId !== null && id !== activeProjectId) {
    mode = null
    activeRemote = null
  }
  activeProjectId = id
}

/** Current remote RPC endpoint when connected remotely (null = embedded). */
export function getRemoteEndpoint(): string | null {
  return mode === 'remote' ? activeRemote?.rpc ?? null : null
}

let embeddedSession: McpSession | null = null
let seededFor: string | null = null

const TIMEOUT_MS = 2500

async function fetchTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

function embedded(): McpSession {
  // Seed from the CURRENT studio project (never the Zagros demo on its own):
  // opening the MCP panel or pulling can then never replace the user's work
  // with the demo. Re-seed only when a different project is loaded.
  const current = useStudioStore.getState().project
  const cid = current && typeof current.id === 'string' ? current.id : null
  if (!embeddedSession || (cid !== null && seededFor !== cid)) {
    const initial = current ? { project: JSON.parse(JSON.stringify(current)) } : null
    embeddedSession = createSession(initial)
    seededFor = cid
  }
  mode = 'embedded'
  return embeddedSession
}

export async function mcpHealth(): Promise<McpHealth> {
  resetIfProjectChanged()
  for (const target of candidates()) {
    try {
      const r = await fetchTimeout(target.health, { headers: { Accept: 'application/json' } })
      if (!r.ok) continue
      const h = (await r.json()) as McpHealth
      if (!h || typeof h !== 'object' || (!h.server && !h.status)) continue
      mode = 'remote'
      activeRemote = target
      return { ...h, mode: 'remote', endpoint: target.rpc }
    } catch { /* try the next candidate */ }
  }
  const s = embedded()
  return {
    status: 'ok',
    server: 'sipan-effects-embedded',
    mode: 'embedded',
    revision: typeof s.project?.revision === 'number' ? s.project.revision : 0,
    project_name: typeof s.project?.name === 'string' ? s.project.name : '',
    tools: TOOLS.map((t) => t.name),
  }
}

async function rpc(method: string, params: Record<string, unknown> = {}): Promise<any> {
  const id = ++rpcId
  const url = activeRemote?.rpc ?? '/api/mcp'
  const r = await fetchTimeout(url, {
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
  if (mode === 'embedded') return
  try {
    await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'sipan-effects-studio', version: '2.0.0' },
    })
    mode = 'remote'
  } catch {
    embedded()
  }
}

export interface ToolResultData {
  [k: string]: unknown
}

export async function mcpCallTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResultData> {
  resetIfProjectChanged()
  if (mode === null) await mcpHealth().catch(() => undefined)
  if (mode === 'embedded') {
    return callTool(embedded(), name, args) as ToolResultData
  }
  try {
    const result = await rpc('tools/call', { name, arguments: args })
    const blocks: any[] = result?.content || []
    const textBlock = blocks.find((b) => b.type === 'text')
    if (result?.isError) throw new Error(textBlock?.text || 'MCP tool error')
    if (textBlock?.text) {
      try { return JSON.parse(textBlock.text) as ToolResultData } catch { return { text: textBlock.text } }
    }
    return { blocks }
  } catch {
    // Remote went away mid-session — fall back to the on-device engine so
    // the panel keeps working instead of dead-ending on network errors.
    return callTool(embedded(), name, args) as ToolResultData
  }
}
