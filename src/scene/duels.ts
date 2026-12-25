import * as THREE from 'three'
import type { MoveAnimation, PieceKind, Side } from '../types'

export type ApproachStyle =
  | 'charge' | 'leap' | 'flank' | 'orbit' | 'ambush'
  | 'stomp' | 'dive' | 'spin' | 'dash' | 'rise'
export type FinisherStyle =
  | 'slash' | 'cleave' | 'thrust' | 'smash' | 'whirl'
  | 'blast' | 'crush' | 'beam' | 'impale' | 'stampede'
export type DefeatStyle =
  | 'shatter' | 'crumble' | 'burst' | 'vaporize' | 'topple'
  | 'launch' | 'dissolve' | 'split' | 'collapse' | 'incinerate'
export type FxMotif =
  | 'goldFlare' | 'lavaWave' | 'shockwave' | 'spiral' | 'sunDisc'
  | 'lightning' | 'emberRain' | 'runeBurst' | 'stonePillars' | 'crater'
export type WeaponSound = 'slash' | 'smash' | 'thrust' | 'arcane' | 'whirl'

export interface DuelMove {
  id: number
  code: string
  sorani: string
  name: string
  tier: 'matchup' | 'signature' | 'legendary'
  attacker: PieceKind | 'any'
  victim: PieceKind | 'any'
  approach: ApproachStyle
  finisher: FinisherStyle
  defeat: DefeatStyle
  motif: FxMotif
  weapon: WeaponSound
  impactU: number
  duration: number
  arcHeight: number
  lateral: number
  spin: number
  knockback: number
  tremor: number
  shards: number
  sparks: number
}

type Row = [
  sorani: string,
  name: string,
  attacker: PieceKind | 'any',
  victim: PieceKind | 'any',
  approach: ApproachStyle,
  finisher: FinisherStyle,
  defeat: DefeatStyle,
  motif: FxMotif,
  weapon: WeaponSound,
]

/**
 * 100 distinct Battle-Chess-style capture choreographies, grouped by the
 * attacking figurine (1-60), elemental Newroz signatures (61-90), and
 * rare legendary finishes (91-100). Every row maps to real motion curves,
 * defeat physics, impact FX and synthesized weapon audio.
 */
