import { create } from 'zustand'
import type { Project } from '../types'
import type { DemoScene } from '../types'
import {
  activeClipAt, cloneProject, demoProject, makeClip, normalizeProject, projectDuration, waveformFor,
} from '../model/catalog'

export type PanelTab = 'media' | 'clip' | 'text' | 'filter' | 'fx' | 'adjust' | 'audio' | 'captions'

export interface SavedProjectEntry { id: string; name: string; savedAt: string; project: Project }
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
      if (!restored.clips.length && !restored.texts.length && !restored.captions.length) return demoProject()
      return restored
    }
  } catch { /* fall through to demo */ }
  return demoProject()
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

  updateProject: (mutator: (p: Project) => void, message?: string) => void
  /** Raw edit without a history entry — pair with beginTransaction/endTransaction for drags. */
  updateProjectRaw: (mutator: (p: Project) => void) => void
  beginTransaction: () => void
  endTransaction: () => void
  loadProject: (p: Project, message?: string) => void
  resetDemo: () => void
  newBlankProject: () => void
  undo: () => void
  redo: () => void
  selectClip: (id: string | null) => void
  selectText: (id: string | null) => void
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
  loadSavedProject: (id: string) => void
  deleteSavedProject: (id: string) => void
  notify: (msg: string) => void
  addMediaFiles: (files: FileList | File[]) => Promise<void>
  addDemoScene: (scene: DemoScene, nameKu?: string) => void
  requestExport: () => void
  setExportProgress: (progress: number | null) => void
}

export const useStudioStore = create<StudioState>((set, get) => {
  const commit = (next: Project, message?: string) => {
    const cur = get().project
    next.revision = (cur.revision || 0) + 1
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
      commit(next, message)
      const first = next.clips[0]
      set({
        time: 0, playing: false, rate: 1,
        selectedClipId: first?.id ?? null,
        selectedTextId: null, selectedCaptionId: null, selectedKeyframeId: null,
      })
    },

    resetDemo: () => get().loadProject(demoProject(), 'پڕۆژەی دیمۆی زاگرۆس بارکرا'),

    newBlankProject: () => {
      const blank: Project = {
        ...demoProject(),
        id: `project-${Date.now().toString(36)}`,
        name: 'پڕۆژەی نوێ',
        clips: [], texts: [], captions: [], markers: [],
        filterId: 'none', filterIntensity: 1,
        adjustments: { brightness: 1, contrast: 1, saturation: 1, hue: 0, grayscale: 0, sepia: 0, blur: 0 },
        effects: Object.fromEntries(Object.keys(demoProject().effects).map((k) => [k, { enabled: false, intensity: 0.5 }])),
        audio: { music: null, volume: 0.8, muted: false },
        captionStyle: 'pill',
        tracks: { video: true, texts: true, captions: true },
      }
      get().loadProject(blank, 'پڕۆژەی نوێ دروستکرا')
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
        id: `saved-${Date.now().toString(36)}`,
        name: (name || '').trim() || p.name,
        savedAt: new Date().toISOString(),
        project: cloneProject(p),
      }
      const list = [entry, ...get().savedProjects].slice(0, 24)
      storeSavedProjects(list)
      set({ savedProjects: list })
      get().notify(`پڕۆژەکە پاشەکەوتکرا وەک «${entry.name}»`)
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
    },

    addDemoScene: (scene, nameKu) => {
      const p = get().project
      const end = p.clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0)
      const clip = makeClip({
        name: nameKu || scene, kind: 'demo', scene, start: end, duration: 5,
        trimStart: 0, trimEnd: 5, transition: p.clips.length ? 'fade' : 'none',
        waveform: waveformFor(scene + end),
      })
      get().updateProject((draft) => { draft.clips.push(clip) }, `دیمۆی «${clip.name}» زیادکرا`)
      set({ selectedClipId: clip.id, panel: 'clip', playing: false })
    },

    requestExport: () => set((s) => ({ exportTrigger: s.exportTrigger + 1 })),
    setExportProgress: (exportProgress) => set({ exportProgress }),
  }
})

function clampDur(d: number) { return Math.min(600, Math.max(0.4, d || 5)) }

export const useActiveClip = () =>
  useStudioStore((s) => activeClipAt(s.project, s.time))
