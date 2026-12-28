/**
 * Supabase Realtime subscription to this project's row in
 * `sipan_mcp_state`. The sync engine subscribes per project id and is
 * woken the moment the server row changes (agent edits, other devices),
 * instead of waiting for the next poll. The 4s poll in sync.ts remains
 * as a backstop if the socket drops.
 */

import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './storage'

let client: SupabaseClient | null = null
let channel: RealtimeChannel | null = null
let currentId: string | null = null

function getClient(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      realtime: { params: { eventsPerSecond: 5 } },
    })
  }
  return client
}

/** Subscribe to row changes for one project (re-subscribes on switch). */
export function subscribeProjectRealtime(projectId: string, onChange: (projectId: string) => void): void {
  if (!projectId || projectId === currentId) return
  const c = getClient()
  if (channel) {
    void c.removeChannel(channel)
    channel = null
  }
  currentId = projectId
  channel = c
    .channel(`sipan-mcp-${projectId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'sipan_mcp_state', filter: `id=eq.${projectId}` },
      (payload: { new?: { id?: string }; old?: { id?: string } }) => {
        const id = payload?.new?.id ?? payload?.old?.id
        if (id === projectId) onChange(projectId)
      },
    )
    .subscribe()
}