const ROWS: Row[] = [
  // 01-10 — Serbaz (Pawn) kills
  ['ڕمبازانی سەرباز', 'Pawn Spear Rush', 'p', 'p', 'charge', 'thrust', 'topple', 'shockwave', 'thrust'],
  ['تیری گەرم', 'Ember Arrow', 'p', 'n', 'ambush', 'impale', 'burst', 'emberRain', 'thrust'],
  ['بڕینی ڕێگا', 'Diagonal Cut', 'p', 'b', 'flank', 'slash', 'shatter', 'goldFlare', 'slash'],
  ['کوتانی قەڵا', 'Citadel Hammer', 'p', 'r', 'stomp', 'smash', 'crumble', 'stonePillars', 'smash'],
  ['دەستی کەوا', "Kawa's Strike", 'p', 'q', 'rise', 'cleave', 'shatter', 'sunDisc', 'slash'],
  ['هەنگاوی تەپڵ', 'Drum Step', 'p', 'any', 'dash', 'stampede', 'crumble', 'crater', 'smash'],
  ['پەلاماری خۆڵ', 'Dust Pounce', 'p', 'any', 'leap', 'crush', 'collapse', 'stonePillars', 'smash'],
  ['شەمشیری بچووک', 'Short Blade', 'p', 'any', 'flank', 'slash', 'split', 'spiral', 'slash'],
  ['ئاگری سەرباز', 'Soldier Fire', 'p', 'any', 'charge', 'blast', 'incinerate', 'lavaWave', 'arcane'],
  ['سێبەری ڕم', 'Spear Shadow', 'p', 'any', 'ambush', 'thrust', 'vaporize', 'runeBurst', 'thrust'],

  // 11-20 — Asp (Knight) kills
  ['بازدانی ئەسپ', 'Knight Leap', 'n', 'p', 'leap', 'smash', 'crumble', 'shockwave', 'smash'],
  ['سەرکێشی ئاسمان', 'Sky Charge', 'n', 'n', 'dive', 'crush', 'launch', 'emberRain', 'smash'],
  ['قۆپی چیا', 'Mountain Vault', 'n', 'b', 'leap', 'cleave', 'shatter', 'stonePillars', 'slash'],
  ['شکاندنی دیوار', 'Wall Breaker', 'n', 'r', 'stomp', 'smash', 'split', 'crater', 'smash'],
  ['تاجشکێن', 'Crown Breaker', 'n', 'q', 'dive', 'impale', 'burst', 'lightning', 'thrust'],
  ['خولی ئەسپ', 'Warhorse Spin', 'n', 'any', 'spin', 'whirl', 'launch', 'spiral', 'whirl'],
  ['پەلاماری بروسکە', 'Bolt Pounce', 'n', 'any', 'ambush', 'blast', 'vaporize', 'lightning', 'arcane'],
  ['سمدەی ئاگر', 'Fiery Hooves', 'n', 'any', 'charge', 'stampede', 'incinerate', 'lavaWave', 'smash'],
  ['بازدانی دووەم', 'Double Vault', 'n', 'any', 'dash', 'slash', 'topple', 'goldFlare', 'slash'],
  ['ئەسپی زێڕین', 'Golden Steed', 'n', 'any', 'orbit', 'cleave', 'shatter', 'sunDisc', 'slash'],

  // 21-30 — Fil (Bishop) kills
  ['تیژی ڕێگا', 'Diagonal Edge', 'b', 'p', 'flank', 'slash', 'split', 'goldFlare', 'slash'],
  ['چەماوەی فیل', 'Mitre Arc', 'b', 'n', 'orbit', 'whirl', 'topple', 'spiral', 'whirl'],
  ['دوو تیغ', 'Twin Edge', 'b', 'b', 'dash', 'cleave', 'shatter', 'shockwave', 'slash'],
  ['بڕینی بەرد', 'Stone Cutter', 'b', 'r', 'flank', 'impale', 'crumble', 'stonePillars', 'thrust'],
  ['دادگای خۆر', 'Sun Judgment', 'b', 'q', 'rise', 'beam', 'vaporize', 'sunDisc', 'arcane'],
  ['هەڵمەتی ڕووناکی', 'Radiant Sweep', 'b', 'any', 'spin', 'slash', 'dissolve', 'runeBurst', 'slash'],
  ['قەوسی ئاگر', 'Fire Arc', 'b', 'any', 'orbit', 'blast', 'incinerate', 'emberRain', 'arcane'],
  ['خەنجەری چیا', 'Mountain Dagger', 'b', 'any', 'ambush', 'thrust', 'collapse', 'crater', 'thrust'],
  ['فیلەکەی زێڕ', 'Ivory Bishop', 'b', 'any', 'dive', 'cleave', 'burst', 'goldFlare', 'slash'],
  ['پەچەی سێبەر', 'Shadow Veil', 'b', 'any', 'flank', 'beam', 'vaporize', 'spiral', 'arcane'],

  // 31-40 — Qela (Rook) kills
  ['تێکشکاندنی قەڵا', 'Tower Slam', 'r', 'p', 'charge', 'smash', 'crumble', 'crater', 'smash'],
  ['دەرگاشکێن', 'Gate Crusher', 'r', 'n', 'stomp', 'crush', 'split', 'stonePillars', 'smash'],
  ['بەردی گەرماو', 'Hot Stone', 'r', 'b', 'charge', 'blast', 'incinerate', 'lavaWave', 'arcane'],
  ['ڕووبەڕووبوونەوەی قەڵا', 'Tower Duel', 'r', 'r', 'dash', 'cleave', 'shatter', 'shockwave', 'smash'],
  ['تەختڕوخێن', 'Throne Toppler', 'r', 'q', 'rise', 'stampede', 'topple', 'crater', 'smash'],
  ['هێڵی ئاسن', 'Iron Line', 'r', 'any', 'charge', 'thrust', 'launch', 'shockwave', 'thrust'],
  ['کوتانی زەوی', 'Earth Breaker', 'r', 'any', 'stomp', 'smash', 'collapse', 'stonePillars', 'smash'],
  ['دیواری ئاگر', 'Wall of Fire', 'r', 'any', 'dash', 'blast', 'vaporize', 'emberRain', 'arcane'],
  ['چەکوشی زێڕ', 'Golden Hammer', 'r', 'any', 'leap', 'crush', 'burst', 'goldFlare', 'smash'],
  ['پاسەوانی بەرد', 'Stone Sentinel', 'r', 'any', 'ambush', 'impale', 'crumble', 'runeBurst', 'thrust'],

  // 41-50 — Shazhin (Queen) kills
  ['تاجی خۆر', 'Crown of Sun', 'q', 'p', 'dive', 'cleave', 'burst', 'sunDisc', 'slash'],
  ['فەرمانی ئاگر', 'Fire Decree', 'q', 'n', 'rise', 'beam', 'incinerate', 'lavaWave', 'arcane'],
  ['شەمشیری شازادە', 'Royal Blade', 'q', 'b', 'flank', 'slash', 'shatter', 'goldFlare', 'slash'],
  ['شکۆی قەڵا', 'Citadel Might', 'q', 'r', 'charge', 'smash', 'crumble', 'crater', 'smash'],
  ['ململانێی تاج', 'Clash of Crowns', 'q', 'q', 'orbit', 'whirl', 'launch', 'lightning', 'whirl'],
  ['گەردەلولی زێڕ', 'Golden Tempest', 'q', 'any', 'spin', 'whirl', 'dissolve', 'spiral', 'whirl'],
  ['ڕووناکی بەیانی', 'Dawnlight', 'q', 'any', 'rise', 'beam', 'vaporize', 'sunDisc', 'arcane'],
  ['تۆڵەی ئەژدیها', 'Dragon Wreath', 'q', 'any', 'dive', 'blast', 'incinerate', 'emberRain', 'arcane'],
  ['ئاسۆی تیغ', 'Horizon Edge', 'q', 'any', 'dash', 'cleave', 'split', 'shockwave', 'slash'],
  ['سەروەری بەرد', 'Stone Sovereign', 'q', 'any', 'stomp', 'crush', 'collapse', 'stonePillars', 'smash'],

  // 51-60 — Pasha (King) kills
  ['دەستی پاشا', "Pasha's Hand", 'k', 'p', 'charge', 'slash', 'topple', 'goldFlare', 'slash'],
  ['بەرگری شاهانە', 'Royal Guard', 'k', 'n', 'stomp', 'crush', 'crumble', 'stonePillars', 'smash'],
  ['تیغی تەخت', 'Throne Blade', 'k', 'b', 'flank', 'cleave', 'shatter', 'shockwave', 'slash'],
  ['هێزی تاج', 'Crown Force', 'k', 'r', 'rise', 'smash', 'split', 'crater', 'smash'],
  ['دوئەڵی پاشایان', 'Kings Duel', 'k', 'q', 'orbit', 'impale', 'launch', 'lightning', 'thrust'],
  ['ئاگری نەورۆز', 'Newroz Fire', 'k', 'any', 'dash', 'blast', 'incinerate', 'lavaWave', 'arcane'],
  ['سوێندی چیا', 'Mountain Oath', 'k', 'any', 'leap', 'stampede', 'collapse', 'stonePillars', 'smash'],
  ['زێڕی سەرکەوتن', 'Victory Gold', 'k', 'any', 'spin', 'whirl', 'burst', 'sunDisc', 'whirl'],
  ['هەورەبرووسکە', 'Thundercloud', 'k', 'any', 'ambush', 'beam', 'vaporize', 'lightning', 'arcane'],
  ['دوا هێرش', 'Last Stand', 'k', 'any', 'rise', 'cleave', 'dissolve', 'runeBurst', 'slash'],

  // 61-70 — Fire & Sun signatures
  ['تەپڵی خۆر', 'Sun Drum', 'any', 'any', 'stomp', 'stampede', 'crumble', 'sunDisc', 'smash'],
  ['ئاگرکوژێنەوەی زێڕ', 'Golden Flare', 'any', 'any', 'dash', 'blast', 'incinerate', 'goldFlare', 'arcane'],
  ['سووتانی چیا', 'Mountain Burn', 'any', 'any', 'charge', 'crush', 'incinerate', 'lavaWave', 'smash'],
  ['تیشکی بەیان', 'Morning Ray', 'any', 'any', 'rise', 'beam', 'vaporize', 'sunDisc', 'arcane'],
  ['بارانی ئاگر', 'Rain of Fire', 'any', 'any', 'leap', 'blast', 'burst', 'emberRain', 'arcane'],
  ['دڵی ئاگر', 'Heart of Ember', 'any', 'any', 'ambush', 'impale', 'incinerate', 'lavaWave', 'thrust'],
  ['تاجی گەرما', 'Crown of Heat', 'any', 'any', 'orbit', 'whirl', 'dissolve', 'spiral', 'whirl'],
  ['هەڵمەتی خۆر', 'Solar Assault', 'any', 'any', 'dive', 'cleave', 'shatter', 'goldFlare', 'slash'],
  ['زەوی سووتاو', 'Scorched Earth', 'any', 'any', 'stomp', 'smash', 'collapse', 'crater', 'smash'],
  ['ڕووناکی ئەژدیها', 'Dragon Radiance', 'any', 'any', 'spin', 'beam', 'vaporize', 'runeBurst', 'arcane'],

  // 71-80 — Stone & Mountain signatures
  ['ڕمانی بەرد', 'Rockfall', 'any', 'any', 'stomp', 'crush', 'crumble', 'stonePillars', 'smash'],
  ['دەستی زاگرۆس', 'Hand of Zagros', 'any', 'any', 'rise', 'smash', 'collapse', 'crater', 'smash'],
  ['شکاندنی بەرد', 'Stone Split', 'any', 'any', 'flank', 'cleave', 'split', 'shockwave', 'slash'],
  ['قەڵای خۆڵ', 'Dust Keep', 'any', 'any', 'charge', 'stampede', 'dissolve', 'stonePillars', 'smash'],
  ['تونێلی چیا', 'Mountain Tunnel', 'any', 'any', 'ambush', 'thrust', 'topple', 'crater', 'thrust'],
  ['چەکوشی بەرد', 'Stone Mallet', 'any', 'any', 'leap', 'smash', 'burst', 'shockwave', 'smash'],
  ['لای بەرد', 'Stone Edge', 'any', 'any', 'dash', 'slash', 'shatter', 'stonePillars', 'slash'],
  ['پەرشبوونی قەڵا', 'Citadel Burst', 'any', 'any', 'orbit', 'blast', 'launch', 'crater', 'smash'],
  ['خۆڵی کەونارا', 'Ancient Dust', 'any', 'any', 'flank', 'whirl', 'crumble', 'runeBurst', 'whirl'],
  ['بەردی بروسکە', 'Thunderstone', 'any', 'any', 'dive', 'impale', 'split', 'lightning', 'thrust'],

  // 81-90 — Storm & Shadow signatures
  ['برووسکەی ئاسمان', 'Sky Lightning', 'any', 'any', 'dive', 'beam', 'vaporize', 'lightning', 'arcane'],
  ['گەردەلولی ڕەش', 'Black Cyclone', 'any', 'any', 'spin', 'whirl', 'launch', 'spiral', 'whirl'],
  ['سێبەری ئەژدیها', 'Dragon Shadow', 'any', 'any', 'ambush', 'impale', 'dissolve', 'runeBurst', 'thrust'],
  ['شەپۆلی هەور', 'Storm Lash', 'any', 'any', 'orbit', 'slash', 'topple', 'lightning', 'slash'],
  ['باڵی هەور', 'Cloud Wing', 'any', 'any', 'leap', 'cleave', 'launch', 'spiral', 'slash'],
  ['تیری بروسکە', 'Bolt Arrow', 'any', 'any', 'dash', 'thrust', 'burst', 'lightning', 'thrust'],
  ['تەم و مژ', 'Mist Veil', 'any', 'any', 'flank', 'blast', 'vaporize', 'runeBurst', 'arcane'],
  ['شەپۆلی با', 'Wind Wave', 'any', 'any', 'charge', 'whirl', 'dissolve', 'spiral', 'whirl'],
  ['شەوی زاگرۆس', 'Zagros Night', 'any', 'any', 'rise', 'beam', 'collapse', 'crater', 'arcane'],
  ['تۆفانی زێڕ', 'Golden Storm', 'any', 'any', 'spin', 'stampede', 'launch', 'goldFlare', 'whirl'],

  // 91-100 — Legendary finishes (special chess situations & rare flourishes)
  ['تەڵەی ڕێگا', 'En Passant Ambush', 'p', 'p', 'ambush', 'thrust', 'vaporize', 'runeBurst', 'thrust'],
  ['بەخشینی تاج', 'Promotion Smite', 'any', 'any', 'rise', 'beam', 'incinerate', 'sunDisc', 'arcane'],
  ['کوشتنی پاشا', 'Royal Execution', 'any', 'q', 'orbit', 'cleave', 'burst', 'lightning', 'slash'],
  ['دووربینی تیر', 'Longshot Pierce', 'b', 'r', 'dash', 'impale', 'split', 'shockwave', 'thrust'],
  ['شکاندنی مۆر', 'Seal Breaker', 'r', 'n', 'charge', 'smash', 'shatter', 'runeBurst', 'smash'],
  ['ئاگری دوژمن', 'Enemy Fire', 'any', 'any', 'flank', 'blast', 'incinerate', 'emberRain', 'arcane'],
  ['سەرکەوتنی کەوا', "Kawa's Triumph", 'any', 'any', 'leap', 'cleave', 'shatter', 'sunDisc', 'slash'],
  ['ڕوخانی ئەژدیها', 'Zahhak Downfall', 'any', 'any', 'stomp', 'crush', 'collapse', 'lavaWave', 'smash'],
  ['هەڵاتنی خۆر', 'Sunrise Verdict', 'any', 'any', 'spin', 'beam', 'vaporize', 'goldFlare', 'arcane'],
  ['ئەفسانەی شەترەنج', 'Chess Legend', 'any', 'any', 'orbit', 'whirl', 'launch', 'spiral', 'whirl'],
]

