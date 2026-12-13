import * as T from 'three'
import { workshop } from '../fabrication.js'
import { mouth, bed } from '../chasm.js'
import { rng } from '../building.js'

export const telephone = new T.Vector3(-0.55, 1.48, 11)
export const breakers = new T.Vector3(0, 1.36, -16.38)
export const bells = [new T.Vector3(-1.83, bed + 1.55, -5.8), new T.Vector3(1.38, bed + 1.55, -11.9)]
export const otherEnd = new T.Vector3(0, 1.48, -14.9)

const brass = 0xffc674
const oak = 0x984f2b
const ink = 0x251e19
const tau = Math.PI * 2
function turn(w, type, points, color, x, y, z, tilt = 0, segments = 48) {
  const shape = new T.LatheGeometry(
    points.map(([r, h]) => new T.Vector2(r, h)),
    segments,
  )
  w.part(type, shape.rotateX(tilt).translate(x, y, z), color)
}
// Weathered enamel signs. The printing is permanent, even when the circuit fails.
function plate(root, y, z, width, height, label, size = 0.6) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = Math.round((canvas.width * height) / width)
  const c = canvas.getContext('2d')
  const h = canvas.height
  c.fillStyle = '#171d19'
  c.fillRect(0, 0, 768, h)
  c.strokeStyle = c.fillStyle = '#ebd7aa'
  c.lineWidth = 3
  c.strokeRect(9, 9, 750, h - 18)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'bold ' + Math.floor(h * size) + 'px Georgia, serif'
  c.fillText(label, 384, h * 0.535, 689)
  for (const x of [25, 743]) {
    c.beginPath()
    c.arc(x, h / 2, 6, 0, tau)
    c.fill()
  }
  const random = rng(33)
  for (let i = 0; i < h * 7; i++) {
    c.fillStyle = random() > 0.5 ? '#bc7e4c40' : '#120c0688'
    c.fillRect(random() * 768, random() * h, random() * 10, random() * 4)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshStandardMaterial({ map, roughness: 0.47, emissive: 0x28221c, emissiveMap: map }),
  )
  mesh.position.set(0, y, z)
  root.add(mesh)
}

function lens(parent, x, y, z, r) {
  const m = new T.MeshBasicMaterial()
  const glass = new T.Mesh(new T.SphereGeometry(r, 20, 12), m)
  glass.position.set(x, y, z)
  parent.add(glass)
  return m.color
}

