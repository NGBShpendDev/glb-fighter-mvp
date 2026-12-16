/**
 * BOG BOXER: a fighter drawn entirely in code.
 *
 * Every animation is posed from a small skeleton (hips, torso lean, hands and feet, with
 * two-bone IK for arms and legs) and drawn with Canvas 2D into a sprite sheet at runtime.
 * The sheets then go through the same renderer, layout and animation code as the painted
 * fighters, so swapping in hand-drawn PNGs later only means changing file paths.
 */
import type { SpriteAnimationName } from './spriteAnimator'
import type { SpriteSheetMetrics } from './spriteMetrics.generated'

export const PROCEDURAL_PREFIX = 'procedural:'

type Vec = [number, number]

type Eyes = 'open' | 'closed' | 'x' | 'angry'
type Mouth = 'grin' | 'open' | 'grit' | 'flat'

export type FrogPose = {
  hip: Vec
  /** Forward lean of the torso in radians (negative leans back). */
  lean: number
  headTilt: number
  handFront: Vec
  handBack: Vec
  footFront: Vec
  footBack: Vec
  eyes: Eyes
  mouth: Mouth
  /** Charging orb between the hands: radius in body units, 0 for none. */
  orb: number
  /** Energy beam from the front hand: length in body units, 0 for none. */
  beam: number
  /** Motion streaks behind a fast limb (0..1). */
  streak: number
}

const STANCE: FrogPose = {
  hip: [0, 0.9],
  lean: 0.1,
  headTilt: 0,
  handFront: [0.46, 1.56],
  handBack: [0.22, 1.46],
  footFront: [0.32, 0],
  footBack: [-0.34, 0],
  eyes: 'open',
  mouth: 'grin',
  orb: 0,
  beam: 0,
  streak: 0,
}

const pose = (changes: Partial<FrogPose>): FrogPose => ({ ...STANCE, ...changes })

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lerpVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]

const blend = (a: FrogPose, b: FrogPose, t: number): FrogPose => ({
  hip: lerpVec(a.hip, b.hip, t),
  lean: lerp(a.lean, b.lean, t),
  headTilt: lerp(a.headTilt, b.headTilt, t),
  handFront: lerpVec(a.handFront, b.handFront, t),
  handBack: lerpVec(a.handBack, b.handBack, t),
  footFront: lerpVec(a.footFront, b.footFront, t),
  footBack: lerpVec(a.footBack, b.footBack, t),
  eyes: t < 0.5 ? a.eyes : b.eyes,
  mouth: t < 0.5 ? a.mouth : b.mouth,
  orb: lerp(a.orb, b.orb, t),
  beam: lerp(a.beam, b.beam, t),
  streak: lerp(a.streak, b.streak, t),
})

const TAU = Math.PI * 2

