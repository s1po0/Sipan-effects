import { create } from 'zustand'
import { forgetPendingFile, getPendingFile, rememberPendingFile, uploadClipBlob } from '../mcp/storage'
import type { Project } from '../types'
import {
  activeClipAt, blankProject, cloneProject, makeClip, normalizeProject, projectDuration, waveformFor,
} from '../model/catalog'

export type PanelTab = 'media' | 'clip' | 'text' | 'chars' | 'filter' | 'fx' | 'adjust' | 'audio' | 'captions'

export interface SavedProjectEntry { id: string; name: string; savedAt: string; project: Project }

export type ClipUploadState = 'uploading' | 'error'

/** Cloud sync status shown in the MCP panel (driven by src/mcp/sync.ts). */
export interface McpSyncInfo {
  state: 'idle' | 'syncing' | 'uploading' | 'synced' | 'error' | 'offline'
  message?: string
  lastSyncedAt?: string
  pendingUploads: number
  failedUploads: number
  localOnlyClips: number
}
export interface ExportSettings { resolution: '720p' | '1080p' | 'source'; burnTexts: boolean; burnCaptions: boolean }

const STORAGE_KEY = 'sipan-effects-project-v2'
const PROJECTS_KEY = 'sipan-effects-projects-v2'
let toastTimer: number | undefined
let transactionActive = false

function loadSavedProjects(): SavedProjectEntry[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw)
    return Array.isArray(arr) ? arr.filter((x) => x && x.project) : []
  } catch { return [] }
}

function storeSavedProjects(list: SavedProjectEntry[]) {
  try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(list)) } catch { /* full/blocked */ }
}

/** Best-effort decode of a media file's audio into ~56 waveform peaks. */
async function computeWaveform(file: File): Promise<number[] | undefined> {
  if (!file.type.startsWith('video/') || file.size > 120_000_000) return undefined
  try {
    const buf = await file.arrayBuffer()
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return undefined
    const ctx = new Ctx()
    const audio = await ctx.decodeAudioData(buf)
    void ctx.close().catch(() => undefined)
    const data = audio.getChannelData(0)
    const buckets = 56
    const per = Math.max(1, Math.floor(data.length / buckets))
    const peaks: number[] = []
    let max = 0
    for (let i = 0; i < buckets; i++) {
      let peak = 0
      for (let j = i * per; j < Math.min(data.length, (i + 1) * per); j += 97) {
        const v = Math.abs(data[j])
        if (v > peak) peak = v
      }
      peaks.push(peak)
      if (peak > max) max = peak
    }
    if (!max) return waveformFor(file.name, buckets)
    return peaks.map((v) => Math.min(1, Math.max(0.06, v / max)))
  } catch { return undefined }
}

function persist(p: Project) {
  try {
    const copy = cloneProject(p)
    // Blob URLs die with the page session — uploaded clips come back as
    // named placeholders after a reload (the user re-imports the file).
    copy.clips = copy.clips.map((c) => (c.sourceUrl?.startsWith('blob:') ? { ...c, sourceUrl: undefined } : c))
    localStorage.setItem(STORAGE_KEY, JSON.stringify(copy))
  } catch { /* quota / private mode — editing still works in-memory */ }
}

function initialProject(): Project {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const restored = normalizeProject(JSON.parse(raw))
      // A fully empty saved project (e.g. every clip deleted while testing)
      // would strand the user on a blank studio — fall back to the demo.
      if (!restored.clips.length && !restored.texts.length && !restored.captions.length && !(restored.characters?.length)) return blankProject()
      return restored
    }
  } catch { /* fall through to demo */ }
  return blankProject()
}

function probeDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5)
    v.onerror = () => resolve(5)
    setTimeout(() => resolve(5), 4000)
    v.src = url
  })
}

interface StudioState {
  project: Project
  past: Project[]
  future: Project[]
  selectedClipId: string | null
  selectedTextId: string | null
  selectedCharacterId: string | null
  selectedCaptionId: string | null
  selectedKeyframeId: string | null
  time: number
  playing: boolean
  loop: boolean
  /** Shuttle rate from J/K/L keys: -2..2 (0 = paused while 'playing'). */
  rate: number
  snapEnabled: boolean
  zoomPps: number
  panel: PanelTab
  /** Mobile bottom-sheet visibility (ignored on desktop). */
  sheetOpen: boolean
  mcpOpen: boolean
  projectsOpen: boolean
  shortcutsOpen: boolean
  exportOpen: boolean
  exportSettings: ExportSettings
  savedProjects: SavedProjectEntry[]
  toast: string | null
  exportTrigger: number
  exportProgress: number | null
  savedAt: string
  mcpSync: McpSyncInfo
  clipUploads: Record<string, ClipUploadState>
  liveSync: boolean