function magneto(mats) {
  const root = new T.Group()
  const w = workshop(root, mats)
  const { box, pipe, hoop, wire, part } = w
  const horn = (x, y, z, profile, color) => turn(w, 'metal', profile, color, x, y, z, Math.PI * 0.575)
  // Cast foot, fluted iron stem, an oak cabinet with a moulded lip.
  turn(
    w,
    'iron',
    [
      [0.36, 0],
      [0.36, 0.06],
      [0.32, 0.08],
      [0.31, 0.11],
      [0.16, 0.145],
      [0.13, 0.24],
      [0.107, 0.25],
      [0.088, 0.98],
      [0.21, 1.02],
      [0, 1.02],
    ],
    0x907660,
    0,
    0,
    0,
  )
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16,
      x = 0.094 * Math.cos(a),
      z = 0.094 * Math.sin(a)
    pipe('iron', [x, 0.25, z], [x, 0.96, z], 0.013, 0xb6a287, 6)
  }
  for (const y of [0.22, 0.26, 0.88, 0.92]) hoop('machined', [0, y, 0], 0.115, 0.012, 'y', brass)
  box('timber', 0, 1.46, 0, 0.61, 0.98, 0.17, oak)
  box('timber', 0, 1.46, 0.092, 0.524, 0.91, 0.11, 0xd18c58)
  box('timber', 0, 1.46, 0.153, 0.49, 0.87, 0.02, 0xc8804c)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      box(
        'timber',
        0,
        1.46 + s * (0.493 + 0.022 * i),
        0,
        0.64 + 0.045 * i,
        0.024,
        0.274 + i * 0.03,
        i === 1 ? oak : 0xbc764e,
      )
    box('machined', s * 0.247, 1.46, 0.145, 0.009, 0.89, 0.013, brass)
    for (const y of [1.052, 1.867])
      pipe('machined', [s * 0.219, y, 0.162], [s * 0.219, y, 0.176], 0.012, brass, 8)
    const x = s * 0.112
    turn(
      w,
      'machined',
      [
        [0.094, 0],
        [0.096, 0.022],
        [0.093, 0.049],
        [0.078, 0.081],
        [0.06, 0.092],
        [0.038, 0.098],
        [0, 0.099],
      ],
      brass,
      x,
      1.763,
      0.184,
      Math.PI * 0.5,
    )
    pipe('iron', [x, 1.763, 0.277], [x, 1.763, 0.296], 0.016, 0x897353, 8)
    hoop('metal', [x, 1.763, 0.2], 0.096, 0.006, 'z', brass)
  }
  pipe('machined', [0, 1.85, 0.167], [0, 1.85, 0.23], 0.038, brass)
  pipe('iron', [0, 1.85, 0.23], [0, 1.739, 0.23], 0.007)
  part('iron', new T.SphereGeometry(0.021).translate(0, 1.738, 0.23))
  // Bell-mouth transmitter and its pierced diaphragm.
  for (const [d, r] of [
    [0.17, 0.145],
    [0.192, 0.134],
    [0.22, 0.087],
  ])
    pipe('machined', [0, 1.46, d - 0.015], [0, 1.46, d + 0.018], r, brass, 40)
  horn(
    0,
    1.46,
    0.225,
    [
      [0.09, 0],
      [0.089, 0.018],
      [0.062, 0.03],
      [0.058, 0.064],
      [0.066, 0.084],
      [0.095, 0.108],
      [0.132, 0.126],
      [0.136, 0.14],
      [0.127, 0.146],
      [0.093, 0.129],
      [0.055, 0.097],
      [0.037, 0.067],
      [0.035, 0.04],
      [0, 0.04],
    ],
    ink,
  )
  hoop('machined', [0, 1.429, 0.363], 0.13, 0.005, 'z', brass, 48)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    pipe(
      'iron',
      [0.111 * Math.cos(a), 1.46 + 0.111 * Math.sin(a), 0.2],
      [0.111 * Math.cos(a), 1.46 + 0.111 * Math.sin(a), 0.22],
      0.008,
      undefined,
      6,
    )
  }
  // Bakelite receiver, hook, braided flex and winding crank.
  pipe('machined', [-0.275, 1.61, 0.062], [-0.417, 1.61, 0.062], 0.015, brass)
  for (const s of [-1, 1])
    wire(
      'machined',
      [
        [-0.337, 1.61, 0.064],
        [-0.435, 1.587, 0.063 + s * 0.062],
        [-0.49, 1.618, 0.067 + s * 0.026],
      ],
      0.009,
      brass,
    )
  turn(
    w,
    'metal',
    [
      [0, 0],
      [0.078, 0],
      [0.081, 0.018],
      [0.079, 0.054],
      [0.064, 0.074],
      [0.048, 0.101],
      [0.034, 0.23],
      [0.052, 0.265],
      [0.056, 0.29],
      [0.042, 0.305],
      [0.022, 0.31],
      [0, 0.31],
    ],
    0x201c1a,
    -0.426,
    1.34,
    0.067,
  )
  for (const [y, r] of [
    [1.38, 0.078],
    [1.443, 0.049],
    [1.61, 0.052],
    [1.644, 0.039],
  ])
    hoop('machined', [-0.426, y, 0.067], r, 0.005, 'y', brass)
  for (let i = 0; i < 2; i++)
    wire(
      'black',
      [
        [-0.426, 1.633, 0.072],
        [-0.556, 1.59, 0.091],
        [-0.581, 0.785, 0.14],
        [-0.472, 0.645, 0.14],
        [-0.298, 1.081, 0.1 + i * 0.012],
      ],
      0.008,
      undefined,
      64,
    )
  pipe('machined', [0.27, 1.41, 0.03], [0.413, 1.41, 0.03], 0.019, brass)
  pipe('machined', [0.41, 1.41, 0.03], [0.41, 1.29, 0.108], 0.012, brass)
  pipe('metal', [0.41, 1.29, 0.108], [0.508, 1.29, 0.108], 0.027, ink)
  plate(root, 1.15, 0.167, 0.367, 0.109, 'Nº  13   ·   NIGHT', 0.44)
  hoop('machined', [0, 1.263, 0.172], 0.039, 0.009, 'z', brass)
  const pilot = lens(root, 0, 1.263, 0.179, 0.037)
  wire(
    'black',
    [
      [0.13, 1.2, -0.08],
      [0.196, 0.86, -0.2],
      [0.28, 0.074, -0.25],
      [0.53, 0.022, -0.52],
      [0.38, 0.022, -1.7],
    ],
    0.018,
  )
  w.assemble()
  return { root, pilot }
}

