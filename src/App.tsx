import { useEffect, useRef, useState } from 'react'
import { unlockAudio } from './audio/sound'
import { useEngine } from './hooks/useEngine'
import { t } from './i18n/sorani'
import { useOnline } from './online/useOnline'
import { Extras } from './ui/Extras'
import { Backdrop } from './ui/Backdrop'
import { Scene } from './scene/Scene'
import { useGameStore } from './store/useGameStore'
import { ControlDock } from './ui/ControlDock'
import { GameOverModal } from './ui/GameOverModal'
import { HistoryDrawer } from './ui/HistoryDrawer'
import { IconClose } from './ui/Icons'
import { OnlinePanel } from './ui/OnlinePanel'
import { PromotionPicker } from './ui/PromotionPicker'
import { SettingsModal } from './ui/SettingsModal'
import { HUD } from './ui/HUD'

export default function App() {
  useEngine()
  const onlineApi = useOnline()
  const setOnlineOpen = useGameStore((s) => s.setOnlineOpen)
  const cameraCue = useGameStore((s) => s.cameraCue)
  const dismissCameraCue = useGameStore((s) => s.dismissCameraCue)
  const initRoom = useRef(false)
  const [showHint, setShowHint] = useState(true)

  useEffect(() => {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setShowHint(false), 6500)
    return () => window.clearTimeout(timer)
  }, [])

  // Open a shared ?room=CODE link directly on the guest device.
  useEffect(() => {
    if (initRoom.current) return
    initRoom.current = true
    const code = new URLSearchParams(window.location.search).get('room')
    if (code && code.length >= 4) void onlineApi.joinRoom(code)
  }, [onlineApi.joinRoom])

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#120c12]" dir="rtl">
      <Scene />
      <Backdrop />
      <HUD />
      <Extras />

      {showHint && !cameraCue && (
        <div className="pointer-events-none absolute inset-x-0 top-[max(9.2rem,calc(env(safe-area-inset-top)+8.7rem))] z-10 flex justify-center px-6 text-center text-[11px] text-amber-100/45">
          {t.cameraHint}
        </div>
      )}

      {cameraCue && (
        <button
          onClick={dismissCameraCue}
          className="glass-soft absolute left-1/2 top-28 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-amber-200 active:scale-95"
        >
          <IconClose className="h-3.5 w-3.5" />
          {t.skipCinematic}
        </button>
      )}

      <ControlDock onOpenOnline={() => setOnlineOpen(true)} />
      <PromotionPicker />
      <SettingsModal />
      <HistoryDrawer />
      <OnlinePanel {...onlineApi} />
      <GameOverModal />
    </div>
  )
}
