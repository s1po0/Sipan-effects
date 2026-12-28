/**
 * Studio <-> MCP cloud sync engine (per-project).
 *
 * Truth model: the server row (sipan_mcp_state/<projectId>) is advanced
 * only by (a) agent tool calls and (b) studio pushes that carry the
 * `baseRevision` they were edited against. The server REJECTS a push
 * whose base is stale; the studio then reloads the remote project and
 * three-way merges it with local edits (see merge.ts) before pushing
 * again — agent edits are never silently overwritten.
 *
 * Triggers:
 *  - Realtime: postgres_changes on this project's row wakes reconcile
 *    immediately (agent edits apply live).
 *  - Poll (4s backstop when liveSync is on).
 *  - Store edits by the USER (debounced push). Loads from history/pull/
 *    realtime never push by themselves.
 *
 * A push happens only after a genuine local edit on the current project
 * (or an explicit panel push). Pulls apply only when the studio matches
 * the last synced snapshot — newer local edits are never overwritten;
 * conflicts resolve through the stale-push merge path instead.
 */

import { useStudioStore, type McpSyncInfo } from '../store/useStudioStore'
import { normalizeProject } from '../model/catalog'
import { getRemoteEndpoint, mcpCallTool, mcpHealth } from './client'
import { mergeProjects } from './merge'
import { subscribeProjectRealtime } from './realtime'
import { uploadClipBlob } from './storage'

// deno-lint-ignore no-explicit-any
type Any = any;

let started = false
let applyingRemote = false
let syncProjectId: string | null = null
let baseJson: string | null = null
let baseProject: Record<string, unknown> | null = null
let baseRevision: number | undefined
let userEdited = false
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

function setBaseline(sanitized: Sanitized, revision: number | undefined): void {
  baseJson = sanitized.json
  baseProject = sanitized.project
  baseRevision = revision
  userEdited = false
}

/** Upload legacy data:-URL clips (imported projects) so they become real
 * remote URLs before pushing. */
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

async function fetchRemoteProject(): Promise<Any> {
  const full = await mcpCallTool('get_project', {})
  return (full as { project?: Any }).project
}

async function pullApply(prefetched?: Any): Promise<void> {
  patchSync({ state: 'syncing', message: undefined })
  const incoming = prefetched ?? (await fetchRemoteProject())
  const cur = useStudioStore.getState().project
  if (!incoming || incoming.id !== cur.id) return
  applyingRemote = true
  try {
    useStudioStore.getState().loadProject(normalizeProject(incoming))
  } finally {
    applyingRemote = false
  }
  const after = sanitizeProject(useStudioStore.getState().project)
  setBaseline(after, typeof incoming.revision === 'number' ? incoming.revision : undefined)
  patchSync({
    state: 'synced',
    lastSyncedAt: new Date().toLocaleTimeString('en-GB'),
    localOnlyClips: after.localOnly,
    message: 'گۆڕانکارییەکانی AI وەرگیرا',
  })
  useStudioStore.getState().notify('پڕۆژەکە لەلایەن AI agentـەوە گۆڕدرا')
}

async function doPush(sanitized: Sanitized): Promise<void> {
  patchSync({ state: 'syncing', message: undefined })
  let res: Record<string, unknown>
  try {
    res = await mcpCallTool('import_project', {
      project: sanitized.project,
      baseRevision,
    })
  } catch (e) {
    if (e instanceof Error && e.message.includes('STALE_BASE_REVISION')) {
      await mergeThenPush(sanitized)
      return
    }
    throw e
  }
  if (!getRemoteEndpoint()) throw new Error('پەیوەندی بە سێرڤەری MCP پچڕا')
  setBaseline(sanitized, typeof res.revision === 'number' ? res.revision : baseRevision)
  patchSync({
    state: 'synced',
    lastSyncedAt: new Date().toLocaleTimeString('en-GB'),
    localOnlyClips: sanitized.localOnly,
    message: sanitized.localOnly > 0
      ? `${sanitized.localOnly} کلیپ تەنیا لە ئامێرەکەتدایە (فایلەکەی بارنەکراوە بۆ سێرڤەر)`
      : undefined,
  })
}

/** Server moved ahead of our base: reload remote, three-way merge with
 * local edits, then push the merged project on top of the new base. */
async function mergeThenPush(localSanitized: Sanitized): Promise<void> {
  patchSync({ state: 'syncing', message: 'هاوکاتکردن لەگەڵ گۆڕانکارییەکانی AI…' })
  const remote = await fetchRemoteProject()
  const cur = useStudioStore.getState().project
  if (!remote || remote.id !== cur.id) throw new Error('پڕۆژەی سێرڤەر ناتوانرێت بخوێندرێتەوە')
  const remoteSan = sanitizeProject(remote)
  const merged = mergeProjects(baseProject ?? {}, remote, localSanitized.project)
  applyingRemote = true
  try {
    useStudioStore.getState().loadProject(normalizeProject(merged as never))
  } finally {
    applyingRemote = false
  }
  // Baseline becomes the remote revision we merged onto; the merged
  // result is then pushed against that base.
  setBaseline(remoteSan, typeof remote.revision === 'number' ? remote.revision : undefined)
  await doPush(sanitizeProject(useStudioStore.getState().project))
  patchSync({ message: 'گۆڕانکارییەکانی AI لەگەڵ دەستکارییەکەت تێکەڵکران ✓' })
}