const APPROACH_NUM: Record<ApproachStyle, { arc: number; lateral: number; spin: number }> = {
  charge: { arc: 0.16, lateral: 0.05, spin: 0 },
  leap: { arc: 1.10, lateral: 0.02, spin: 0 },
  flank: { arc: 0.24, lateral: 0.62, spin: 0.15 },
  orbit: { arc: 0.30, lateral: 0.86, spin: 0.5 },
  ambush: { arc: 0.12, lateral: 0.04, spin: 0 },
  stomp: { arc: 0.95, lateral: 0.0, spin: 0 },
  dive: { arc: 0.72, lateral: 0.10, spin: 0 },
  spin: { arc: 0.32, lateral: 0.28, spin: 1 },
  dash: { arc: 0.14, lateral: 0.08, spin: 0 },
  rise: { arc: 0.44, lateral: 0.0, spin: 0.25 },
}
const IMPACT_NUM: Record<FinisherStyle, { u: number; knock: number; tremor: number }> = {
  slash: { u: 0.40, knock: 0.78, tremor: 0.085 },
  cleave: { u: 0.42, knock: 0.92, tremor: 0.10 },
  thrust: { u: 0.38, knock: 1.02, tremor: 0.075 },
  smash: { u: 0.43, knock: 0.86, tremor: 0.13 },
  whirl: { u: 0.41, knock: 1.12, tremor: 0.09 },
  blast: { u: 0.39, knock: 1.16, tremor: 0.12 },
  crush: { u: 0.44, knock: 0.62, tremor: 0.14 },
  beam: { u: 0.37, knock: 0.96, tremor: 0.07 },
  impale: { u: 0.40, knock: 1.05, tremor: 0.08 },
  stampede: { u: 0.45, knock: 0.88, tremor: 0.15 },
}

