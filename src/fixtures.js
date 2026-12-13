import * as T from 'three'
import { machines, fanY } from './building.js'

// Positions in metres. The visible lamp, its light, and the light volume all
// use the same coordinates. Power is the on-axis intensity in scene units.
export const circuits = [
  { key: 'sodium', label: 'Sodium lanterns', color: '#ff962e' },
  { key: 'work', label: 'Work lights', color: '#63dbff' },
  { key: 'signal', label: 'Signal lamps', color: '#ff3034' },
]

export const lampDefaults = Object.fromEntries(
  circuits.flatMap(({ key, color }) => [
    [key, 1],
    [key + 'Color', color],
  ]),
)

const down = [0, -1, 0]
const pendants = [
  [-3.45, 5.65, 7.5],
  [2, 6.12, 2.5],
  [-3.45, 5.15, -2.5],
  [2, 6.36, -7.5],
  [-3.45, 5.8, -12.5],
  [2, 6.65, 12.5],
]
export function pendantHeight(x, z, fallback) {
  const pos = pendants.find((p) => p[0] === x && p[2] === z)
  return pos ? pos[1] + 0.17 : fallback
}
const casings = [
  [-6.88, 2.72, 2.5],
  [-6.88, 2.92, -7.5],
  [-6.88, 2.78, 12.5],
  [4.23, 3.04, 7.5],
]
const strips = machines.map((z) => [4.37, 3.21, Math.min(16.46, z + 2.55)])
const tubeHalfLength = 0.77
const signals = [
  [4.29, 4.14, -2.5],
  [4.29, 4.14, 12.5],
  [-3.72, 2.85, -17.07],
  [3.72, 2.85, -17.07],
  [0, 5.26, 16.91],
]
const floorLamp = [-1.09, 0.39, 7.94]
const arcLights = [
  [-7.51, 4.63, 7.5],
  [-7.51, 4.63, -12.5],
]
const flood = [0, fanY, -19.67]
const spot = (channel, position, power, range, axis, angle, softness = 0.27) => ({
  channel,
  position,
  power,
  range,
  axis,
  angle,
  softness,
})
const omni = (channel, position, power, range) => ({ channel, position, power, range })
export const lamps = [
  ...pendants.map((p, i) => spot(0, p, i % 2 ? 46 : 61, 10.6, down, 36, 0.33)),
  ...strips.map((p) => ({
    ...spot(1, p, 17, 7.3, [-0.76, -0.85, -0.54], 65, 0.5),
    tubeHalfLength,
  })),
  ...casings.map(([x, y, z]) => spot(0, [x, y, z], 8.6, 5.7, [x < 0 ? 0.29 : -0.32, -1, 0], 70, 0.6)),
  ...arcLights.map((p) => spot(1, p, 13, 7.9, [0.81, -1, 0.12], 54, 0.48)),
  spot(1, flood, 330, 13.8, [0, 0, 1], 57, 0.25),
  ...signals.map((p) => omni(2, p, 3.15, 4.1)),
  omni(0, floorLamp, 1.58, 3.5),
  ...casings.map((p) => omni(0, p, 0.89, 2.83)),
]

