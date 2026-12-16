import * as THREE from 'three'
import { createProceduralSheet } from '../../game/proceduralFighter'
import { isProceduralSheet, SPRITE_FIGHTERS } from '../../game/spriteFighters'
import type { SpriteAnimationName } from '../../game/spriteAnimator'
import { registerSpriteSheetMetrics } from '../../game/spriteLayout'
import { registerProceduralTexture } from '../assets/useSafeTexture'

// Code-drawn fighters' sheets are generated the first time they're needed and then
// cached like any loaded PNG. Their exact metrics are registered at the same moment.
for (const config of Object.values(SPRITE_FIGHTERS)) {
  for (const [name, animation] of Object.entries(config.animations)) {
    if (!isProceduralSheet(animation.file)) continue
    const file = animation.file
    registerProceduralTexture(file, () => {
      const { canvas, metrics } = createProceduralSheet(name as SpriteAnimationName)
      registerSpriteSheetMetrics(file, metrics)
      const texture = new THREE.CanvasTexture(canvas)
      texture.minFilter = THREE.LinearFilter
      texture.generateMipmaps = false
      return texture
    })
  }
}