export const DUEL_MOVES: DuelMove[] = ROWS.map((row, i) => {
  const [sorani, name, attacker, victim, approach, finisher, defeat, motif, weapon] = row
  const id = i + 1
  const ap = APPROACH_NUM[approach]
  const im = IMPACT_NUM[finisher]
  const variation = ((id * 37) % 11) / 11 // deterministic 0..0.91 spread
  return {
    id,
    code: `D-${String(id).padStart(3, '0')}`,
    sorani,
    name,
    tier: id <= 60 ? 'matchup' : id <= 90 ? 'signature' : 'legendary',
    attacker,
    victim,
    approach,
    finisher,
    defeat,
    motif,
    weapon,
    impactU: Math.round((im.u + (variation - 0.45) * 0.035) * 1000) / 1000,
    duration: 1210 + Math.round(variation * 340) + (approach === 'orbit' || approach === 'spin' ? 90 : 0),
    arcHeight: ap.arc + variation * 0.22,
    lateral: ap.lateral * (variation > 0.45 ? 1 : -1),
    spin: ap.spin * Math.PI * 2,
    knockback: im.knock + variation * 0.16,
    tremor: im.tremor,
    shards: 16 + (id % 13),
    sparks: 28 + (id % 21),
  }
})

export const DUEL_COUNT = DUEL_MOVES.length