/** Poses for one animation: one entry per sheet frame. */
const ANIMATION_POSES: Record<SpriteAnimationName, { frames: number; pose: (index: number, count: number) => FrogPose }> = {
  idle: {
    frames: 6,
    pose: (index, count) => {
      const bob = Math.sin((index / count) * TAU)
      return pose({
        hip: [0, 0.88 + 0.03 * bob],
        handFront: [0.46, 1.55 + 0.025 * bob],
        handBack: [0.22, 1.45 + 0.03 * bob],
      })
    },
  },
  walk: {
    frames: 8,
    pose: (index, count) => {
      const phase = (index / count) * TAU
      return pose({
        hip: [0.02, 0.87 + 0.04 * Math.abs(Math.cos(phase))],
        lean: 0.14,
        footFront: [0.04 + 0.34 * Math.sin(phase), Math.max(0, 0.14 * Math.cos(phase))],
        footBack: [-0.04 - 0.34 * Math.sin(phase), Math.max(0, -0.14 * Math.cos(phase))],
        handFront: [0.46 - 0.06 * Math.sin(phase), 1.52],
        handBack: [0.2 + 0.06 * Math.sin(phase), 1.44],
      })
    },
  },
  dash: {
    frames: 5,
    pose: (index) => {
      const dash = pose({
        hip: [0.12, 0.76],
        lean: 0.55,
        headTilt: 0.15,
        handFront: [0.72, 1.18],
        handBack: [-0.42, 1.08],
        footFront: [0.6, 0.06],
        footBack: [-0.72, 0.2],
        mouth: 'grit',
        streak: 1,
      })
      return blend(STANCE, dash, [0.45, 1, 1, 0.85, 0.35][index])
    },
  },
  jump: {
    frames: 6,
    pose: (index) =>
      [
        pose({ hip: [0, 0.62], lean: 0.25, footFront: [0.36, 0], footBack: [-0.36, 0], handFront: [0.5, 1.2], handBack: [0.2, 1.12] }),
        pose({ hip: [0, 0.98], lean: 0.05, footFront: [0.12, -0.02], footBack: [-0.16, 0], handFront: [0.4, 1.95], handBack: [0.15, 1.85] }),
        pose({ hip: [0, 0.95], lean: 0.2, footFront: [0.34, 0.42], footBack: [-0.12, 0.38], handFront: [0.44, 1.6], handBack: [0.18, 1.5] }),
        pose({ hip: [0, 0.95], lean: 0.25, footFront: [0.36, 0.48], footBack: [-0.1, 0.42], handFront: [0.46, 1.58], handBack: [0.2, 1.48] }),
        pose({ hip: [0, 0.95], lean: 0.12, footFront: [0.24, 0.12], footBack: [-0.22, 0.1], handFront: [0.5, 1.68], handBack: [0.1, 1.62] }),
        pose({ hip: [0, 0.8], lean: 0.15, footFront: [0.34, 0], footBack: [-0.34, 0], handFront: [0.5, 1.45], handBack: [0.2, 1.38] }),
      ][index],
  },
  block: {
    frames: 4,
    pose: (index) =>
      pose({
        hip: [-0.04, 0.8 + (index % 2) * 0.015],
        lean: -0.04,
        headTilt: 0.12,
        handFront: [0.42, 1.78],
        handBack: [0.36, 1.6],
        footFront: [0.3, 0],
        footBack: [-0.4, 0],
        eyes: 'angry',
        mouth: 'grit',
      }),
  },
  lightPunch: {
    frames: 6,
    pose: (index) => {
      const jab = pose({ hip: [0.06, 0.88], lean: 0.2, handFront: [1.08, 1.62], handBack: [0.24, 1.5], mouth: 'grit', streak: 0.6 })
      return blend(STANCE, jab, [0, 0.45, 1, 1, 0.5, 0.15][index])
    },
  },
  heavyPunch: {
    frames: 7,
    pose: (index) => {
      const windUp = pose({ hip: [-0.06, 0.86], lean: -0.12, handFront: [0.08, 1.48], handBack: [0.3, 1.58], eyes: 'angry', mouth: 'grit' })
      const strike = pose({
        hip: [0.2, 0.84],
        lean: 0.42,
        headTilt: 0.1,
        handFront: [1.2, 1.56],
        handBack: [0.0, 1.36],
        footFront: [0.5, 0],
        footBack: [-0.42, 0.04],
        eyes: 'angry',
        mouth: 'open',
        streak: 1,
      })
      return [
        STANCE,
        blend(STANCE, windUp, 0.7),
        windUp,
        strike,
        strike,
        blend(strike, STANCE, 0.5),
        blend(strike, STANCE, 0.85),
      ][index]
    },
  },
  kick: {
    frames: 7,
    pose: (index) => {
      const chamber = pose({ hip: [-0.04, 0.92], lean: -0.1, footFront: [0.32, 0.58], footBack: [-0.24, 0], handFront: [0.4, 1.62], handBack: [0.08, 1.52], mouth: 'grit' })
      const kick = pose({
        hip: [-0.12, 0.94],
        lean: -0.28,
        footFront: [1.12, 1.0],
        footBack: [-0.26, 0],
        handFront: [0.3, 1.66],
        handBack: [-0.3, 1.48],
        eyes: 'angry',
        mouth: 'open',
        streak: 1,
      })
      return [STANCE, blend(STANCE, chamber, 0.6), chamber, kick, kick, chamber, blend(chamber, STANCE, 0.7)][index]
    },
  },
  special: {
    frames: 8,
    pose: (index) => {
      const charge = (orb: number) =>
        pose({ hip: [-0.06, 0.74], lean: 0.02, handFront: [0.36, 1.26], handBack: [0.24, 1.18], footFront: [0.38, 0], footBack: [-0.42, 0], eyes: 'angry', mouth: 'grit', orb })
      const thrust = (beam: number) =>
        pose({
          hip: [0.16, 0.8],
          lean: 0.32,
          handFront: [1.02, 1.46],
          handBack: [0.94, 1.34],
          footFront: [0.52, 0],
          footBack: [-0.5, 0],
          eyes: 'angry',
          mouth: 'open',
          beam,
        })
      return [
        blend(STANCE, charge(0.06), 0.5),
        charge(0.12),
        charge(0.19),
        charge(0.26),
        thrust(1.25),
        thrust(1.0),
        blend(thrust(0.25), STANCE, 0.4),
        blend(thrust(0), STANCE, 0.8),
      ][index]
    },
  },
  hit: {
    frames: 3,
    pose: (index) => {
      const reel = pose({
        hip: [-0.16, 0.86],
        lean: -0.38,
        headTilt: -0.35,
        handFront: [0.22, 1.84],
        handBack: [-0.5, 1.7],
        footFront: [0.36, 0.04],
        footBack: [-0.36, 0],
        eyes: 'closed',
        mouth: 'open',
      })
      return blend(STANCE, reel, [0.75, 1, 0.8][index])
    },
  },
  knockdown: { frames: 6, pose: (index) => fallPose(index, 'closed') },
  ko: { frames: 6, pose: (index) => fallPose(index, 'x') },
  victory: {
    frames: 6,
    pose: (index, count) => {
      const pump = Math.sin((index / count) * TAU)
      return pose({
        hip: [0, 0.9 + 0.05 * Math.abs(pump)],
        lean: -0.04,
        headTilt: -0.12,
        handFront: [0.36, 2.28 + 0.12 * pump],
        handBack: [-0.3, 2.22 - 0.12 * pump],
        footFront: [0.26, 0],
        footBack: [-0.26, 0],
        mouth: 'open',
      })
    },
  },
}

