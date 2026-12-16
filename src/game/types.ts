export type PlayerId = 'p1' | 'p2'
export type MatchPhase = 'title' | 'fight' | 'paused' | 'ko'
export type MatchResult = PlayerId | 'draw'
export type AttackType = 'light' | 'heavy' | 'kick' | 'special'
export type SpriteFighterId = 'fighter-1' | 'fighter-2' | 'fighter-3'
export type P2ControlMode = 'ai-easy' | 'ai-medium' | 'ai-hard' | 'player'

export type AttackState = {
  type: AttackType
  elapsed: number
  connected: boolean
}

export type AssetLoadStatus = 'idle' | 'loading' | 'loaded' | 'error'

export type SpriteAssetDiagnostic = {
  animation: string
  filePath: string
  status: AssetLoadStatus
  message: string
  frameIndex: number
  frameCount: number
  fps: number
  usingFallback: boolean
}

export type FighterStats = {
  power: number
  speed: number
  defense: number
}

export type FighterLoadout = {
  name: string
  spriteFighterId: SpriteFighterId
  stats: FighterStats
  specialMove: string
}

export type FighterState = {
  id: PlayerId
  name: string
  spriteFighterId: SpriteFighterId
  stats: FighterStats
  specialMove: string
  accent: string
  health: number
  x: number
  y: number
  vx: number
  vy: number
  facing: 1 | -1
  grounded: boolean
  blocking: boolean
  attack: AttackState | null
  cooldown: number
  dashCooldown: number
  dashTime: number
  hitStun: number
  blockStun: number
  /** Seconds left on the white hit flash. */
  hitFlash: number
  /** Seconds left lying down after a knockdown; the fighter can't act or be hit. */
  knockdown: number
  /** Hits in this fighter's current combo against the opponent. */
  combo: number
  /** Seconds the last combo count stays on screen. */
  comboTimer: number
  /** Highest combo shown on screen (kept while comboTimer runs). */
  comboShown: number
  ko: boolean
  victorious: boolean
  meter: number
}

export type FighterInput = {
  moveLeft: boolean
  moveRight: boolean
  jump: boolean
  block: boolean
  dash: boolean
  lightPunch: boolean
  heavyPunch: boolean
  kick: boolean
  special: boolean
}

export type HitSpark = {
  id: number
  x: number
  y: number
  age: number
  life: number
  color: string
  blocked: boolean
  kind: AttackType
  direction: 1 | -1
}

export type VfxKind = 'hitSpark' | 'blockSpark' | 'dustPuff' | 'energySlash'

export type VfxEvent = {
  id: number
  kind: VfxKind
  x: number
  y: number
  z: number
  age: number
  life: number
  direction: 1 | -1
  scale: number
}