function hashParts(...parts: (string | number)[]) {
  let h = 2166136261
  for (const part of parts) {
    const s = String(part)
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
  }
  return h >>> 0
}

/**
 * Deterministic selection across the 100 catalogue entries:
 * exact piece-pair matchups are preferred on a first encounter, while
 * repeated matchups rotate through compatible signature and legendary
 * choreographies. `lastDuelId` prevents back-to-back repeats.
 */
export function pickDuelMove(
  anim: Pick<MoveAnimation, 'from' | 'to' | 'piece' | 'capturedPiece' | 'promotion' | 'isEnPassant' | 'givesCheck' | 'color'> & { id: number },
  captureCount: number,
  lastDuelId: number | null,
): DuelMove {
  const compatible = DUEL_MOVES.filter((m) => {
    if (m.attacker !== 'any' && m.attacker !== anim.piece) return false
    if (m.victim !== 'any' && m.victim !== anim.capturedPiece) return false
    if (m.id === 91 && !anim.isEnPassant) return false
    if (m.id === 92 && !anim.promotion) return false
    if (m.id === 93 && !anim.givesCheck) return false
    return true
  })
  const pool = compatible.length ? compatible : DUEL_MOVES
  // Early captures favor canonical matchups (rows 1-60), later ones explore
  // the full elemental/legendary catalogue while staying deterministic.
  const exact = pool.filter((m) => m.tier === 'matchup' && m.attacker === anim.piece && m.victim === anim.capturedPiece)
  const usable = captureCount < 2 && exact.length ? exact : pool
  const seed = hashParts(anim.id, anim.from, anim.to, anim.piece, anim.capturedPiece ?? '', anim.color, captureCount)
  let idx = seed % usable.length
  if (usable.length > 1 && usable[idx].id === lastDuelId) idx = (idx + 1) % usable.length
  return usable[idx]
}

export function getDuelMove(id?: number): DuelMove | null {
  if (id == null) return null
  return DUEL_MOVES[id - 1] ?? null
}

/** Palette accents for attacker/victim sides, used by FightFx shards and flashes. */
export function duelPalette(attacker: Side) {
  return attacker === 'w'
    ? {
        primary: '#ffd27a',
        secondary: '#ff9c3d',
        core: '#fff6df',
        victim: [new THREE.Color('#efe3c8'), new THREE.Color('#d6a548'), new THREE.Color('#ffcf72')],
      }
    : {
        primary: '#ff4526',
        secondary: '#ff8b3d',
        core: '#ffe4c4',
        victim: [new THREE.Color('#251d24'), new THREE.Color('#4a3d44'), new THREE.Color('#ff4b22')],
      }
}