  updateProject: (mutator: (p: Project) => void, message?: string) => void
  /** Raw edit without a history entry — pair with beginTransaction/endTransaction for drags. */
  updateProjectRaw: (mutator: (p: Project) => void) => void
  beginTransaction: () => void
  endTransaction: () => void
  loadProject: (p: Project, message?: string) => void
  newBlankProject: () => void
  undo: () => void
  redo: () => void
  selectClip: (id: string | null) => void
  selectText: (id: string | null) => void
  selectCharacter: (id: string | null) => void
  selectCaption: (id: string | null) => void
  selectKeyframe: (id: string | null) => void
  setPanel: (panel: PanelTab) => void
  setSheetOpen: (open: boolean) => void
  setTime: (t: number) => void
  setPlaying: (playing: boolean) => void
  setLoop: (loop: boolean) => void
  setRate: (rate: number) => void
  setSnapEnabled: (enabled: boolean) => void
  setZoomPps: (pps: number) => void
  setMcpOpen: (open: boolean) => void
  setProjectsOpen: (open: boolean) => void
  setShortcutsOpen: (open: boolean) => void
  setExportOpen: (open: boolean) => void
  setExportSettings: (patch: Partial<ExportSettings>) => void
  saveProjectSnapshot: (name?: string) => void
  /** Silent upsert of the open project into the saved list (history) — used when leaving a project so it is kept, never deleted or duplicated. */
  saveCurrentToHistory: () => void
  loadSavedProject: (id: string) => void
  deleteSavedProject: (id: string) => void
  notify: (msg: string) => void
  addMediaFiles: (files: FileList | File[]) => Promise<void>
  requestExport: () => void
  setExportProgress: (progress: number | null) => void
  setMcpSync: (patch: Partial<McpSyncInfo>) => void
  setLiveSync: (on: boolean) => void
  setClipUpload: (clipId: string, state: ClipUploadState | null) => void
  retryClipUploads: () => Promise<void>
}