function switchboard(mats) {
  const root = new T.Group()
  root.position.set(breakers.x, 0, breakers.z)
  const w = workshop(root, mats)
  const { box, pipe, hoop, wire } = w
  box('iron', 0, 1.125, 0, 1.84, 2.24, 0.39)
  box('enamel', 0, 1.3, 0.193, 1.73, 1.69, 0.097, 0x31534e)
  plate(root, 1.949, 0.25, 1.27, 0.203, 'S E A   P U M P S')
  plate(root, 0.607, 0.25, 0.94, 0.13, 'ISOLATE   BEFORE   ENTRY', 0.39)
  for (const s of [-1, 1]) {
    box('iron', s * 0.894, 1.12, 0.213, 0.053, 2.2, 0.09)
    wire(
      'iron',
      [
        [0.6 * s, 0.31, 0],
        [s * 1.12, 0.25, -0.15],
        [s * 1.34, 0.54, -0.48],
        [s * 1.45, 0.54, -1.04],
      ],
      0.073,
    )
    pipe('iron', [s * 0.964, 0, 0], [s * 0.964, 2.37, 0], 0.077)
    for (let i = 0; i < 9; i++)
      pipe(
        'machined',
        [s * 0.785, 0.52 + i * 0.192, 0.23],
        [s * 0.785, 0.52 + i * 0.192, 0.27],
        0.02,
        brass,
        6,
      )
  }
  const controls = [-0.513, 0, 0.513].map((x) => {
    const lever = new T.Group()
    lever.position.set(x, 1.195, 0.35)
    root.add(lever)
    const m = workshop(lever, mats)
    for (const s of [-1, 1]) {
      const xx = x + s * 0.113
      box('iron', xx, 1.201, 0.287, 0.044, 0.466, 0.083)
      for (const y of [1.02, 1.393]) pipe('machined', [xx, y, 0.26], [xx, y, 0.38], 0.044, brass)
      m.bar('machined', [s * 0.108, 0, 0], [s * 0.108, 0.247, 0.067], 0.026, 0.041, brass)
    }
    m.pipe('metal', [-0.15, 0.243, 0.069], [0.15, 0.243, 0.069], 0.041, 0xe03119)
    m.assemble()
    hoop('machined', [x, 1.63, 0.266], 0.086, 0.018, 'z', brass)
    const pilot = lens(root, x, 1.63, 0.253, 0.075)
    return { pilot, lever }
  })
  w.assemble()
  return { root, controls }
}