function fallPose(index: number, eyes: Eyes): FrogPose {
  const reel = pose({ hip: [-0.18, 0.84], lean: -0.45, headTilt: -0.4, handFront: [0.2, 1.86], handBack: [-0.55, 1.72], eyes, mouth: 'open' })
  const sitting = pose({
    hip: [-0.32, 0.36],
    lean: -0.85,
    headTilt: -0.3,
    handFront: [0.0, 1.2],
    handBack: [-0.9, 0.9],
    footFront: [0.45, 0.32],
    footBack: [0.2, 0.12],
    eyes,
    mouth: 'open',
  })
  const lying = pose({
    hip: [-0.2, 0.24],
    lean: -1.5,
    headTilt: -0.1,
    handFront: [-0.6, 0.62],
    handBack: [-1.1, 0.28],
    footFront: [0.72, 0.16],
    footBack: [0.56, 0.08],
    eyes,
    mouth: eyes === 'x' ? 'open' : 'flat',
  })
  return [reel, blend(reel, sitting, 0.5), sitting, blend(sitting, lying, 0.55), lying, lying][index]
}

// ---------------------------------------------------------------------------------------
// Drawing

const FRAME_WIDTH = 420
const FRAME_HEIGHT = 340
const ORIGIN_X = 170
const BASELINE = 318
const UNIT = 108

const COLORS = {
  outline: '#11200f',
  skin: '#5fc24a',
  skinShade: '#3c8d34',
  skinLight: '#9be36d',
  belly: '#efe7a4',
  shorts: '#6b3fc0',
  shortsShade: '#4a2a88',
  stripe: '#ffd447',
  glove: '#e8473a',
  gloveShade: '#a82a22',
  gloveLight: '#ff9a7c',
  headband: '#ffd447',
  eyeWhite: '#ffbf2e',
  spot: '#2f6e2a',
  pupil: '#141414',
  mouth: '#7a1f2a',
  energy: '#7dffb2',
  energyCore: '#f4fff8',
}

type Painter = {
  context: CanvasRenderingContext2D
  ox: number
}

const toPx = (painter: Painter, [x, y]: Vec): Vec => [painter.ox + x * UNIT, BASELINE - y * UNIT]

const rotate = ([x, y]: Vec, angle: number): Vec => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
]
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]]

/** Two-bone IK: the middle joint for a limb from `root` reaching `target`. */
const solveJoint = (root: Vec, target: Vec, upper: number, lower: number, bendForward: boolean): Vec => {
  const dx = target[0] - root[0]
  const dy = target[1] - root[1]
  const distance = Math.min(upper + lower - 1e-4, Math.max(Math.abs(upper - lower) + 1e-4, Math.hypot(dx, dy)))
  const base = Math.atan2(dy, dx)
  const bend = Math.acos((upper * upper + distance * distance - lower * lower) / (2 * upper * distance))
  const a: Vec = add(root, [Math.cos(base + bend) * upper, Math.sin(base + bend) * upper])
  const b: Vec = add(root, [Math.cos(base - bend) * upper, Math.sin(base - bend) * upper])
  return bendForward ? (a[0] > b[0] ? a : b) : a[1] < b[1] ? a : b
}