export const useStudioStore = create<StudioState>((set, get) => {
  const commit = (next: Project, message?: string, keepRevision = false) => {
    const cur = get().project
    // Loads (pull/history) preserve the incoming revision so studio and
    // server revision counters stay comparable for sync base checks.
    if (!keepRevision) next.revision = (cur.revision || 0) + 1
    next.updatedAt = new Date().toISOString()
    persist(next)
    set({
      project: next,
      past: [...get().past.slice(-49), cloneProject(cur)],
      future: [],
      savedAt: next.updatedAt,
      ...(message ? { toast: message } : {}),
    })
    if (message) get().notify(message)
  }

  return {
    project: initialProject(),
    past: [],
    future: [],
    selectedClipId: null,
    selectedTextId: null,
    selectedCharacterId: null,
    selectedCaptionId: null,
    selectedKeyframeId: null,
    time: 0,
    playing: false,
    loop: false,
    rate: 1,
    snapEnabled: true,
    zoomPps: 34,
    panel: 'media',
    sheetOpen: false,
    mcpOpen: false,
    projectsOpen: false,
    shortcutsOpen: false,
    exportOpen: false,
    exportSettings: { resolution: '720p', burnTexts: true, burnCaptions: true },
    savedProjects: loadSavedProjects(),
    toast: null,
    exportTrigger: 0,
    exportProgress: null,
    savedAt: '',
    mcpSync: { state: 'idle', pendingUploads: 0, failedUploads: 0, localOnlyClips: 0 },
    clipUploads: {},
    liveSync: true,

    updateProject: (mutator, message) => {
      const draft = cloneProject(get().project)
      mutator(draft)
      commit(draft, message)
    },

    updateProjectRaw: (mutator) => {
      const draft = cloneProject(get().project)
      mutator(draft)
      draft.revision = (get().project.revision || 0) + 1
      draft.updatedAt = new Date().toISOString()
      persist(draft)
      set({ project: draft, savedAt: draft.updatedAt })
    },

    beginTransaction: () => {
      if (transactionActive) return
      transactionActive = true
      set((s) => ({ past: [...s.past.slice(-49), cloneProject(s.project)], future: [] }))
    },

    endTransaction: () => { transactionActive = false },

    loadProject: (raw, message) => {
      const next = normalizeProject(raw)
      commit(next, message, true)
      const first = next.clips[0]
      set({
        time: 0, playing: false, rate: 1,
        selectedClipId: first?.id ?? null,
        selectedTextId: null, selectedCaptionId: null, selectedKeyframeId: null, selectedCharacterId: null,
      })
    },

    newBlankProject: () => {
      get().loadProject(blankProject(), 'پڕۆژەی نوێ دروستکرا')
    },

    undo: () => {
      const { past, project, future } = get()
      if (!past.length) return
      const prev = past[past.length - 1]
      persist(prev)
      set({
        project: prev,
        past: past.slice(0, -1),
        future: [cloneProject(project), ...future].slice(0, 50),
        savedAt: prev.updatedAt,
        time: Math.min(get().time, projectDuration(prev)),
      })
    },

    redo: () => {
      const { future, project, past } = get()
      if (!future.length) return
      const next = future[0]
      persist(next)
      set({
        project: next,
        future: future.slice(1),
        past: [...past.slice(-49), cloneProject(project)],
        savedAt: next.updatedAt,
        time: Math.min(get().time, projectDuration(next)),
      })
    },

    selectClip: (id) => set({ selectedClipId: id, panel: 'clip', selectedKeyframeId: null }),
    selectText: (id) => set({ selectedTextId: id, panel: 'text' }),
    selectCharacter: (id) => set({ selectedCharacterId: id, ...(id ? { panel: 'chars' as PanelTab } : {}) }),
    selectCaption: (id) => set({ selectedCaptionId: id, panel: 'captions' }),
    selectKeyframe: (id) => set({ selectedKeyframeId: id }),
    setPanel: (panel) => set({ panel }),
    setSheetOpen: (sheetOpen) => set({ sheetOpen }),
    setTime: (t) => set({ time: Math.max(0, Math.min(t, projectDuration(get().project))) }),
    setPlaying: (playing) => set({ playing }),
    setLoop: (loop) => set({ loop }),
    setRate: (rate) => set({ rate }),
    setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
    setZoomPps: (zoomPps) => set({ zoomPps: Math.min(120, Math.max(8, zoomPps)) }),
    setMcpOpen: (mcpOpen) => set({ mcpOpen }),
    setProjectsOpen: (projectsOpen) => set({ projectsOpen }),
    setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
    setExportOpen: (exportOpen) => set({ exportOpen }),
    setExportSettings: (patch) => set((s) => ({ exportSettings: { ...s.exportSettings, ...patch } })),

    saveProjectSnapshot: (name) => {
      const p = get().project
      const entry: SavedProjectEntry = {
        id: `saved-${p.id}`,
        name: (name || '').trim() || p.name,
        savedAt: new Date().toISOString(),
        project: cloneProject(p),
      }
      // Upsert by project id: re-saving updates the same history entry.
      const rest = get().savedProjects.filter((x) => x.project?.id !== p.id)
      const list = [entry, ...rest].slice(0, 24)
      storeSavedProjects(list)
      set({ savedProjects: list })
      get().notify(`پڕۆژەکە پاشەکەوتکرا وەک «${entry.name}»`)
    },

    saveCurrentToHistory: () => {
      const p = get().project
      if (!p?.id) return
      const entry: SavedProjectEntry = {
        id: `saved-${p.id}`,
        name: p.name,
        savedAt: new Date().toISOString(),
        project: cloneProject(p),
      }
      const rest = get().savedProjects.filter((x) => x.project?.id !== p.id)
      const list = [entry, ...rest].slice(0, 24)
      storeSavedProjects(list)
      set({ savedProjects: list })
    },

    setMcpSync: (patch) => set((s) => ({ mcpSync: { ...s.mcpSync, ...patch } })),

    setLiveSync: (on) => set({ liveSync: on }),

    setClipUpload: (clipId, state) =>
      set((s) => {
        const next = { ...s.clipUploads }
        if (state) next[clipId] = state
        else delete next[clipId]
        return { clipUploads: next }
      }),

    retryClipUploads: async () => {
      const st = get()
      const failed = Object.keys(st.clipUploads).filter((id) => st.clipUploads[id] === 'error')
      for (const clipId of failed) {
        const pending = getPendingFile(clipId)
        if (!pending) continue
        await bindClipUpload(clipId, pending.blob, pending.projectId, pending.name)
      }
    },

    loadSavedProject: (id) => {
      const entry = get().savedProjects.find((x) => x.id === id)
      if (!entry) return
      get().setProjectsOpen(false)
      get().loadProject(cloneProject(entry.project), `پڕۆژەی «${entry.name}» بارکرا`)
    },

    deleteSavedProject: (id) => {
      const list = get().savedProjects.filter((x) => x.id !== id)
      storeSavedProjects(list)
      set({ savedProjects: list })
      get().notify('پاشەکەوتەکە سڕایەوە')
    },

    notify: (msg) => {
      set({ toast: msg })
      window.clearTimeout(toastTimer)
      toastTimer = window.setTimeout(() => set({ toast: null }), 3600)
    },

    addMediaFiles: async (files) => {
      const list = Array.from(files)
      const media = list.filter((f) => f.type.startsWith('video/') || f.type.startsWith('image/'))
      if (!media.length) {
        get().notify('تەنها فایلی ڤیدیۆ یان وێنە پشتیوانی دەکرێت')
        return
      }
      const added: ReturnType<typeof makeClip>[] = []
      let cursor = projectDuration(get().project) - 0.001
      // Append after the last clip end (not after trailing text/caption ends).
      const p0 = get().project
      cursor = p0.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
      for (const file of media) {
        const url = URL.createObjectURL(file)
        const isVideo = file.type.startsWith('video/')
        const [dur, wave] = isVideo
          ? await Promise.all([probeDuration(url), computeWaveform(file)])
          : [4, undefined]
        const clip = makeClip({
          name: file.name.replace(/\.[^.]+$/, ''),
          kind: isVideo ? 'video' : 'image',
          sourceUrl: url,
          start: cursor,
          duration: clampDur(dur),
          trimStart: 0,
          trimEnd: clampDur(dur),
          transition: added.length ? 'fade' : 'none',
          waveform: wave || waveformFor(file.name),
        })
        added.push(clip)
        cursor += clip.duration
      }
      get().updateProject((p) => { p.clips.push(...added) }, `${added.length} کلێپ زیادکرا`)
      set({ selectedClipId: added[0]?.id ?? null, panel: 'clip' })
      // Upload each file to Supabase Storage and bind its public URL so the
      // clip also lives on the MCP server (blob: URLs never leave the tab
      // and would be useless to the AI / after a reload).
      const projectId = get().project.id
      added.forEach((clip, i) => {
        const file = media[i]
        if (!file) return
        rememberPendingFile(clip.id, projectId, file, file.name)
        void bindClipUpload(clip.id, file, projectId, file.name)
      })
    },

    requestExport: () => set((s) => ({ exportTrigger: s.exportTrigger + 1 })),
    setExportProgress: (exportProgress) => set({ exportProgress }),
  }
})

