import { useGameStore } from '../store/useGameStore'

/** Darkens toward storm when Black leads, brightens when White leads. */
export function Backdrop() {
  const score = useGameStore((s) => (s.skyEnabled ? s.evalWhite : 0))
  const topView = useGameStore((s) => s.topView)
  if (topView) return null
  const dark = Math.max(0, -score)
  const bright = Math.max(0, score)
  return (
    <div
      className="zagros-bg"
      style={{ filter: `brightness(${1 - dark * 0.6 + bright * 0.12}) saturate(${1 - dark * 0.4 + bright * 0.2})` }}
    />
  )
}