/** Push entry point: verify our base still matches the server first. */
async function pushWithBaseCheck(sanitized: Sanitized, knownRev?: number): Promise<void> {
  let serverRev = knownRev
  if (serverRev === undefined) {
    const summary = await mcpCallTool('get_summary', {})
    serverRev = typeof summary.revision === 'number' ? summary.revision : undefined
  }
  if (baseRevision !== undefined && serverRev !== undefined && serverRev !== baseRevision) {
    await mergeThenPush(sanitized)
    return
  }
  if (serverRev !== undefined) baseRevision = serverRev
  await doPush(sanitized)
}

async function runReconcile(): Promise<void> {
  if (uploadCounts().pendingUploads > 0) {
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
    let cur = useStudioStore.getState().project
    if (cur.id !== syncProjectId) resetForProject(cur.id)

    await ensureRemoteClips()
    cur = useStudioStore.getState().project
    if (cur.id !== syncProjectId) resetForProject(cur.id)

    const summary = await mcpCallTool('get_summary', {})
    const rev = typeof summary.revision === 'number' ? summary.revision : undefined
    const sanitized = sanitizeProject(cur)

    const force = forceNext
    forceNext = null
    if (force === 'pull') { await pullApply(); return }
    if (force === 'push') { await pushWithBaseCheck(sanitized, rev); return }

    if (baseJson === null) {
      // First sight for this project (opened / switched / app reopened).
      if (userEdited) {
        await pushWithBaseCheck(sanitized, rev)
        return
      }
      const remote = await fetchRemoteProject()
      if (!remote || remote.id !== cur.id) {
        baseRevision = rev
        patchSync({ state: 'idle', message: 'چاوەڕێی دەستکاریت یان «بۆ MCP بنێرە»' })
        return
      }
      const remoteSan = sanitizeProject(remote)
      const remoteRev = typeof remote.revision === 'number' ? remote.revision : rev
      if (remoteSan.json === sanitized.json) {
        setBaseline(sanitized, remoteRev)
        patchSync({ state: 'synced', localOnlyClips: sanitized.localOnly })
      } else if (remoteRev !== undefined && remoteRev >= (cur.revision ?? 0)) {
        await pullApply(remote)
      } else {
        // Local copy is ahead (e.g. never pushed) but untouched this
        // session: remember the server revision, push only on edit.
        baseRevision = remoteRev
        patchSync({ state: 'idle', message: 'چاوەڕێی دەستکاریت یان «بۆ MCP بنێرە»' })
      }
      return
    }

    const localChanged = sanitized.json !== baseJson
    if (localChanged) {
      await pushWithBaseCheck(sanitized, rev)
    } else if (rev !== undefined && rev !== baseRevision) {
      await pullApply()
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

function resetForProject(projectId: string): void {
  syncProjectId = projectId
  baseJson = null
  baseProject = null
  baseRevision = undefined
  userEdited = false
  forceNext = null
  if (/^[A-Za-z0-9_-]{1,128}$/.test(projectId)) {
    subscribeProjectRealtime(projectId, (pid) => {
      if (pid === syncProjectId) schedule(250)
    })
  }
}

/** Force a push/pull now (panel buttons). */
export function syncNow(force?: 'push' | 'pull'): Promise<void> {
  if (force) forceNext = force
  return reconcile()
}

/** Start watching the store + Realtime. Idempotent; call once at app root. */
export function initSyncEngine(): void {
  if (started || typeof window === 'undefined') return
  started = true

  const initial = useStudioStore.getState().project
  if (initial?.id) resetForProject(initial.id)

  useStudioStore.subscribe((s, prev) => {
    const pid = s.project?.id
    if (pid && pid !== syncProjectId) {
      // Switching/opening a project never pushes by itself — reconcile
      // only pulls (or baselines) until the user actually edits.
      resetForProject(pid)
      schedule(50)
      return
    }
    const wasUploading = Object.values(prev.clipUploads).some((v) => v === 'uploading')
    const nowUploading = Object.values(s.clipUploads).some((v) => v === 'uploading')
    if (wasUploading && !nowUploading) schedule(400)
    if (s.project !== prev.project && !applyingRemote) {
      userEdited = true
      schedule(1200)
    }
  })

  window.setInterval(() => {
    if (useStudioStore.getState().liveSync) void reconcile()
  }, 4000)

  // Returning to the app after closing/backgrounding it syncs right away
  // instead of waiting for the next poll. Meanwhile the cloud copy keeps
  // being edited by agents; on return the first-sight check pulls those
  // changes in automatically (or merges if the user edited meanwhile).
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule(100)
  })
  window.addEventListener('focus', () => schedule(100))

  void reconcile()
}
