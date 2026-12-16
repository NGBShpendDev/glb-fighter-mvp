import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { getAttackDuration, KNOCKDOWN_SECONDS } from '../../game/constants'
import type { FighterState, PlayerId, SpriteAssetDiagnostic } from '../../game/types'
import {
  getSpriteAnimation,
  resolveSpriteAnimations,
  type SpriteAnimationConfig,
  type SpriteAnimationName,
  type SpriteFighterConfig,
} from '../../game/spriteFighters'
import { getSpritePlaybackLength, SpriteAnimator } from '../../game/spriteAnimator'
import {
  buildSpriteFrameLayouts,
  getCharacterWorldHeight,
  type SpriteFrameLayout,
} from '../../game/spriteLayout'
import { useGameStore } from '../../store/gameStore'
import { getCachedTexture, hasTextureFailed, loadTexture } from '../assets/useSafeTexture'

const vertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// uRect is the frame's rectangle on the sheet (u0, v0, u1, v1). Each pose is cropped to
// its measured bounds, so neighbouring poses never bleed into the frame.
const fragmentShader = `
  uniform sampler2D uMap;
  uniform vec4 uRect;
  uniform float uOpacity;
  uniform float uFlash;
  uniform vec3 uFlashColor;
  uniform vec3 uRim;
  uniform float uRimStrength;
  varying vec2 vUv;

  void main() {
    vec2 atlasUv = vec2(mix(uRect.x, uRect.z, vUv.x), mix(uRect.y, uRect.w, vUv.y));
    vec4 pixel = texture2D(uMap, atlasUv);
    float alpha = pixel.a * uOpacity;
    if (alpha < 0.035) discard;
    vec3 color = mix(pixel.rgb, uFlashColor, uFlash);
    // Soft accent rim from the stage lights so fighters sit in the scene.
    color += uRim * uRimStrength * smoothstep(0.35, 1.0, vUv.y) * 0.35;
    gl_FragColor = vec4(color, alpha);
  }
`

