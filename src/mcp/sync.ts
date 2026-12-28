/**
 * Studio <-> MCP cloud sync engine.
 *
 * One reconcile loop keeps the open project and its own MCP row
 * (sipan_mcp_state/<projectId>) in sync:
 *  - every local edit debounces a PUSH (`import_project`) once clip
 *    uploads finish — clips carry durable Storage URLs, never blob:/data:
 *  - a poll pulls agent edits (`get_project`) only when the studio has no
 *    newer local edits (snapshot compare), so local work is never
 *    overwritten; on first sight after reopening, a remote-ahead
 *    revision pulls (AI worked while the app was closed).
 * Status lands in the store (`mcpSync`) for the panel to display.
 */

import { useStudioStore, type McpSyncInfo } from '../store/useStudioStore'
import { normalizeProject } from '../model/catalog'
import { getCustomMcpUrl, getRemoteEndpoint, mcpCallTool, mcpHealth } from './client'
import { uploadClipBlob } from './storage'

let started = false
let applyingRemote = false
let lastRevision: number | undefined
let syncedJson: string | null = null
let forceNext: 'push' | 'pull' | null = null
let debounceTimer: number | undefined
let chain: Promise<void> = Promise.resolve()

function uploadCounts(): { pendingUploads: number; failedUploads: number } {
  const vals = Object.values(useStudioStore.getState().clipUploads)
  return {
    pendingUploads: vals.filter((v) => v === 'uploading').length,
    failedUploads: vals.filter((v) => v === 'error').length,
  }
}

function patchSync(patch: Partial<McpSyncInfo>): void {
  useStudioStore.getState().setMcpSync({ ...uploadCounts(), ...patch })
}

interface Sanitized { project: Record<string, unknown>; json: string; localOnly: number }

/** Deep-copy the project for the server: local-only media (blob:/data:)
 * URLs are dropped (counted for the UI) so the server never stores dead
 * object URLs. */
function sanitizeProject(project: unknown): Sanitized {
  const copy = JSON.parse(JSON.stringify(project ?? {})) as { clips?: Array<Record<string, unknown>> }
  let localOnly = 0
  for (const c of copy.clips ?? []) {
    const u = c.sourceUrl
    if (typeof u === 'string' && (u.startsWith('blob:') || u.startsWith('data:'))) {
      delete c.sourceUrl
      localOnly++
    }
  }
  return { project: copy, json: JSON.stringify(copy), localOnly }
}

/** Upload legacy data:-URL clips (imported projects) so they become real
 * remote URLs before pushing. Blob clips without a remembered file can't
 * be recovered — they stay local-only (see sanitizeProject). */
async function ensureRemoteClips(): Promise<void> {
  const st = useStudioStore.getState()
  for (const c of [...st.project.clips]) {
    const u = c.sourceUrl
    if (typeof u !== 'string' || !u.startsWith('data:')) continue
    if (useStudioStore.getState().clipUploads[c.id]) continue
    try {
      const blob = await (await fetch(u)).blob()
      useStudioStore.getState().setClipUpload(c.id, 'uploading')
      const url = await uploadClipBlob(st.project.id, c.id, blob, c.name)
      useStudioStore.getState().setClipUpload(c.id, null)
      useStudioStore.getState().updateProject((p) => {
        const cc = p.clips.find((x) => x.id === c.id)
        if (cc) cc.sourceUrl = url
      })
    } catch {
      useStudioStore.getState().setClipUpload(c.id, 'error')
    }
  }
}

async function pushApply(sanitized: Sanitized): Promise<void> {
  patchSync({ state: 'syncing', message: undefined })
  const res = await mcpCallTool('import_project', { project: sanitized.project })
  if (!getRemoteEndpoint()) throw new Error('پەیوەندی بە سێرڤەری MCP پچڕا')
  lastRevision = typeof res.revision === 'number' ? res.revision : undefined
  syncedJson = sanitized.json
  patchSync({
    state: 'synced',
    lastSyncedAt: new Date().toLocaleTimeString('en-GB'),
    localOnlyClips: sanitized.localOnly,
    message: sanitized.localOnly > 0
      ? `${sanitized.localOnly} کلیپ تەنیا لە ئامێرەکەتدایە (فایلەکەی بارنەکراوە بۆ سێرڤەر)`
      : undefined,
  })
}