export function fixtures(w, mats) {
  const { box, pipe, hoop, part, block } = w
  const olive = 0x516058
  const steel = 0x978776
  for (const { key } of circuits) {
    if (!mats) continue
    const glass = new T.MeshBasicMaterial({ color: 0x302a21 })
    // Hot core fading to coloured glass around the silhouette.
    glass.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 bulbNormal,bulbEye;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
          #include <project_vertex>
          bulbNormal=normalMatrix*normal;
          bulbEye=-mvPosition.xyz;`,
        )
      shader.fragmentShader =
        'varying vec3 bulbNormal,bulbEye;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          float facing=max(0.,dot(normalize(bulbNormal),normalize(bulbEye)));
          outgoingLight*=.044+.956*smoothstep(.04,.93,facing);
          #include <opaque_fragment>`,
        )
    }
    mats[key] = glass
  }
  // Heat-resistant glass with a rolled rim and a wire guard.
  function cage(key, [x, y, z], r, h) {
    const bulb = new T.CapsuleGeometry(0.74 * r, h - 1.42 * r, 4, 18)
    part(key, bulb.translate(x, y, z))
    for (const s of [-1, 1]) {
      pipe('iron', [x, y + s * h * 0.49, z], [x, y + s * h * 0.59, z], 1.09 * r, steel, 20)
      hoop('machined', [x, y + s * h * 0.43, z], r, 0.012, 'y', steel, 18)
    }
    hoop('iron', [x, y, z], r, 0.009, 'y')
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        xx = x + r * Math.cos(a),
        zz = z + r * Math.sin(a)
      pipe('iron', [xx, y - h * 0.51, zz], [xx, y + h * 0.51, zz], 0.009, steel, 5)
    }
  }
  for (const [x, y, z] of pendants) {
    part('sodium', new T.SphereGeometry(0.263, 24, 12).scale(1, 0.79, 1).translate(x, y + 0.059, z))
    hoop('iron', [x, y - 0.025, z], 0.26, 0.012, 'y', steel)
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * i) / 4
      part(
        'iron',
        new T.TorusGeometry(0.292, 0.008, 5, 14, Math.PI)
          .scale(1, 0.84, 1)
          .rotateX(Math.PI)
          .rotateY(a)
          .translate(x, y + 0.08, z),
      )
    }
  }
  for (const p of casings) {
    const [x, y, z] = p
    const base = x < 0 ? -7.38 : 4.79
    box('iron', base, y + 0.29, z, 0.12, 0.43, 0.26)
    pipe('iron', [base, y + 0.44, z], [x, y + 0.44, z], 0.043)
    pipe('iron', [x, y + 0.26, z], [x, y + 0.44, z], 0.061)
    pipe('enamel', [x, y + 0.24, z], [x, y + 0.36, z], 0.296, olive, 24, 0.102)
    cage('sodium', p, 0.158, 0.48)
  }
  // Industrial twin fluorescent strips underneath the service gallery.
  for (const [x, y, z] of strips) {
    box('iron', x + 0.19, y + 0.165, z, 0.96, 0.092, 1.73)
    for (const side of [-1, 1]) {
      const xx = x + side * 0.092
      box('iron', x, y + 0.085, z + side * 0.806, 0.39, 0.2, 0.08)
      pipe('work', [xx, y, z - tubeHalfLength], [xx, y, z + tubeHalfLength], 0.042, undefined, 12)
      for (const s of [-1, 1]) pipe('machined', [xx, y, z + s * 0.73], [xx, y, z + s * 0.78], 0.052, steel)
    }
  }
  for (const p of arcLights) {
    const [x, y, z] = p
    pipe('iron', [-8.23, y + 0.32, z], [x, y + 0.32, z], 0.039)
    pipe('enamel', [x, y + 0.17, z], [x, y + 0.36, z], 0.266, olive, 16, 0.129)
    cage('work', p, 0.12, 0.34)
  }
  for (const p of signals) {
    const [x, y, z] = p
    if (x === 4.29) pipe('iron', [4.79, y - 0.24, z], [x, y - 0.24, z], 0.043)
    else pipe('iron', [x, y - 0.24, z], [x, y - 0.24, Math.sign(z) * 17.5], 0.043)
    pipe('iron', [x, y - 0.26, z], [x, y - 0.12, z], 0.137)
    cage('signal', p, 0.119, 0.265)
  }
  const [x, y, z] = floorLamp
  cage('sodium', floorLamp, 0.14, 0.45)
  pipe('iron', [x, 0.025, z], [x, 0.16, z], 0.23, olive, 18, 0.157)
  hoop('yellow', [x, y + 0.21, z], 0.204, 0.019, 'z')
  block(x, z, 0.44, 0.44)
}
