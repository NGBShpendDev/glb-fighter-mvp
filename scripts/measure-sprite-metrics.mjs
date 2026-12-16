// Measures where the character actually sits inside every configured sprite sheet
// (per-frame bounding box and foot centre) and writes
// src/game/spriteMetrics.generated.ts. The renderer uses these numbers to keep every
// animation at the same on-screen size and to plant the feet on the ground line,
// even though the submitted sheets use different canvas sizes and padding.
//
// Run `npm run measure:sprites` after adding or replacing any fighter sheet.
import { build } from 'esbuild'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { decodePng } from './lib/png-rgba.mjs'

const ALPHA_THRESHOLD = 40
// Rows with fewer opaque pixels than this are ignored, so stray specks that bleed in
// from a neighbouring frame do not count as the character's feet or head.
const MIN_ROW_PIXELS = 6
const OUTPUT = 'src/game/spriteMetrics.generated.ts'

const directory = await mkdtemp(join(tmpdir(), 'ape-fighter-metrics-'))
const bundle = join(directory, 'sprite-fighters.mjs')

const isOpaque = ({ width, pixels }, x, y) => pixels[(y * width + x) * 4 + 3] > ALPHA_THRESHOLD

// The submitted sheets are not on an exact grid: poses drift across the nominal frame
// borders, so slicing at width / frameCount cuts limbs off and shows slivers of the
// neighbouring pose. Instead, find the emptiest column near each nominal border and cut
// there, which follows the real gaps between poses.
const findFrameCuts = (image, frameCount) => {
  const columns = new Array(image.width).fill(0)
  for (let x = 0; x < image.width; x += 1) {
    for (let y = 0; y < image.height; y += 1) {
      if (isOpaque(image, x, y)) columns[x] += 1
    }
  }
  const nominal = image.width / frameCount
  const cuts = [0]
  for (let index = 1; index < frameCount; index += 1) {
    const centre = index * nominal
    const from = Math.max(cuts[index - 1] + Math.round(nominal * 0.3), Math.round(centre - nominal * 0.42))
    const to = Math.min(image.width - 1, Math.round(centre + nominal * 0.42))
    let best = Math.round(centre)
    let bestScore = Infinity
    for (let x = from; x <= to; x += 1) {
      // Prefer empty columns, then columns closest to the nominal border.
      const score = columns[x] * 1000 + Math.abs(x - centre)
      if (score < bestScore) {
        bestScore = score
        best = x
      }
    }
    cuts.push(best)
  }
  cuts.push(image.width)
  return cuts
}

const measureFrame = (image, x0, x1) => {
  let top = -1
  let bottom = -1
  for (let y = 0; y < image.height; y += 1) {
    let count = 0
    for (let x = x0; x < x1; x += 1) if (isOpaque(image, x, y)) count += 1
    if (count >= MIN_ROW_PIXELS) {
      if (top < 0) top = y
      bottom = y + 1
    }
  }
  if (top < 0) return [x0, x1, 0, image.height, Math.round((x0 + x1) / 2)]

  let left = -1
  let right = -1
  for (let x = x0; x < x1; x += 1) {
    let count = 0
    for (let y = top; y < bottom; y += 1) if (isOpaque(image, x, y)) count += 1
    if (count >= 3) {
      if (left < 0) left = x
      right = x + 1
    }
  }

  // Foot anchor: centre of the opaque pixels in the lowest 8% of the pose. Anchoring
  // frames on the feet stops idle and attack poses from sliding sideways.
  const footBand = Math.max(4, Math.round((bottom - top) * 0.08))
  let sum = 0
  let count = 0
  for (let y = bottom - footBand; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (isOpaque(image, x, y)) {
        sum += x
        count += 1
      }
    }
  }
  return [left, right, top, bottom, count ? Math.round(sum / count) : Math.round((left + right) / 2)]
}

try {
  await build({
    entryPoints: ['src/game/spriteFighters.ts'],
    outfile: bundle,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
  })
  const { SPRITE_FIGHTERS } = await import(`${pathToFileURL(bundle).href}?metrics=${Date.now()}`)

  const metrics = {}
  for (const config of Object.values(SPRITE_FIGHTERS)) {
    for (const animation of Object.values(config.animations)) {
      if (!animation.file.startsWith('/') || metrics[animation.file]) continue
      const image = decodePng(await readFile(join('public', animation.file)))
      const cuts = findFrameCuts(image, animation.frameCount)
      const frames = []
      for (let index = 0; index < animation.frameCount; index += 1) {
        frames.push(measureFrame(image, cuts[index], cuts[index + 1]))
      }
      metrics[animation.file] = {
        width: image.width,
        height: image.height,
        frameCount: animation.frameCount,
        frames,
      }
      console.log(`${animation.file}: ${image.width}x${image.height}, ${animation.frameCount} frames`)
    }
  }

  const body = Object.entries(metrics)
    .map(
      ([file, sheet]) =>
        `  '${file}': {\n    width: ${sheet.width},\n    height: ${sheet.height},\n    frameCount: ${sheet.frameCount},\n    frames: ${JSON.stringify(sheet.frames)},\n  },`,
    )
    .join('\n')

  await writeFile(
    OUTPUT,
    `// Generated by scripts/measure-sprite-metrics.mjs. Do not edit by hand.\n` +
      `// Run \`npm run measure:sprites\` after changing any fighter sprite sheet.\n` +
      `// frames: [leftPx, rightPx, topPx, bottomPx, footCentreXPx] of each pose, in sheet pixels.\n\n` +
      `export type SpriteSheetMetrics = {\n  width: number\n  height: number\n  frameCount: number\n  frames: [number, number, number, number, number][]\n}\n\n` +
      `export const SPRITE_SHEET_METRICS: Record<string, SpriteSheetMetrics> = {\n${body}\n}\n`,
  )
  console.log(`Wrote ${OUTPUT}`)
} finally {
  await rm(directory, { recursive: true, force: true })
}