function soundingBell(mats, index) {
  const root = new T.Group()
  root.position.copy(bells[index])
  root.position.y = bed
  root.rotation.y = index ? -0.18 : 0.2
  const w = workshop(root, mats)
  const { pipe, box, hoop, wire } = w
  // The pumphouse gantry has sunk crooked into the silt.
  for (const s of [-1, 1]) {
    const x = s * 0.66
    pipe('iron', [x, -0.2, 0], [x, 2.74, 0], 0.075, 0xb3a38c, 14)
    for (const y of [0.38, 0.5, 1.89, 2.32, 2.5, 2.72])
      pipe('machined', [x, y, 0], [x, y + 0.055, 0], 0.096, brass)
    box('iron', x, 0.181, 0, 0.341, 0.118, 0.63)
    wire(
      'iron',
      [
        [x, 1.82, 0],
        [x, 2.03, 0],
        [x * 0.566, 2.415, 0],
        [0, 2.51, 0],
      ],
      0.04,
    )
    for (let i = 0; i < 22; i++) {
      hoop('iron', [x + s * 0.149, 0.322 + i * 0.102, 0.065], 0.064, 0.012, i % 2 ? 'x' : 'z', undefined, 12)
    }
  }
  box('timber', 0, 2.536, 0, 1.745, 0.182, 0.238, 0x907750)
  pipe('machined', [0, 2.21, 0], [0, 2.645, 0], 0.053, brass)
  hoop('machined', [0, 2.309, 0], 0.12, 0.027, 'z', brass)
  const pilot = lens(root, 0, 2.77, 0.035, 0.109)
  for (const y of [2.651, 2.878]) pipe('iron', [0, y - 0.023, 0.035], [0, y + 0.024, 0.035], 0.132)
  const swing = new T.Group()
  swing.position.y = 2.24
  root.add(swing)
  const bronze = {
    ...mats,
    bronze: new T.MeshStandardMaterial({
      color: 0xca8741,
      roughness: 0.36,
      metalness: 0.65,
      emissive: 0x26130a,
      roughnessMap: mats.patina.roughnessMap,
      normalMap: mats.machined.normalMap,
      normalScale: new T.Vector2(0.29, 0.29),
    }),
  }
  const b = workshop(swing, bronze)
  turn(
    b,
    'bronze',
    [
      [0, 0],
      [0.17, -0.036],
      [0.225, -0.084],
      [0.255, -0.145],
      [0.273, -0.3],
      [0.315, -0.54],
      [0.356, -0.67],
      [0.41, -0.761],
      [0.498, -0.82],
      [0.493, -0.86],
      [0.425, -0.87],
      [0.31, -0.724],
      [0.19, -0.287],
      [0, -0.214],
    ],
    0xffdfae,
    0,
    0,
    0,
    0,
    64,
  )
  for (const [y, r] of [
    [-0.168, 0.261],
    [-0.19, 0.265],
    [-0.221, 0.267],
    [-0.605, 0.343],
    [-0.63, 0.351],
    [-0.825, 0.491],
  ])
    b.hoop('machined', [0, y, 0], r, 0.011, 'y', brass, 48)
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36
    b.part(
      'machined',
      new T.OctahedronGeometry(0.029)
        .scale(0.7, 1.64, 0.7)
        .translate(0.295 * Math.sin(a), -0.436, 0.295 * Math.cos(a)),
      brass,
    )
  }
  b.pipe('iron', [0, -0.14, 0], [0, -0.949, 0], 0.038)
  b.part('machined', new T.SphereGeometry(0.111, 18, 14).translate(0, -0.921, 0), brass)
  b.wire(
    'yellow',
    [
      [0, -0.956, 0],
      [-0.055, -1.114, 0.09],
      [-0.04, -1.257, 0.13],
      [0.044, -1.34, 0.13],
    ],
    0.022,
    0xd48c56,
  )
  b.hoop('machined', [0.044, -1.43, 0.13], 0.094, 0.019, 'z', brass)
  w.assemble()
  b.assemble()
  return { root, swing, pilot }
}

