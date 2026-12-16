// The VFX sheets were exported with a light checkerboard baked into the pixels instead of
// real transparency, which shows up as grey squares around every spark in the game.
// This converts the checkerboard (and its soft fringe around each effect) into alpha.
//
// Run `npm run clean:vfx-backgrounds` after adding or replacing a VFX sheet.
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { decodePng, encodePng, removeBorderConnectedNeutralBackground } from './lib/png-rgba.mjs'

const folder = 'public/assets/vfx'
const FRINGE_RADIUS = 3

const featherEdges = ({ width, height, pixels }) => {
  // Pale, unsaturated pixels next to the removed background are a mix of the effect's
  // glow and the checkerboard: keep their colour but fade them by how pale they are.
  const transparent = new Uint8Array(width * height)
  for (let index = 0; index < width * height; index += 1) transparent[index] = pixels[index * 4 + 3] === 0 ? 1 : 0
  let feathered = 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      if (transparent[index]) continue
      let nearEdge = false
      for (let dy = -FRINGE_RADIUS; dy <= FRINGE_RADIUS && !nearEdge; dy += 1) {
        for (let dx = -FRINGE_RADIUS; dx <= FRINGE_RADIUS && !nearEdge; dx += 1) {
          const nx = x + dx
          const ny = y + dy
          if (nx >= 0 && ny >= 0 && nx < width && ny < height && transparent[ny * width + nx]) nearEdge = true
        }
      }
      if (!nearEdge) continue
      const offset = index * 4
      const brightest = Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2])
      const darkest = Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2])
      const saturation = brightest - darkest
      if (darkest < 150 || saturation > 60) continue
      const paleness = Math.min(1, (darkest - 150) / 90) * (1 - saturation / 60)
      pixels[offset + 3] = Math.round(pixels[offset + 3] * (1 - paleness))
      feathered += 1
    }
  }
  return feathered
}

const files = (await readdir(folder)).filter((file) => file.endsWith('.png')).sort()
for (const file of files) {
  const path = join(folder, file)
  const image = decodePng(await readFile(path))
  const removed = removeBorderConnectedNeutralBackground(image)
  if (!removed) {
    console.log(`SKIP ${path}`)
    continue
  }
  const feathered = featherEdges(image)
  await writeFile(path, encodePng(image))
  console.log(`CLEAN ${path} (${removed} background pixels removed, ${feathered} edge pixels feathered)`)
}
