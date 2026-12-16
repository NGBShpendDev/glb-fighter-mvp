import { useEffect, useState } from 'react'
import * as THREE from 'three'

type TextureStatus = 'idle' | 'loading' | 'loaded' | 'error'

type SafeTexture = {
  texture: THREE.Texture | null
  status: TextureStatus
}

const textureLoader = new THREE.TextureLoader()
const textureCache = new Map<string, THREE.Texture>()
const textureRequests = new Map<string, Promise<THREE.Texture>>()
const textureErrors = new Set<string>()

type ProceduralTextureFactory = () => THREE.Texture

const proceduralTextures = new Map<string, ProceduralTextureFactory>()

/** Code-drawn art registers a factory under a `procedural:` path instead of a PNG. */
export const registerProceduralTexture = (imagePath: string, factory: ProceduralTextureFactory) => {
  proceduralTextures.set(imagePath, factory)
}

/** Returns an already loaded texture without waiting a render, or null. */
export const getCachedTexture = (imagePath?: string) => {
  if (!imagePath) return null
  const cached = textureCache.get(imagePath)
  if (cached) return cached
  const factory = proceduralTextures.get(imagePath)
  if (!factory) return null
  const texture = factory()
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  textureCache.set(imagePath, texture)
  return texture
}

export const hasTextureFailed = (imagePath?: string) => Boolean(imagePath && textureErrors.has(imagePath))

export const loadTexture = (imagePath: string) => {
  const cachedTexture = getCachedTexture(imagePath)
  if (cachedTexture) return Promise.resolve(cachedTexture)

  const pendingRequest = textureRequests.get(imagePath)
  if (pendingRequest) return pendingRequest

  const request = new Promise<THREE.Texture>((resolve, reject) => {
    const texture = textureLoader.load(
      imagePath,
      () => {
        texture.colorSpace = THREE.SRGBColorSpace
        texture.wrapS = THREE.ClampToEdgeWrapping
        texture.wrapT = THREE.ClampToEdgeWrapping
        texture.minFilter = THREE.LinearFilter
        texture.magFilter = THREE.LinearFilter
        texture.generateMipmaps = false
        texture.needsUpdate = true
        textureCache.set(imagePath, texture)
        textureErrors.delete(imagePath)
        console.info(`[ART] loaded ${imagePath}`)
        resolve(texture)
      },
      undefined,
      () => {
        texture.dispose()
        textureErrors.add(imagePath)
        console.error(`[ART] failed ${imagePath}`)
        reject(new Error(`Failed to load ${imagePath}`))
      },
    )
  }).finally(() => {
    textureRequests.delete(imagePath)
  })

  textureRequests.set(imagePath, request)
  return request
}

export const preloadSafeTextures = (imagePaths: string[]) => {
  for (const imagePath of new Set(imagePaths)) {
    void loadTexture(imagePath).catch(() => undefined)
  }
}

export const useSafeTexture = (imagePath?: string): SafeTexture => {
  const [result, setResult] = useState<SafeTexture & { path?: string }>(() => {
    const cached = getCachedTexture(imagePath)
    return cached ? { texture: cached, status: 'loaded', path: imagePath } : { texture: null, status: 'idle', path: imagePath }
  })

  useEffect(() => {
    if (!imagePath) {
      setResult({ texture: null, status: 'idle', path: imagePath })
      return
    }

    const cachedTexture = getCachedTexture(imagePath)
    if (cachedTexture) {
      setResult({ texture: cachedTexture, status: 'loaded', path: imagePath })
      return
    }

    if (textureErrors.has(imagePath)) {
      setResult({ texture: null, status: 'error', path: imagePath })
      return
    }

    let active = true
    setResult({ texture: null, status: 'loading', path: imagePath })

    void loadTexture(imagePath)
      .then((texture) => {
        if (active) setResult({ texture, status: 'loaded', path: imagePath })
      })
      .catch(() => {
        if (active) setResult({ texture: null, status: 'error', path: imagePath })
      })

    return () => {
      active = false
    }
  }, [imagePath])

  // Never hand back the previous path's texture while the effect above catches up:
  // a stale texture drawn with the new path's frame layout is a one-frame glitch.
  if (result.path !== imagePath) {
    const cached = getCachedTexture(imagePath)
    return cached ? { texture: cached, status: 'loaded' } : { texture: null, status: imagePath ? 'loading' : 'idle' }
  }
  return { texture: result.texture, status: result.status }
}