const createFallbackTexture = (accent: string) => {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')

  if (context) {
    context.clearRect(0, 0, 256, 256)
    context.fillStyle = accent
    context.strokeStyle = '#f4f7ff'
    context.lineWidth = 8
    context.lineJoin = 'round'
    context.beginPath()
    context.arc(128, 38, 31, 0, Math.PI * 2)
    context.fill()
    context.stroke()
    context.fillRect(92, 71, 72, 84)
    context.strokeRect(92, 71, 72, 84)
    context.fillRect(56, 82, 38, 22)
    context.strokeRect(56, 82, 38, 22)
    context.fillRect(162, 82, 38, 22)
    context.strokeRect(162, 82, 38, 22)
    context.fillRect(96, 152, 24, 96)
    context.strokeRect(96, 152, 24, 96)
    context.fillRect(136, 152, 24, 96)
    context.strokeRect(136, 152, 24, 96)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const GHOST_COUNT = 4
const GHOST_INTERVAL = 0.035
const GHOST_LIFE = 0.2

type Ghost = {
  texture: THREE.Texture | null
  rect: THREE.Vector4
  width: number
  height: number
  x: number
  y: number
  flip: number
  age: number
}

/** Fast or heavy moves leave tinted afterimages behind the fighter. */
const wantsAfterimages = (fighter: FighterState) =>
  fighter.attack?.type === 'heavy' ||
  fighter.attack?.type === 'special' ||
  fighter.dashTime > 0 ||
  (fighter.knockdown > 0 && !fighter.grounded)

/** How far through its move the fighter is, for gameplay-driven animations. */
const getGameplayProgress = (fighter: FighterState, animation: SpriteAnimationName) => {
  if (animation === 'knockdown' && fighter.knockdown > 0) return 1 - fighter.knockdown / KNOCKDOWN_SECONDS
  if (!fighter.attack) return undefined
  if (!['lightPunch', 'heavyPunch', 'kick', 'special'].includes(animation)) return undefined
  return fighter.attack.elapsed / getAttackDuration(fighter, fighter.attack.type)
}

export const SpriteFighter = ({
  id,
  config,
  accent,
  onStatus,
}: {
  id: PlayerId
  config: SpriteFighterConfig
  accent: string
  onStatus: (diagnostic: SpriteAssetDiagnostic) => void
}) => {
  const showFrameBounds = useGameStore((state) => state.debugSpriteBounds)
  const showOrigin = useGameStore((state) => state.debugSpriteOrigin)
  const animations = useMemo(() => resolveSpriteAnimations(config), [config])
  const animator = useRef(new SpriteAnimator('idle'))
  const facing = useRef<THREE.Group>(null)
  const sprite = useRef<THREE.Mesh>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const lastReport = useRef('')
  const layoutCache = useRef(new Map<string, SpriteFrameLayout[]>())
  const fallbackTexture = useMemo(() => createFallbackTexture(accent), [accent])
  const characterHeight = useMemo(() => getCharacterWorldHeight(config), [config])
  const flashColor = useMemo(() => new THREE.Color('#ffffff'), [])
  const uniforms = useMemo(
    () => ({
      uMap: { value: fallbackTexture as THREE.Texture },
      uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uOpacity: { value: 1 },
      uFlash: { value: 0 },
      uFlashColor: { value: flashColor },
      uRim: { value: new THREE.Color(accent) },
      uRimStrength: { value: 0.4 },
    }),
    [accent, fallbackTexture, flashColor],
  )

  useEffect(() => () => fallbackTexture.dispose(), [fallbackTexture])

  const ghosts = useRef<Ghost[]>(
    Array.from({ length: GHOST_COUNT }, () => ({
      texture: null,
      rect: new THREE.Vector4(),
      width: 1,
      height: 1,
      x: 0,
      y: 0,
      flip: 1,
      age: GHOST_LIFE,
    })),
  )
  const ghostMeshes = useRef<(THREE.Mesh | null)[]>([])
  const ghostClock = useRef(0)
  const nextGhost = useRef(0)
  const ghostUniforms = useMemo(
    () =>
      Array.from({ length: GHOST_COUNT }, () => ({
        uMap: { value: fallbackTexture as THREE.Texture },
        uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
        uOpacity: { value: 0 },
        uFlash: { value: 0.65 },
        uFlashColor: { value: new THREE.Color(accent) },
        uRim: { value: new THREE.Color(accent) },
        uRimStrength: { value: 0 },
      })),
    [accent, fallbackTexture],
  )

  // Start every sheet loading up front; the frame loop picks them up the moment they exist.
  useEffect(() => {
    for (const animation of new Set(Object.values(animations).map((entry) => entry.file))) {
      void loadTexture(animation).catch(() => undefined)
    }
  }, [animations])

  const getLayouts = (name: SpriteAnimationName, animation: SpriteAnimationConfig, texture: THREE.Texture) => {
    const image = texture.image as { width?: number; height?: number } | undefined
    const key = `${name}|${animation.file}|${image?.width ?? 0}x${image?.height ?? 0}`
    let layouts = layoutCache.current.get(key)
    if (!layouts) {
      layouts = buildSpriteFrameLayouts(config, name, animation, {
        width: image?.width ?? 1,
        height: image?.height ?? 1,
      })
      layoutCache.current.set(key, layouts)
    }
    return layouts
  }

  useFrame((_, delta) => {
    const state = useGameStore.getState()
    const fighter = state.fighters[id]
    const frozen = state.phase === 'paused' || state.hitStop > 0
    const playbackDelta = delta * (state.slowMotion > 0 ? 0.34 : 1)
    const desiredAnimation = state.spriteAnimationPreview ?? getSpriteAnimation(fighter)
    const snapshot = animator.current.update({
      animations,
      desiredAnimation,
      delta: playbackDelta,
      frozen,
      paused: state.spriteAnimationPaused,
      stepRequest: state.spriteAnimationStepRequest,
      forcePreview: state.spriteAnimationPreview !== null,
      progress: state.spriteAnimationPreview ? undefined : getGameplayProgress(fighter, desiredAnimation),
    })

    // Everything below reads the animator's own animation, so the sheet, the frame and
    // the layout always change together on the same rendered frame.
    const name = snapshot.animation
    const animation = animations[name]
    let sheetName = name
    let sheet = animation
    let frame = snapshot.frameIndex
    let texture = getCachedTexture(animation.file)
    if (!texture && animation.fallbackAnimation) {
      const alternate = animations[animation.fallbackAnimation]
      const alternateTexture = getCachedTexture(alternate.file)
      if (alternateTexture) {
        texture = alternateTexture
        sheetName = animation.fallbackAnimation
        sheet = alternate
        frame = Math.floor((frame * getSpritePlaybackLength(alternate)) / getSpritePlaybackLength(animation))
      }
    }

    const mesh = sprite.current
    // React Three Fiber may hand the material its own copy of the uniforms object.
    const live = (material.current?.uniforms ?? uniforms) as typeof uniforms
    if (mesh) {
      if (texture) {
        const layout = getLayouts(sheetName, sheet, texture)
        const placement = layout[Math.min(layout.length - 1, frame)]
        live.uMap.value = texture
        live.uRect.value.set(placement.u0, placement.v0, placement.u1, placement.v1)
        mesh.scale.set(placement.width, placement.height, 1)
        mesh.position.set(placement.x, placement.y, 0.18)
      } else {
        live.uMap.value = fallbackTexture
        live.uRect.value.set(0, 0, 1, 1)
        const size = characterHeight * 1.08
        mesh.scale.set(size, size, 1)
        mesh.position.set(0, size * 0.5 - size * (8 / 256), 0.18)
      }
    }

    live.uFlash.value = Math.min(0.85, Math.max(0, fighter.hitFlash) * 7)
    live.uRimStrength.value = fighter.attack?.type === 'special' ? 1 : 0.4
    const flip = fighter.facing * config.sourceFacing
    if (facing.current) facing.current.scale.x = flip

    // Afterimages: drop a snapshot of the current frame every few hundredths of a second
    // during fast moves, then fade each one out where it was left.
    const ghostDelta = frozen ? 0 : playbackDelta
    ghostClock.current += ghostDelta
    if (mesh && texture && wantsAfterimages(fighter) && ghostClock.current >= GHOST_INTERVAL) {
      ghostClock.current = 0
      const ghost = ghosts.current[nextGhost.current]
      nextGhost.current = (nextGhost.current + 1) % GHOST_COUNT
      ghost.texture = texture
      ghost.rect.copy(live.uRect.value)
      ghost.width = mesh.scale.x
      ghost.height = mesh.scale.y
      ghost.x = fighter.x + mesh.position.x * flip
      ghost.y = fighter.y + mesh.position.y
      ghost.flip = flip
      ghost.age = 0
    }
    ghosts.current.forEach((ghost, index) => {
      ghost.age += ghostDelta
      const ghostMesh = ghostMeshes.current[index]
      const ghostUniform = ((ghostMesh?.material as THREE.ShaderMaterial | undefined)?.uniforms ??
        ghostUniforms[index]) as (typeof ghostUniforms)[number]
      if (!ghostMesh) return
      const life = 1 - ghost.age / GHOST_LIFE
      ghostMesh.visible = life > 0 && ghost.texture !== null
      if (!ghostMesh.visible || !ghost.texture) return
      ghostUniform.uMap.value = ghost.texture
      ghostUniform.uRect.value.copy(ghost.rect)
      ghostUniform.uOpacity.value = life * 0.42
      // Ghosts live in the fighter's local space, so undo the fighter's own position.
      ghostMesh.position.set(ghost.x - fighter.x, ghost.y - fighter.y, 0.12 - index * 0.002)
      ghostMesh.scale.set(ghost.width * ghost.flip, ghost.height, 1)
    })

    const status = texture
      ? 'loaded'
      : hasTextureFailed(animation.file)
        ? 'error'
        : 'loading'
    const reportKey = `${name}|${status}|${texture === null}|${state.debugSprites ? snapshot.frameIndex : ''}`
    if (reportKey !== lastReport.current) {
      lastReport.current = reportKey
      const usingFallback = sheet !== animation || !texture
      onStatus({
        animation: name,
        filePath: animation.file,
        status,
        message:
          status === 'loaded'
            ? usingFallback
              ? `Missing ${animation.file}; using ${sheetName} sheet fallback.`
              : `Loaded ${animation.file}`
            : status === 'error'
              ? `Missing ${animation.file}; using fallback silhouette.`
              : `Loading ${animation.file}`,
        frameIndex: snapshot.frameIndex,
        frameCount: getSpritePlaybackLength(animation),
        fps: animation.fps,
        usingFallback,
      })
    }
  })

  return (
    <>
    {ghostUniforms.map((ghostUniform, index) => (
      <mesh
        key={index}
        ref={(node) => {
          ghostMeshes.current[index] = node
        }}
        renderOrder={14}
        visible={false}
      >
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fragmentShader={fragmentShader}
          side={THREE.DoubleSide}
          toneMapped={false}
          transparent
          uniforms={ghostUniform}
          vertexShader={vertexShader}
        />
      </mesh>
    ))}
    <group ref={facing}>
      <mesh ref={sprite} renderOrder={15}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          depthWrite={false}
          fragmentShader={fragmentShader}
          ref={material}
          side={THREE.DoubleSide}
          toneMapped={false}
          transparent
          uniforms={uniforms}
          vertexShader={vertexShader}
        />
        {showFrameBounds && (
          <mesh position={[0, 0, 0.02]}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial color="#ffe05c" transparent opacity={0.8} wireframe />
          </mesh>
        )}
      </mesh>
      {showOrigin && (
        <group position={[0, 0, 0.22]}>
          <mesh>
            <circleGeometry args={[0.07, 18]} />
            <meshBasicMaterial color="#ff4f9a" />
          </mesh>
          <mesh position={[0, 0, -0.01]}>
            <planeGeometry args={[characterHeight * 0.8, 0.018]} />
            <meshBasicMaterial color="#60e8ff" />
          </mesh>
        </group>
      )}
    </group>
    </>
  )
}
