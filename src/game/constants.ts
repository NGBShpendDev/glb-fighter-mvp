import type { AttackType, PlayerId } from './types'

export const ARENA_LIMIT = 6.9
export const GROUND_Y = 0.25
export const ROUND_SECONDS = 60
export const ROUNDS_TO_WIN = 2
/** Pause between a round's KO and the next round's intro. */
export const ROUND_END_SECONDS = 3.4
/** How long a press is remembered while the fighter is busy (hit stop, recovery). */
export const INPUT_BUFFER_SECONDS = 0.15
export const KNOCKDOWN_SECONDS = 1.05

/** Which attacks may cancel a move's recovery once it has hit (blocked or not). */
export const ATTACK_CANCELS: Record<AttackType, AttackType[]> = {
  light: ['heavy', 'kick', 'special'],
  kick: ['heavy', 'special'],
  heavy: ['special'],
  special: [],
}

export const ATTACKS: Record<
  AttackType,
  {
    duration: number
    range: number
    height: number
    offsetY: number
    damage: number
    knockback: number
    stun: number
    blockStun: number
    cooldown: number
    spark: string
    meterCost: number
  }
> = {
  light: {
    duration: 0.32,
    range: 1.08,
    height: 0.75,
    offsetY: 1.45,
    damage: 6,
    knockback: 2.2,
    stun: 0.34,
    blockStun: 0.12,
    cooldown: 0.28,
    spark: '#ffe46b',
    meterCost: 0,
  },
  heavy: {
    duration: 0.54,
    range: 1.28,
    height: 0.92,
    offsetY: 1.55,
    damage: 12,
    knockback: 4.4,
    stun: 0.44,
    blockStun: 0.2,
    cooldown: 0.58,
    spark: '#ff8a30',
    meterCost: 0,
  },
  kick: {
    duration: 0.62,
    range: 1.45,
    height: 0.72,
    offsetY: 0.86,
    damage: 10,
    knockback: 3.6,
    stun: 0.4,
    blockStun: 0.18,
    cooldown: 0.48,
    spark: '#ffcf45',
    meterCost: 0,
  },
  special: {
    duration: 0.88,
    range: 1.82,
    height: 1.18,
    offsetY: 1.35,
    damage: 20,
    knockback: 7.2,
    stun: 0.5,
    blockStun: 0.3,
    cooldown: 1.15,
    spark: '#35e6ff',
    meterCost: 60,
  },
}

export const CONTROLS: Record<
  PlayerId,
  {
    left: string
    right: string
    jump: string
    block: string
    dash: string
    light: string
    heavy: string
    kick: string
    special: string
  }
> = {
  p1: {
    left: 'KeyA',
    right: 'KeyD',
    jump: 'KeyW',
    block: 'KeyS',
    dash: 'KeyQ',
    light: 'KeyF',
    heavy: 'KeyG',
    kick: 'KeyH',
    special: 'KeyR',
  },
  p2: {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    jump: 'ArrowUp',
    block: 'ArrowDown',
    dash: 'Slash',
    light: 'KeyJ',
    heavy: 'KeyK',
    kick: 'KeyL',
    special: 'KeyI',
  },
}

/** How long a fighter's attack lasts. Shared by the simulation and the sprite renderer. */
/** Faster fighters throw every move a little quicker. */
const ATTACK_SPEED: Record<string, number> = {
  'fighter-3': 0.88,
}

export const getAttackDuration = (fighter: { spriteFighterId: string }, type: AttackType) =>
  ATTACKS[type].duration * (ATTACK_SPEED[fighter.spriteFighterId] ?? 1)