const limb = (painter: Painter, points: Vec[], width: number, color: string) => {
  const { context } = painter
  const px = points.map((point) => toPx(painter, point))
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(px[0][0], px[0][1])
  for (const point of px.slice(1)) context.lineTo(point[0], point[1])
  context.strokeStyle = COLORS.outline
  context.lineWidth = width * UNIT + 7
  context.stroke()
  context.strokeStyle = color
  context.lineWidth = width * UNIT
  context.stroke()
}

const ellipse = (
  painter: Painter,
  centre: Vec,
  rx: number,
  ry: number,
  angle: number,
  fill: string,
  outline = true,
) => {
  const { context } = painter
  const [x, y] = toPx(painter, centre)
  context.beginPath()
  context.ellipse(x, y, rx * UNIT, ry * UNIT, -angle, 0, TAU)
  context.fillStyle = fill
  context.fill()
  if (outline) {
    context.strokeStyle = COLORS.outline
    context.lineWidth = 3.5
    context.stroke()
  }
}

const drawFoot = (painter: Painter, ankle: Vec, knee: Vec) => {
  // Webbed flipper pointing forward, tilted a little with the shin.
  const shinAngle = Math.atan2(ankle[1] - knee[1], ankle[0] - knee[0]) + Math.PI / 2
  const tilt = Math.max(-0.5, Math.min(0.5, shinAngle * 0.4))
  ellipse(painter, add(ankle, rotate([0.14, 0.02], tilt)), 0.22, 0.075, tilt, COLORS.skinShade)
  ellipse(painter, add(ankle, rotate([0.17, 0.04], tilt)), 0.15, 0.035, tilt, COLORS.skin, false)
}

const drawLeg = (painter: Painter, hip: Vec, foot: Vec, color: string) => {
  const ankle = add(foot, [0, 0.07])
  const knee = solveJoint(hip, ankle, 0.5, 0.47, true)
  limb(painter, [hip, knee], 0.2, color)
  limb(painter, [knee, ankle], 0.16, color)
  drawFoot(painter, ankle, knee)
}

const drawGlove = (painter: Painter, hand: Vec, elbow: Vec, front: boolean) => {
  const angle = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0])
  ellipse(painter, hand, 0.17, 0.15, angle, front ? COLORS.glove : COLORS.gloveShade)
  ellipse(painter, add(hand, rotate([-0.02, 0.06], angle)), 0.07, 0.04, angle, COLORS.gloveLight, false)
  // Cuff
  const cuff = add(hand, rotate([-0.14, 0], angle))
  ellipse(painter, cuff, 0.05, 0.11, angle, '#f4f1e4')
}

const drawArm = (painter: Painter, shoulder: Vec, hand: Vec, front: boolean) => {
  const elbow = solveJoint(shoulder, hand, 0.37, 0.35, false)
  const color = front ? COLORS.skin : COLORS.skinShade
  limb(painter, [shoulder, elbow], 0.14, color)
  limb(painter, [elbow, hand], 0.13, color)
  drawGlove(painter, hand, elbow, front)
}

const drawEye = (painter: Painter, centre: Vec, eyes: Eyes, tilt: number) => {
  ellipse(painter, centre, 0.13, 0.13, 0, COLORS.skin)
  const { context } = painter
  const [x, y] = toPx(painter, centre)
  const r = 0.09 * UNIT
  if (eyes === 'x') {
    context.strokeStyle = COLORS.pupil
    context.lineWidth = 4
    context.beginPath()
    context.moveTo(x - r * 0.7, y - r * 0.7)
    context.lineTo(x + r * 0.7, y + r * 0.7)
    context.moveTo(x + r * 0.7, y - r * 0.7)
    context.lineTo(x - r * 0.7, y + r * 0.7)
    context.stroke()
    return
  }
  if (eyes === 'closed') {
    context.strokeStyle = COLORS.outline
    context.lineWidth = 4
    context.beginPath()
    context.arc(x, y + 2, r * 0.75, Math.PI * 1.1, Math.PI * 1.9)
    context.stroke()
    return
  }
  // Amber iris with a horizontal slit pupil, like a real tree frog.
  ellipse(painter, centre, 0.095, 0.095, 0, COLORS.eyeWhite, false)
  ellipse(painter, add(centre, rotate([0.03, 0.0], tilt)), 0.075, 0.03, tilt, COLORS.pupil, false)
  ellipse(painter, add(centre, [0.04, 0.045]), 0.02, 0.02, 0, '#ffffff', false)
  if (eyes === 'angry') {
    context.strokeStyle = COLORS.outline
    context.lineWidth = 5
    context.beginPath()
    context.moveTo(x - r, y - r * 0.9)
    context.lineTo(x + r, y - r * 0.35)
    context.stroke()
  }
}

