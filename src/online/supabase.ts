import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://cbkddsztcivllpwzflkx.supabase.co'
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_vVtVNjubYllxuSnfyzcolA_qk034IwO'
export const FUNCTION_URL = import.meta.env.VITE_SUPABASE_FUNCTION_URL ||
  `${SUPABASE_URL}/functions/v1/validate-move`

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'newroz-chess-auth',
  },
  realtime: {
    params: { eventsPerSecond: 10 },
  },
})

let authPromise: Promise<string> | null = null

/** Anonymous sign-in when enabled; otherwise an instant auto-confirmed guest account. */
async function authenticate(): Promise<string> {
  const existing = await supabase.auth.getSession()
  if (existing.data.session?.access_token) return existing.data.session.access_token

  const anon = await supabase.auth.signInAnonymously()
  if (!anon.error && anon.data.session?.access_token) return anon.data.session.access_token

  // Fallback for projects where anonymous sign-ins are disabled:
  // mailer_autoconfirm creates a unique authenticated guest instantly.
  const key = 'newroz-chess-guest'
  let guest = localStorage.getItem(key)
  if (!guest) {
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    guest = JSON.stringify({ email: `guest-${id}@newroz.game`, password: `Nz!${id}Qa9` })
    localStorage.setItem(key, guest)
  }
  const { email, password } = JSON.parse(guest) as { email: string; password: string }
  const up = await supabase.auth.signUp({ email, password })
  if (!up.error && up.data.session?.access_token) return up.data.session.access_token
  const si = await supabase.auth.signInWithPassword({ email, password })
  if (!si.error && si.data.session?.access_token) return si.data.session.access_token
  throw new Error(up.error?.message || si.error?.message || 'auth_failed')
}

export function ensureAuth(): Promise<string> {
  if (!authPromise) {
    authPromise = authenticate().finally(() => { authPromise = null })
  }
  return authPromise
}

export interface EdgeResponse {
  ok?: boolean
  error?: string
  game?: Record<string, unknown>
  moves?: Array<Record<string, unknown>>
  side?: 'w' | 'b' | null
  san?: string
  fen?: string
  pgn?: string
  ply?: number
  gameOver?: boolean
  winner?: 'w' | 'b' | 'draw' | null
  reason?: string | null
}

export async function callEdge(action: string, payload: Record<string, unknown> = {}): Promise<EdgeResponse> {
  const token = await ensureAuth()
  const res = await fetch(FUNCTION_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action, ...payload }),
  })
  const data = (await res.json().catch(() => ({}))) as EdgeResponse
  if (!res.ok) throw new Error(data.error || `http_${res.status}`)
  return data
}