function clampDur(d: number) { return Math.min(600, Math.max(0.4, d || 5)) }

/** Upload one clip's media and replace its local blob: URL with the durable
 * Storage URL. Keeps the pending file for retry on failure. */
async function bindClipUpload(clipId: string, blob: Blob, projectId: string, name = ''): Promise<boolean> {
  useStudioStore.getState().setClipUpload(clipId, 'uploading')
  try {
    const url = await uploadClipBlob(projectId, clipId, blob, name)
    forgetPendingFile(clipId)
    useStudioStore.getState().setClipUpload(clipId, null)
    const cur = useStudioStore.getState()
    if (cur.project.id === projectId) {
      cur.updateProject((p) => {
        const c = p.clips.find((x) => x.id === clipId)
        if (c) {
          const old = c.sourceUrl
          c.sourceUrl = url
          if (old && old.startsWith('blob:')) {
            try { URL.revokeObjectURL(old) } catch { /* old blob URL may be gone */ }
          }
        }
      })
    }
    return true
  } catch {
    useStudioStore.getState().setClipUpload(clipId, 'error')
    useStudioStore.getState().notify('بارکردنی ڤیدیۆ بۆ سێرڤەر سەرکەوتوو نەبوو — کلیپەکە هێشتا تەنیا لە ئامێرەکەتدایە، لە پانێلی MCP هەوڵی دووبارە بدە')
    return false
  }
}

export const useActiveClip = () =>
  useStudioStore((s) => activeClipAt(s.project, s.time))
