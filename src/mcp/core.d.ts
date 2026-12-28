/** Type surface for the shared pure-JS MCP core (mcp-server/core.mjs). */
declare module '*/mcp-server/core.mjs' {
  export interface McpSession {
    project: { name?: string; revision?: number; [k: string]: unknown }
    snapshots: Record<string, unknown>
    past: unknown[]
    future: unknown[]
    onChange: ((s: unknown) => void) | null
    [k: string]: unknown
  }
  export function createSession(initial?: unknown, onChange?: ((s: unknown) => void) | null): McpSession
  export function callTool(session: McpSession, name: string, args?: Record<string, unknown>): Record<string, unknown>
  export const TOOLS: { name: string; description?: string }[]
}