const drawHead = (painter: Painter, centre: Vec, angle: number, current: FrogPose) => {
  const local = (point: Vec) => add(centre, rotate(point, angle))
  // Back eye sits behind the head, front eye in front of it.
  drawEye(painter, local([-0.14, 0.25]), current.eyes, angle)
  ellipse(painter, centre, 0.42, 0.29, angle, COLORS.skin)
  ellipse(painter, local([0.1, -0.17]), 0.2, 0.07, angle, COLORS.belly, false)
  ellipse(painter, local([0.12, 0.12]), 0.16, 0.07, angle, COLORS.skinLight, false)
  // Toad spots across the crown.
  for (const [sx, sy, sr] of [
    [-0.22, 0.04, 0.05],
    [-0.08, 0.17, 0.035],
    [-0.3, -0.1, 0.04],
  ] as const) {
    ellipse(painter, local([sx, sy]), sr, sr * 0.8, angle, COLORS.spot, false)
  }
  // Headband with knot trailing behind.
  const { context } = painter
  const bandStart = toPx(painter, local([-0.4, 0.08]))
  const bandEnd = toPx(painter, local([0.34, 0.15]))
  context.strokeStyle = COLORS.outline
  context.lineWidth = 0.1 * UNIT + 6
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(bandStart[0], bandStart[1])
  context.lineTo(bandEnd[0], bandEnd[1])
  context.stroke()
  context.strokeStyle = COLORS.headband
  context.lineWidth = 0.1 * UNIT
  context.stroke()
  limb(painter, [local([-0.4, 0.08]), local([-0.62, 0.0]), local([-0.7, -0.12])], 0.06, COLORS.headband)
  drawEye(painter, local([0.16, 0.27]), current.eyes, angle)

  // Mouth: a wide frog grin along the jaw.
  const mouthLeft = toPx(painter, local([-0.08, -0.06]))
  const mouthRight = toPx(painter, local([0.38, -0.02]))
  context.lineCap = 'round'
  context.strokeStyle = COLORS.outline
  context.lineWidth = 4
  context.beginPath()
  if (current.mouth === 'open') {
    const low = toPx(painter, local([0.16, -0.2]))
    context.moveTo(mouthLeft[0], mouthLeft[1])
    context.quadraticCurveTo(low[0], low[1] + 12, mouthRight[0], mouthRight[1])
    context.closePath()
    context.fillStyle = COLORS.mouth
    context.fill()
    context.stroke()
  } else if (current.mouth === 'grit') {
    context.moveTo(mouthLeft[0], mouthLeft[1])
    context.lineTo(mouthRight[0], mouthRight[1])
    context.stroke()
    context.strokeStyle = '#ffffff'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(mouthLeft[0] + 8, mouthLeft[1] - 1)
    context.lineTo(mouthRight[0] - 6, mouthRight[1] - 1)
    context.stroke()
  } else {
    const curve = current.mouth === 'grin' ? 10 : 2
    const mid = toPx(painter, local([0.15, -0.08]))
    context.moveTo(mouthLeft[0], mouthLeft[1])
    context.quadraticCurveTo(mid[0], mid[1] + curve, mouthRight[0], mouthRight[1])
    context.stroke()
  }
}