export function fittings(view, w) {
  const { scene, mats } = view
  const phone = magneto(mats)
  phone.root.position.set(telephone.x, 0, telephone.z)
  phone.root.rotation.y = -0.444
  const board = switchboard(mats)
  scene.add(phone.root, board.root)
  w.block(telephone.x, telephone.z, 0.73, 0.45)
  w.block(breakers.x, breakers.z, 1.95, 0.72)
  const halves = [-1, 1].map((side) => {
    const mesh = new T.Group()
    const g = workshop(mesh, mats)
    for (let i = 0; i < 14; i++) {
      g.box('iron', side * (0.08 + i * 0.18), -0.069, 0, 0.033, 0.074, 5.1)
    }
    for (let i = -6; i <= 6; i++) g.box('iron', side * 1.27, -0.128, i * 0.38, 2.54, 0.064, 0.043)
    g.box('yellow', side * 0.029, -0.039, 0, 0.052, 0.061, 5.2)
    g.assemble()
    mesh.position.set(mouth.x, 0, mouth.z)
    scene.add(mesh)
    return mesh
  })
  const peal = bells.map((_, i) => soundingBell(mats, i))
  scene.add(...peal.map((b) => b.root))
  // Two travelling pools of practical light, attached to fixtures in each act.
  const key = new T.PointLight(0xffcc88, 2, 6)
  const fill = new T.PointLight(0x9be6ef, 1, 6)
  scene.add(key, fill)
  function light(source, p, color, power, x, y, z) {
    source.position.copy(p)
    source.position.x += x
    source.position.y += y
    source.position.z += z
    source.color.setHex(color)
    source.intensity = power
  }
  function update(time, state) {
    const glow = 0.5 + 0.5 * Math.sin(time * 4)
    const off = 0x453526
    const { stage, zone, hunt } = state
    const atSea = zone === 'shore'
    const line = atSea ? otherEnd : telephone
    const calling = state.phone
    phone.pilot.setRGB(...(calling ? [2 + glow * 4, 0.31 + glow, 0.1] : [0.1, 0.014, 0.006]))
    phone.root.rotation.z = calling ? 0.00125 * Math.sin(time * 81) * glow : 0
    const gate = T.MathUtils.smoothstep(state.open, 0, 1)
    halves.forEach((g, i) => (g.position.x = mouth.x + (i ? 1 : -1) * gate * 2.7))
    board.controls.forEach(({ pilot, lever }, i) => {
      const closed = state.switched.includes(i)
      lever.rotation.x = closed ? 2.36 : 0.24
      pilot.setHex(closed ? off : 0xff9a37).multiplyScalar(closed ? 0.3 : 2 + glow)
    })
    peal.forEach(({ swing, pilot }, i) => {
      const t = time - state.strikes[i]
      swing.rotation.x = t >= 0 ? 0.72 * Math.sin(t * 5.1) * Math.exp(-t * 0.74) : 0
      if (stage === ['first', 'second'][i] && !hunt) pilot.setRGB(6 + glow * 5, 2 + glow, 0.39)
      else pilot.setHex(off)
    })
    if (zone === 'cave') {
      const second = stage === 'second' || stage === 'gate'
      for (const [i, l] of [key, fill].entries()) {
        light(l, bells[i], 0xffb965, i === Number(second) ? 4.5 + glow : 1.35, 0.2, 0.39, 1)
      }
    } else {
      light(key, line, 0xffb361, calling ? 1.55 + 0.36 * glow : 0.81, -0.25, 0.52, 1.02)
      if (stage === 'call') light(fill, line, 0x88ccff, 0.65, -0.84, 0.22, 0.33)
      else if (atSea) light(fill, line, 0xa1eeff, 1.5, -0.5, 0.9, -0.35)
      else light(fill, breakers, 0xffb470, gate ? 0.31 : 3 + glow, -0.4, 0.48, 1.19)
    }
  }
  return { phone: phone.root, update }
}
