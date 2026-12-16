export type SpriteAnimationName =
  | 'idle'
  | 'walk'
  | 'dash'
  | 'jump'
  | 'block'
  | 'lightPunch'
  | 'heavyPunch'
  | 'kick'
  | 'special'
  | 'hit'
  | 'knockdown'
  | 'ko'
  | 'victory'

export type SpriteFrameEventName = 'hitbox-active' | 'attack-sound'

export type SpriteFrameEvent = {
  frame: number
  type: SpriteFrameEventName
}

export type SpriteCancelWindow = {
  fromFrame: number
  toFrame: number
  into?: SpriteAnimationName[]
}

export type SpriteAttackPhases = {
  startupFrames: number[]
  activeFrames: number[]
  recoveryFrames: number[]
}

export type SpriteAnimationConfig = {
  file: string
  frameCount: number
  fps: number
  loop: boolean
  holdLastFrame: boolean
  restartOnEnter: boolean
  priority: number
  cancelWindows: SpriteCancelWindow[]
  frameEvents: SpriteFrameEvent[]
  attackPhases?: SpriteAttackPhases
  fallbackAnimation?: SpriteAnimationName
  scale?: number
  offsetX?: number
  offsetY?: number
  originX?: number
  originY?: number
  hitFrames?: number[]
  soundEventFrame?: number
  /**
   * Optional playback order of sheet frames. Lets an animation reuse or reorder
   * poses from its sheet (for example a short hit reaction built from KO poses).
   * Frame events, hit frames and cancel windows count playback steps.
   */
  sequence?: number[]
}

export type SpriteAnimatorSnapshot = {
  animation: SpriteAnimationName
  frameIndex: number
  finished: boolean
  entered: boolean
}

export const SPRITE_ANIMATION_PRIORITY = {
  idle: 10,
  walk: 20,
  dash: 25,
  jump: 30,
  block: 40,
  attack: 50,
  knockdown: 55,
  hit: 60,
  ko: 70,
  victory: 65,
} as const

/** Number of playback steps, which differs from the sheet's frame count when a sequence is set. */
export const getSpritePlaybackLength = (animation: SpriteAnimationConfig) =>
  animation.sequence?.length ?? animation.frameCount

/** Maps a playback step to the frame on the sprite sheet. */
export const getSpriteSheetFrame = (animation: SpriteAnimationConfig, playbackFrame: number) =>
  animation.sequence?.[playbackFrame] ?? playbackFrame

export const getSpriteFrameIndex = (animation: SpriteAnimationConfig, elapsed: number) => {
  const length = getSpritePlaybackLength(animation)
  const frame = Math.floor(elapsed * animation.fps)
  if (animation.loop) return frame % length
  return Math.min(length - 1, frame)
}

/**
 * Frame of an attack animation for a move that is `elapsed` seconds into `duration`.
 * Both the renderer and the hitboxes use this, so the frame you see is the frame that hits.
 */
export const getAttackFrameIndex = (animation: SpriteAnimationConfig, elapsed: number, duration: number) => {
  const length = getSpritePlaybackLength(animation)
  return Math.max(0, Math.min(length - 1, Math.floor((elapsed / duration) * length)))
}

export const isSpriteAnimationFinished = (animation: SpriteAnimationConfig, elapsed: number) =>
  !animation.loop && elapsed >= getSpritePlaybackLength(animation) / animation.fps

export const hasSpriteFrameEvent = (
  animation: SpriteAnimationConfig,
  frameIndex: number,
  eventName: SpriteFrameEventName,
) => animation.frameEvents.some((event) => event.frame === frameIndex && event.type === eventName)

const isCancelWindowOpen = (
  animation: SpriteAnimationConfig,
  frameIndex: number,
  nextAnimation: SpriteAnimationName,
) =>
  animation.cancelWindows.some(
    (window) =>
      frameIndex >= window.fromFrame &&
      frameIndex <= window.toFrame &&
      (!window.into || window.into.includes(nextAnimation)),
  )

export const canEnterSpriteAnimation = (
  currentName: SpriteAnimationName,
  current: SpriteAnimationConfig,
  currentFrame: number,
  currentFinished: boolean,
  nextName: SpriteAnimationName,
  next: SpriteAnimationConfig,
) => {
  if (nextName === currentName) return false
  if (next.priority > current.priority) return true
  if (current.loop || currentFinished) return true
  return isCancelWindowOpen(current, currentFrame, nextName)
}

export class SpriteAnimator {
  animation: SpriteAnimationName
  elapsed = 0
  frameIndex = 0
  finished = false
  private lastStepRequest = 0
  private lastProgress = -1

  constructor(initialAnimation: SpriteAnimationName) {
    this.animation = initialAnimation
  }

  private enter(animationName: SpriteAnimationName, animation: SpriteAnimationConfig) {
    if (animationName === this.animation) return false
    this.animation = animationName
    this.lastProgress = -1
    if (animation.restartOnEnter) {
      this.elapsed = 0
      this.frameIndex = 0
      this.finished = false
    }
    return true
  }

  update({
    animations,
    desiredAnimation,
    delta,
    frozen,
    paused,
    stepRequest,
    forcePreview = false,
    progress,
  }: {
    animations: Record<SpriteAnimationName, SpriteAnimationConfig>
    desiredAnimation: SpriteAnimationName
    delta: number
    frozen: boolean
    paused: boolean
    stepRequest: number
    forcePreview?: boolean
    /**
     * Gameplay progress (0..1) of the move the desired animation shows. When given,
     * the frame follows the move's real timing instead of the sheet's FPS, so the
     * visible punch always lines up with the active hitbox and ends with the move.
     */
    progress?: number
  }): SpriteAnimatorSnapshot {
    let current = animations[this.animation]
    const desired = animations[desiredAnimation]
    let entered = false
    // A gameplay-driven move (an attack) ends when gameplay says so: never keep showing
    // the old attack while the fighter is already walking or blocking again.
    const currentIsGameplayDriven = this.lastProgress >= 0

    if (
      forcePreview ||
      (currentIsGameplayDriven && desiredAnimation !== this.animation) ||
      canEnterSpriteAnimation(
        this.animation,
        current,
        this.frameIndex,
        this.finished,
        desiredAnimation,
        desired,
      )
    ) {
      entered = this.enter(desiredAnimation, desired)
      current = animations[this.animation]
    }

    const shouldStep = paused && stepRequest !== this.lastStepRequest
    this.lastStepRequest = stepRequest
    const driven = progress !== undefined && !forcePreview && desiredAnimation === this.animation
    if (driven && progress < this.lastProgress - 1e-6) {
      // The same move started again (for example two light punches in a row).
      this.elapsed = 0
      this.frameIndex = 0
      this.finished = false
      entered = true
    }

    if (driven && !paused) {
      const length = getSpritePlaybackLength(current)
      const clamped = Math.max(0, Math.min(1, progress))
      this.lastProgress = clamped
      this.elapsed = (clamped * length) / current.fps
      this.frameIndex = Math.min(length - 1, Math.floor(clamped * length))
      this.finished = clamped >= 1
    } else if ((!frozen && !paused) || shouldStep) {
      if (!driven) this.lastProgress = -1
      this.elapsed += shouldStep ? 1 / current.fps : delta
      this.finished = isSpriteAnimationFinished(current, this.elapsed)
      this.frameIndex = getSpriteFrameIndex(current, this.elapsed)
    }

    if (!current.loop && this.finished && !current.holdLastFrame) {
      this.frameIndex = 0
    }

    return {
      animation: this.animation,
      frameIndex: this.frameIndex,
      finished: this.finished,
      entered,
    }
  }
}