const drawTorso = (painter: Painter, hip: Vec, neck: Vec, lean: number) => {
  const middle: Vec = [(hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2]
  const angle = Math.PI / 2 - lean
  ellipse(painter, middle, 0.46, 0.33, angle, COLORS.skin)
  ellipse(painter, add(middle, rotate([0.08, -0.02], -lean)), 0.32, 0.2, angle, COLORS.belly, false)
  for (const [sx, sy, sr] of [
    [-0.2, 0.18, 0.05],
    [-0.24, -0.06, 0.04],
  ] as const) {
    ellipse(painter, add(middle, rotate([sx, sy], -lean)), sr, sr * 0.8, -lean, COLORS.spot, false)
  }
  // Shorts with a waistband stripe.
  const shorts = add(hip, rotate([0, 0.06], -lean))
  ellipse(painter, shorts, 0.3, 0.2, -lean, COLORS.shorts)
  ellipse(painter, add(shorts, rotate([0, -0.06], -lean)), 0.22, 0.08, -lean, COLORS.shortsShade, false)
  const band = add(hip, rotate([0, 0.2], -lean))
  ellipse(painter, band, 0.29, 0.045, -lean, COLORS.stripe)
}

const drawEnergy = (painter: Painter, current: FrogPose) => {
  const { context } = painter
  if (current.orb > 0) {
    const centre = toPx(painter, [(current.handFront[0] + current.handBack[0]) / 2 + 0.12, (current.handFront[1] + current.handBack[1]) / 2])
    const radius = current.orb * UNIT
    const glow = context.createRadialGradient(centre[0], centre[1], 0, centre[0], centre[1], radius * 2.2)
    glow.addColorStop(0, COLORS.energyCore)
    glow.addColorStop(0.35, COLORS.energy)
    glow.addColorStop(1, 'rgba(125, 255, 178, 0)')
    context.fillStyle = glow
    context.beginPath()
    context.arc(centre[0], centre[1], radius * 2.2, 0, TAU)
    context.fill()
    context.strokeStyle = 'rgba(244, 255, 248, 0.9)'
    context.lineWidth = 2.5
    for (let spark = 0; spark < 6; spark += 1) {
      const angle = (spark / 6) * TAU + current.orb * 9
      context.beginPath()
      context.moveTo(centre[0] + Math.cos(angle) * radius * 1.1, centre[1] + Math.sin(angle) * radius * 1.1)
      context.lineTo(centre[0] + Math.cos(angle) * radius * 1.9, centre[1] + Math.sin(angle) * radius * 1.9)
      context.stroke()
    }
  }
  if (current.beam > 0) {
    const start = toPx(painter, add(current.handFront, [0.12, -0.04]))
    const length = current.beam * UNIT
    const height = 0.32 * UNIT * Math.min(1, current.beam)
    const beam = context.createLinearGradient(start[0], 0, start[0] + length, 0)
    beam.addColorStop(0, 'rgba(244, 255, 248, 1)')
    beam.addColorStop(0.6, 'rgba(125, 255, 178, 0.9)')
    beam.addColorStop(1, 'rgba(125, 255, 178, 0)')
    context.fillStyle = beam
    context.beginPath()
    context.ellipse(start[0] + length / 2, start[1], length / 2, height, 0, 0, TAU)
    context.fill()
    context.fillStyle = 'rgba(255, 255, 255, 0.95)'
    context.beginPath()
    context.ellipse(start[0] + length * 0.38, start[1], length * 0.36, height * 0.34, 0, 0, TAU)
    context.fill()
    // Lily-pad rings around the blast.
    context.strokeStyle = 'rgba(125, 255, 178, 0.85)'
    context.lineWidth = 4
    for (const ring of [0.3, 0.62]) {
      context.beginPath()
      context.ellipse(start[0] + length * ring, start[1], 9, height * 1.25, 0, 0, TAU)
      context.stroke()
    }
  }
}

const drawStreaks = (painter: Painter, current: FrogPose) => {
  if (current.streak <= 0) return
  const { context } = painter
  context.strokeStyle = `rgba(255, 255, 255, ${0.55 * current.streak})`
  context.lineWidth = 3
  context.lineCap = 'round'
  for (const [offset, length] of [
    [0.1, 0.5],
    [-0.06, 0.36],
    [0.22, 0.3],
  ]) {
    const from = toPx(painter, add(current.handFront, [-0.25, offset]))
    context.beginPath()
    context.moveTo(from[0], from[1])
    context.lineTo(from[0] - length * UNIT, from[1])
    context.stroke()
  }
}

export const drawFrogPose = (context: CanvasRenderingContext2D, ox: number, current: FrogPose) => {
  const painter: Painter = { context, ox }
  const neck = add(current.hip, rotate([0, 0.72], -current.lean))
  const shoulderFront = add(neck, rotate([0.06, -0.14], -current.lean))
  const shoulderBack = add(neck, rotate([-0.1, -0.12], -current.lean))
  const headCentre = add(neck, rotate([0.1, 0.3], -current.lean - current.headTilt))
  const hipFront = add(current.hip, rotate([0.08, 0], -current.lean))
  const hipBack = add(current.hip, rotate([-0.08, 0], -current.lean))

  drawStreaks(painter, current)
  drawArm(painter, shoulderBack, current.handBack, false)
  drawLeg(painter, hipBack, current.footBack, COLORS.skinShade)
  drawTorso(painter, current.hip, neck, current.lean)
  drawLeg(painter, hipFront, current.footFront, COLORS.skin)
  drawHead(painter, headCentre, -current.lean - current.headTilt, current)
  drawArm(painter, shoulderFront, current.handFront, true)
  drawEnergy(painter, current)
}

// ---------------------------------------------------------------------------------------
// Sheets

export const proceduralFrameCount = (animation: SpriteAnimationName) => ANIMATION_POSES[animation].frames

export const proceduralSheetPath = (fighterId: string, animation: SpriteAnimationName) =>
  `${PROCEDURAL_PREFIX}${fighterId}/${animation}`

/** Measures each frame's drawn bounds and foot position, like the PNG metrics script. */
const measureSheet = (context: CanvasRenderingContext2D, frames: number): SpriteSheetMetrics => {
  const width = FRAME_WIDTH * frames
  const data = context.getImageData(0, 0, width, FRAME_HEIGHT).data
  const opaque = (x: number, y: number) => data[(y * width + x) * 4 + 3] > 40
  const measured: [number, number, number, number, number][] = []
  for (let frame = 0; frame < frames; frame += 1) {
    const x0 = frame * FRAME_WIDTH
    const x1 = x0 + FRAME_WIDTH
    let left = x1
    let right = x0
    let top = FRAME_HEIGHT
    let bottom = 0
    for (let y = 0; y < FRAME_HEIGHT; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if (!opaque(x, y)) continue
        if (x < left) left = x
        if (x + 1 > right) right = x + 1
        if (y < top) top = y
        if (y + 1 > bottom) bottom = y + 1
      }
    }
    if (right <= left) {
      measured.push([x0, x1, 0, FRAME_HEIGHT, x0 + ORIGIN_X])
      continue
    }
    const band = Math.max(4, Math.round((bottom - top) * 0.08))
    let sum = 0
    let count = 0
    for (let y = bottom - band; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        if (opaque(x, y)) {
          sum += x
          count += 1
        }
      }
    }
    measured.push([left, right, top, bottom, count ? Math.round(sum / count) : x0 + ORIGIN_X])
  }
  return { width, height: FRAME_HEIGHT, frameCount: frames, frames: measured }
}

