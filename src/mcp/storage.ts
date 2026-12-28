/**
 * Clip media storage (Supabase Storage, bucket `clips`).
 *
 * Videos/images added in the studio are uploaded here so the clip's
 * `sourceUrl` is a durable public HTTPS URL — never a `blob:` object URL
 * (those only exist in the tab that created them and are useless to the
 * MCP server / AI agents). The same URL is what the stage plays, so
 * playback works identically local and remote after the upload binds.
 */

export const SUPABASE_URL = 'https://cbkddsztcivllpwzflkx.supabase.co'
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNia2Rkc3p0Y2l2bGxwd3pmbGt4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5OTAxMDIsImV4cCI6MjA5OTU2NjEwMn0.vZV8dczIPBS0DQwR7qH5lC5sd64YJNIb9IQaVnDxmkM'
export const CLIPS_BUCKET = 'clips'

function storagePath(projectId: string, clipId: string, filenameOrType: string): string {
  let ext = ''
  const dot = filenameOrType.lastIndexOf('.')
  if (dot >= 0 && dot < filenameOrType.length - 1) ext = filenameOrType.slice(dot + 1)
  ext = ext.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)
  if (!ext) ext = filenameOrType.includes('video') ? 'mp4' : 'jpg'
  const clean = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '') || 'x'
  return `${clean(projectId)}/${clean(clipId)}.${ext}`
}

export function publicClipUrl(path: string): string {
  return `${SUPABASE_URL}/storage/v1/object/public/${CLIPS_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`
}

/** Upload one media blob for a clip; resolves with its public URL. */
export async function uploadClipBlob(
  projectId: string,
  clipId: string,
  blob: Blob,
  filename = '',
): Promise<string> {
  const path = storagePath(projectId, clipId, filename || blob.type || '')
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${CLIPS_BUCKET}/${path}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': blob.type || 'application/octet-stream',
      'x-upsert': 'true',
    },
    body: blob,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Storage upload failed (${res.status}) ${detail.slice(0, 120)}`.trim())
  }
  return publicClipUrl(path)
}

/** True when a clip URL is a durable remote URL (not blob:/data:). */
export function isRemoteClipUrl(url: string | undefined): boolean {
  return !!url && /^https?:\/\//i.test(url)
}

// Files held in memory so a failed upload can be retried in this session.
const pendingFiles = new Map<string, { blob: Blob; projectId: string; name: string }>()

export function rememberPendingFile(clipId: string, projectId: string, blob: Blob, name = ''): void {
  pendingFiles.set(clipId, { blob, projectId, name })
}

export function forgetPendingFile(clipId: string): void {
  pendingFiles.delete(clipId)
}

export function getPendingFile(clipId: string): { blob: Blob; projectId: string; name: string } | undefined {
  return pendingFiles.get(clipId)
}
