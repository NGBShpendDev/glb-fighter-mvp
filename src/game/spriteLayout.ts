import type { SpriteFighterConfig } from './spriteFighters'
import {
  getSpritePlaybackLength,
  getSpriteSheetFrame,
  type SpriteAnimationConfig,
  type SpriteAnimationName,
} from './spriteAnimator'
import { SPRITE_SHEET_METRICS, type SpriteSheetMetrics } from './spriteMetrics.generated'

/**
 * How tall the tallest pose of each animation should stand, relative to the idle pose.
 * The submitted sheets were exported at different canvas sizes and zoom levels, so the
 * raw pixels can't be trusted for size. Instead each sheet is scaled so its tallest
 * pose matches a sensible height for that kind of move (fighting stances crouch a
 * little lower than the upright idle, a victory pose with raised arms stands taller).
 */
export const POSE_HEIGHT: Record<SpriteAnimationName, number> = {
  idle: 1,
  walk: 1,
  dash: 1,
  block: 1,
  lightPunch: 0.92,
  heavyPunch: 0.9,
  kick: 0.95,
  special: 0.88,
  hit: 0.95,
  jump: 0.85,
  knockdown: 0.85,
  ko: 0.88,
  victory: 1.02,
}

/** One frame's placement: where it sits on the texture and in the world. */
export type SpriteFrameLayout = {
  /** Texture rectangle in UV space (v grows upwards, as three.js textures flip Y). */
  u0: number
  u1: number
  v0: number
  v1: number
  /** World size of the drawn quad. */
  width: number
  height: number
  /** Centre of the quad relative to the fighter's feet, before facing is applied. */
  x: number
  y: number
}

const runtimeMetrics = new Map<string, SpriteSheetMetrics>()

/** Lets code-drawn fighters supply their own exact metrics. */
export const registerSpriteSheetMetrics = (file: string, metrics: SpriteSheetMetrics) => {
  runtimeMetrics.set(file, metrics)
}

export const getSpriteSheetMetrics = (file: string): SpriteSheetMetrics | undefined =>
  runtimeMetrics.get(file) ?? SPRITE_SHEET_METRICS[file]

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 1
}

/** World height of the fighter's idle pose, which every other animation is sized against. */
export const getCharacterWorldHeight = (config: SpriteFighterConfig) => {
  if (config.characterHeight) return config.characterHeight
  const idle = getSpriteSheetMetrics(config.animations.idle.file)
  if (!idle) return config.scale
  const idleHeight = median(idle.frames.map(([, , top, bottom]) => bottom - top))
  return (config.scale * idleHeight) / idle.height
}

const FRAME_PADDING_PX = 2

/**
 * Builds the placement of every playback frame of an animation. With measured metrics
 * each pose is cropped to its real bounds, scaled to a consistent body size and planted
 * with its feet on the ground under the fighter. Without metrics (an unmeasured sheet)
 * it falls back to slicing the sheet into equal frames.
 */
export const buildSpriteFrameLayouts = (
  config: SpriteFighterConfig,
  name: SpriteAnimationName,
  animation: SpriteAnimationConfig,
  textureSize?: { width: number; height: number },
): SpriteFrameLayout[] => {
  const playback = getSpritePlaybackLength(animation)
  const metrics = getSpriteSheetMetrics(animation.file)
  const offsetX = config.horizontalOffset + (animation.offsetX ?? 0)
  const offsetY = config.verticalOffset + (animation.offsetY ?? 0)

  if (!metrics || metrics.frames.length !== animation.frameCount) {
    const width = textureSize?.width ?? 1
    const height = textureSize?.height ?? 1
    const worldHeight = config.scale * (animation.scale ?? 1)
    const worldWidth = worldHeight * (width / animation.frameCount / height)
    const originX = animation.originX ?? config.originX
    const originY = animation.originY ?? config.originY
    return Array.from({ length: playback }, (_, index) => {
      const frame = getSpriteSheetFrame(animation, index)
      return {
        u0: frame / animation.frameCount,
        u1: (frame + 1) / animation.frameCount,
        v0: 0,
        v1: 1,
        width: worldWidth,
        height: worldHeight,
        x: (0.5 - originX) * worldWidth + offsetX,
        y: (0.5 - originY) * worldHeight + offsetY,
      }
    })
  }

  const tallest = Math.max(...metrics.frames.map(([, , top, bottom]) => bottom - top))
  const idleMetrics = config.uniformPixelScale ? getSpriteSheetMetrics(config.animations.idle.file) : undefined
  const unitsPerPixel = idleMetrics
    ? (getCharacterWorldHeight(config) * (animation.scale ?? 1)) /
      median(idleMetrics.frames.map(([, , top, bottom]) => bottom - top))
    : (getCharacterWorldHeight(config) * POSE_HEIGHT[name] * (animation.scale ?? 1)) / tallest

  return Array.from({ length: playback }, (_, index) => {
    const [left, right, top, bottom, footX] = metrics.frames[getSpriteSheetFrame(animation, index)]
    const x0 = Math.max(0, left - FRAME_PADDING_PX)
    const x1 = Math.min(metrics.width, right + FRAME_PADDING_PX)
    const y0 = Math.max(0, top - FRAME_PADDING_PX)
    const y1 = Math.min(metrics.height, bottom + FRAME_PADDING_PX)
    const width = (x1 - x0) * unitsPerPixel
    const height = (y1 - y0) * unitsPerPixel
    return {
      u0: x0 / metrics.width,
      u1: x1 / metrics.width,
      v0: 1 - y1 / metrics.height,
      v1: 1 - y0 / metrics.height,
      width,
      height,
      x: ((x0 + x1) / 2 - footX) * unitsPerPixel + offsetX,
      y: (bottom - (y0 + y1) / 2) * unitsPerPixel + offsetY,
    }
  })
}