/** Draws one animation's sprite sheet and returns it with its measured metrics. */
export const createProceduralSheet = (animation: SpriteAnimationName) => {
  const { frames, pose: poseFor } = ANIMATION_POSES[animation]
  const canvas = document.createElement('canvas')
  canvas.width = FRAME_WIDTH * frames
  canvas.height = FRAME_HEIGHT
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas 2D is not available')
  for (let frame = 0; frame < frames; frame += 1) {
    drawFrogPose(context, frame * FRAME_WIDTH + ORIGIN_X, poseFor(frame, frames))
  }
  return { canvas, metrics: measureSheet(context, frames) }
}

/** A head-and-shoulders portrait for the character select screen. */
export const createProceduralPortrait = () => {
  // Draw a full pose at sheet scale, then crop and enlarge the head and shoulders.
  const source = document.createElement('canvas')
  source.width = FRAME_WIDTH
  source.height = FRAME_HEIGHT
  const sourceContext = source.getContext('2d')
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 360
  const context = canvas.getContext('2d')
  if (!sourceContext || !context) return ''
  drawFrogPose(
    sourceContext,
    ORIGIN_X,
    pose({ hip: [0, 0.9], lean: 0.05, handFront: [0.5, 1.5], handBack: [0.3, 1.42], eyes: 'angry', mouth: 'grin' }),
  )
  const left = ORIGIN_X - 0.8 * UNIT
  const top = BASELINE - 2.6 * UNIT
  const size = 1.95 * UNIT
  context.drawImage(source, left, top, size, size, 0, 0, 360, 360)
  return canvas.toDataURL('image/png')
}
