/**
 * All sounds are synthesized live with the Web Audio API — no audio files.
 * Stone, bronze, fire and drum textures evoke a Zagros mountain summit.
 */

type SoundName =
  | 'select'
  | 'move'
  | 'capture'
  | 'castle'
  | 'promote'
  | 'check'
  | 'win'
  | 'lose'
  | 'draw'
  | 'undo'
  | 'newGame'
  | 'fire'

let ctx: AudioContext | null = null
let noiseBuffer: AudioBuffer | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function getNoise(c: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === c.sampleRate) return noiseBuffer
  const len = Math.floor(c.sampleRate * 1.2)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  noiseBuffer = buf
  return buf
}

function tone(
  c: AudioContext,
  freq: number,
  dur: number,
  opts: {
    type?: OscillatorType
    gain?: number
    delay?: number
    endFreq?: number
    attack?: number
    filter?: number
  } = {},
) {
  const now = c.currentTime + (opts.delay ?? 0)
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, now)
  if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + dur)
  const peak = opts.gain ?? 0.12
  g.gain.setValueAtTime(0.0001, now)
  g.gain.linearRampToValueAtTime(peak, now + (opts.attack ?? 0.008))
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur)
  osc.connect(g)
  if (opts.filter) {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = opts.filter
    g.connect(f)
    f.connect(c.destination)
  } else {
    g.connect(c.destination)
  }
  osc.start(now)
  osc.stop(now + dur + 0.02)
}

function noise(
  c: AudioContext,
  dur: number,
  opts: {
    gain?: number
    delay?: number
    hp?: number
    lp?: number
    q?: number
    sweepTo?: number
  } = {},
) {
  const now = c.currentTime + (opts.delay ?? 0)
  const src = c.createBufferSource()
  src.buffer = getNoise(c)
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = opts.hp ?? 120
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = opts.lp ?? 2600
  lp.Q.value = opts.q ?? 1
  if (opts.sweepTo) lp.frequency.exponentialRampToValueAtTime(opts.sweepTo, now + dur)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, now)
  g.gain.linearRampToValueAtTime(opts.gain ?? 0.09, now + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur)
  src.connect(hp)
  hp.connect(lp)
  lp.connect(g)
  g.connect(c.destination)
  src.start(now, Math.random() * 0.4)
  src.stop(now + dur + 0.02)
}

export function unlockAudio() {
  getCtx()
}

export function playSound(name: SoundName, enabled: boolean, volume = 1) {
  if (!enabled) return
  const c = getCtx()
  if (!c) return
  const v = volume
  switch (name) {
    case 'select':
      tone(c, 720, 0.07, { type: 'triangle', gain: 0.035 * v, endFreq: 900 })
      break
    case 'move':
      noise(c, 0.13, { gain: 0.055 * v, lp: 1500, hp: 260, sweepTo: 480 })
      tone(c, 150, 0.11, { type: 'sine', gain: 0.09 * v, endFreq: 88 })
      break
    case 'capture':
      noise(c, 0.28, { gain: 0.15 * v, hp: 180, lp: 4200, sweepTo: 320 })
      tone(c, 110, 0.35, { type: 'sine', gain: 0.22 * v, endFreq: 38 })
      tone(c, 310, 0.18, { type: 'triangle', gain: 0.06 * v, endFreq: 130, delay: 0.02 })
      break
    case 'castle':
      tone(c, 135, 0.14, { gain: 0.12 * v, endFreq: 75 })
      tone(c, 120, 0.16, { gain: 0.12 * v, endFreq: 66, delay: 0.13 })
      noise(c, 0.24, { gain: 0.06 * v, lp: 1200 })
      break
    case 'promote':
      ;[392, 493.88, 587.33, 783.99].forEach((f, i) =>
        tone(c, f, 0.36, { type: 'triangle', gain: 0.075 * v, delay: i * 0.075 }),
      )
      noise(c, 0.4, { gain: 0.025 * v, hp: 2000, lp: 6000, delay: 0.1 })
      break
    case 'check': {
      // Low ceremonial drum hit + metallic shimmer
      tone(c, 92, 0.65, { type: 'sine', gain: 0.3 * v, endFreq: 45, attack: 0.004 })
      tone(c, 184, 0.28, { type: 'triangle', gain: 0.09 * v, endFreq: 110 })
      noise(c, 0.22, { gain: 0.1 * v, lp: 900, hp: 60 })
      tone(c, 660, 0.45, { type: 'sine', gain: 0.025 * v, delay: 0.03 })
      break
    }
    case 'win':
      // Newroz dawn chord
      ;[293.66, 369.99, 440, 587.33, 739.99].forEach((f, i) =>
        tone(c, f, 1.1, { type: 'triangle', gain: 0.07 * v, delay: i * 0.11, attack: 0.03 }),
      )
      noise(c, 0.9, { gain: 0.025 * v, hp: 1200, lp: 5000, delay: 0.2 })
      break
    case 'lose':
      tone(c, 140, 1.2, { type: 'sawtooth', gain: 0.075 * v, endFreq: 44, filter: 420 })
      tone(c, 98, 1.6, { type: 'sine', gain: 0.16 * v, endFreq: 36, delay: 0.08 })
      noise(c, 1.1, { gain: 0.06 * v, lp: 600 })
      break
    case 'draw':
      ;[330, 392, 330].forEach((f, i) =>
        tone(c, f, 0.5, { type: 'sine', gain: 0.06 * v, delay: i * 0.2 }),
      )
      break
    case 'undo':
      tone(c, 420, 0.14, { type: 'triangle', gain: 0.05 * v, endFreq: 260 })
      break
    case 'newGame':
      ;[220, 329.63, 440].forEach((f, i) =>
        tone(c, f, 0.4, { type: 'triangle', gain: 0.055 * v, delay: i * 0.06 }),
      )
      break
    case 'fire':
      noise(c, 0.45, { gain: 0.035 * v, hp: 700, lp: 3400, sweepTo: 1100 })
      break
  }
}
