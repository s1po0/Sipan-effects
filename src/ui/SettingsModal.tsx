import { t } from '../i18n/sorani'
import { useGameStore } from '../store/useGameStore'
import { IconClose } from './Icons'

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: () => void; hint?: string }) {
  return (
    <button
      onClick={onChange}
      className="flex w-full items-center justify-between gap-3 rounded-xl bg-black/25 px-3.5 py-3 text-right transition active:scale-[0.99]"
    >
      <div>
        <div className="text-sm font-bold text-amber-50">{label}</div>
        {hint && <div className="text-[10px] text-amber-100/50">{hint}</div>}
      </div>
      <div className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-amber-500/80' : 'bg-stone-700'}`}>
        <div className={`absolute top-0.5 h-5 w-5 rounded-full bg-amber-50 shadow transition-all ${checked ? 'left-0.5' : 'left-[22px]'}`} />
      </div>
    </button>
  )
}

export function SettingsModal() {
  const open = useGameStore((s) => s.settingsOpen)
  const setOpen = useGameStore((s) => s.setSettingsOpen)
  const skyEnabled = useGameStore((s) => s.skyEnabled)
  const soundEnabled = useGameStore((s) => s.soundEnabled)
  const lowQuality = useGameStore((s) => s.lowQuality)
  const flipped = useGameStore((s) => s.flipped)
  const hasSavedGame = useGameStore((s) => s.hasSavedGame)
  const toggleSky = useGameStore((s) => s.toggleSky)
  const toggleSound = useGameStore((s) => s.toggleSound)
  const toggleLowQuality = useGameStore((s) => s.toggleLowQuality)
  const toggleFlip = useGameStore((s) => s.toggleFlip)
  const resumeSaved = useGameStore((s) => s.resumeSaved)
  const newGame = useGameStore((s) => s.newGame)

  if (!open) return null

  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center">
      <div className="glass max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="gold-text text-lg font-extrabold">{t.settings}</h2>
          <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-amber-100/60 active:scale-90">
            <IconClose />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <Toggle
            label={t.livingSky}
            hint="ڕووناکی و کەشوهەوا بە هەڵسەنگاندنی یارییەکەوە دەگۆڕێن"
            checked={skyEnabled}
            onChange={toggleSky}
          />
          <Toggle label={t.sound} checked={soundEnabled} onChange={toggleSound} />
          <Toggle
            label={t.lowQuality}
            hint="بۆ مۆبایلەکانی ئاستی مامناوەند، ٦٠ فرەیم لە چرکە"
            checked={lowQuality}
            onChange={toggleLowQuality}
          />
          <Toggle label="گۆڕینی ئاراستەی تەختە" checked={flipped} onChange={toggleFlip} />
        </div>

        <div className="mt-4 flex gap-2">
          <button
            onClick={() => { resumeSaved(); setOpen(false) }}
            disabled={!hasSavedGame}
            className="glass-soft flex-1 rounded-xl py-2.5 text-xs font-bold text-amber-100/85 disabled:opacity-35 active:scale-95"
          >
            بەردەوامبوون لە یاری پاشەکەوتکراو
          </button>
          <button
            onClick={() => { newGame(); setOpen(false) }}
            className="btn-gold flex-1 rounded-xl py-2.5 text-xs font-bold active:scale-95"
          >
            {t.newGame}
          </button>
        </div>

        <p className="mt-4 text-center text-[10px] leading-relaxed text-amber-100/40">
          شەترەنجی نەورۆز · کاوە و زەحاک · لە لووتکەی زاگرۆس
        </p>
      </div>
    </div>
  )
}