async function pullApply(rev: number | undefined): Promise<void> {
  patchSync({ state: 'syncing', message: undefined })
  const full = await mcpCallTool('get_project', {})
  const incoming = (full as { project?: { id?: string; revision?: number } }).project
  const cur = useStudioStore.getState().project
  if (!incoming || incoming.id !== cur.id) return
  applyingRemote = true
  try {
    useStudioStore.getState().loadProject(normalizeProject(incoming as never))
  } finally {
    applyingRemote = false
  }
  const after = useStudioStore.getState().project
  syncedJson = sanitizeProject(after).json
  lastRevision = typeof incoming.revision === 'number' ? incoming.revision : rev
  patchSync({
    state: 'synced',
    lastSyncedAt: new Date().toLocaleTimeString('en-GB'),
    message: 'گۆڕانکارییەکانی AI وەرگیرا',
  })
  useStudioStore.getState().notify('پڕۆژەکە لەلایەن AI agentـەوە گۆڕدرا')
}

async function runReconcile(): Promise<void> {
  const counts = uploadCounts()
  if (counts.pendingUploads > 0) {
    patchSync({ state: 'uploading', message: 'ڤیدیۆ بار دەکرێت بۆ سێرڤەر…' })
    return
  }

  let health: Awaited<ReturnType<typeof mcpHealth>>
  try {
    health = await mcpHealth()
  } catch {
    patchSync({ state: 'offline', message: 'سێرڤەری MCP نەدۆزرایەوە — ئینتەرنێتەکەت بپشکنە' })
    return
  }
  if (health.mode !== 'remote') {
    patchSync({ state: 'idle', message: 'بزوێنەری ناوخۆی — سێرڤەری Cloud بەردەست نییە' })
    return
  }

  try {
    const summary = await mcpCallTool('get_summary', {})
    const rev = typeof summary.revision === 'number' ? summary.revision : undefined

    await ensureRemoteClips()
    const cur = useStudioStore.getState().project
    const sanitized = sanitizeProject(cur)

    const force = forceNext
    forceNext = null
    if (force === 'pull') { await pullApply(rev); return }
    if (force === 'push') { await pushApply(sanitized); return }

    if (syncedJson === null) {
      // First sight (app reopened / project switched):
      //  equal revisions  -> in sync, take the baseline snapshot
      //  remote ahead     -> AI worked while away: pull
      //  remote behind    -> local is ahead (first push): push
      if (rev !== undefined && rev === (cur.revision ?? 0)) {
        syncedJson = sanitized.json
        lastRevision = rev
        patchSync({ state: 'synced', localOnlyClips: sanitized.localOnly })
      } else if (rev !== undefined && rev > (cur.revision ?? 0)) {
        await pullApply(rev)
      } else {
        await pushApply(sanitized)
      }
      return
    }

    const localChanged = sanitized.json !== syncedJson
    const remoteChanged = rev !== undefined && rev !== lastRevision
    if (localChanged) {
      // Local edits are the newest truth — push (never overwritten by poll).
      await pushApply(sanitized)
    } else if (remoteChanged) {
      await pullApply(rev)
    } else {
      patchSync({ state: 'synced', localOnlyClips: sanitized.localOnly })
    }
  } catch (e) {
    patchSync({
      state: 'error',
      message: `هەڵەی هاوکاتکردن: ${e instanceof Error ? e.message : String(e)}`,
    })
  }
}

function reconcile(): Promise<void> {
  chain = chain.then(runReconcile, runReconcile)
  return chain
}

function schedule(delayMs: number): void {
  window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => { void reconcile() }, delayMs)
}

/** Force a push/pull now (panel buttons). Resolves when done; status is
 * reflected in the store either way. */
export function syncNow(force?: 'push' | 'pull'): Promise<void> {
  if (force) forceNext = force
  return reconcile()
}

/** Start watching the store: debounce-push local edits, poll for agent
 * edits. Idempotent; call once from the app root. */
export function initSyncEngine(): void {
  if (started || typeof window === 'undefined') return
  started = true

  useStudioStore.subscribe((s, prev) => {
    const wasUploading = Object.values(prev.clipUploads).some((v) => v === 'uploading')
    const nowUploading = Object.values(s.clipUploads).some((v) => v === 'uploading')
    if (wasUploading && !nowUploading) schedule(400)
    if (s.project !== prev.project && !applyingRemote) schedule(1200)
  })

  window.setInterval(() => {
    if (useStudioStore.getState().liveSync) void reconcile()
  }, 4000)

  void reconcile()
}

/** Whether a custom (non-cloud) MCP URL is configured — used by callers
 * that want to distinguish cloud sync from LAN/local transports. */
export function hasCustomMcpUrl(): boolean {
  return getCustomMcpUrl().trim().length > 0
}
