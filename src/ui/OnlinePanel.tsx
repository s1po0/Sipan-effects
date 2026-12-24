import { useState } from 'react'
import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import { IconClose, IconCopy, IconFlame, IconGlobe } from './Icons'

export function OnlinePanel({
  createRoom,
  joinRoom,
  resign,
  leaveRoom,
}: {
  createRoom: () => Promise<unknown>
  joinRoom: (code: string) => Promise<unknown>
  resign: () => Promise<void>
  leaveRoom: () => void
}) {
  const open = useGameStore((s) => s.onlineOpen)
  const setOpen = useGameStore((s) => s.setOnlineOpen)
  const room = useGameStore((s) => s.online)
  const busy = useGameStore((s) => s.onlineBusy)
  const error = useGameStore((s) => s.onlineError)
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)

  if (!open) return null

  const copy = async (kind: 'code' | 'link') => {
    if (!room) return
    const text = kind === 'code' ? room.code : `${window.location.origin}${window.location.pathname}?room=${room.code}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(kind)
      window.setTimeout(() => setCopied(null), 1800)
    } catch { /* clipboard unavailable */ }
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="glass max-h-[86vh] w-full max-w-sm overflow-y-auto rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <IconGlobe className="h-5 w-5 text-amber-300" />
            <h2 className="gold-text text-lg font-extrabold">{t.onlinePanel}</h2>
          </div>
          <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-amber-100/60 active:scale-90">
            <IconClose />
          </button>
        </div>

        {room ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-amber-400/30 bg-black/30 p-4 text-center">
              <div className="text-[11px] text-amber-100/60">{t.roomCode}</div>
              <div className="mt-1 font-mono text-3xl font-extrabold tracking-[0.25em] text-amber-200" dir="ltr">
                {room.code}
              </div>
              <div className="mt-2 text-xs text-amber-100/70">
                {room.mySide === 'w' ? t.youWhite : t.youBlack}
              </div>
              {room.status === 'waiting' && (
                <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-amber-300">
                  <IconFlame className="h-4 w-4 animate-pulse" />
                  {t.waiting}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button onClick={() => copy('code')} className="btn-gold flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold active:scale-95">
                <IconCopy className="h-4 w-4" />
                {copied === 'code' ? t.copied : t.copyCode}
              </button>
              <button onClick={() => copy('link')} className="glass-soft flex-1 rounded-xl py-2.5 text-xs font-bold text-amber-100/85 active:scale-95">
                {copied === 'link' ? t.linkCopied : t.shareLink}
              </button>
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={resign} className="btn-ember flex-1 rounded-xl py-2.5 text-xs font-bold active:scale-95">
                {t.resign}
              </button>
              <button onClick={() => { leaveRoom(); setOpen(false) }} className="glass-soft flex-1 rounded-xl py-2.5 text-xs font-bold text-amber-100/70 active:scale-95">
                ترککردنی ژوور
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <button
              disabled={busy}
              onClick={() => void createRoom()}
              className="btn-gold w-full rounded-2xl py-3 text-sm font-extrabold shadow-glow transition active:scale-95 disabled:opacity-50"
            >
              {busy ? t.connecting : t.createRoom}
            </button>

            <div className="flex items-center gap-2 text-[10px] text-amber-100/40">
              <div className="h-px flex-1 bg-amber-200/15" />
              <span>یان</span>
              <div className="h-px flex-1 bg-amber-200/15" />
            </div>

            <div className="flex gap-2">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={t.enterCode}
                maxLength={8}
                dir="ltr"
                className="glass-soft min-w-0 flex-1 rounded-xl px-3 py-2.5 text-center font-mono text-sm font-bold tracking-widest text-amber-100 outline-none placeholder:font-sans placeholder:tracking-normal placeholder:text-amber-100/35 focus:ring-1 focus:ring-amber-400/60"
              />
              <button
                disabled={busy || code.trim().length < 4}
                onClick={() => void joinRoom(code)}
                className="btn-gold rounded-xl px-4 text-xs font-bold disabled:opacity-40 active:scale-95"
              >
                {t.joinRoom}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-center text-[11px] text-red-200">
            {error === 'realtime' ? t.reconnecting : `${t.onlineError}: ${error}`}
          </div>
        )}
      </div>
    </div>
  )
}
