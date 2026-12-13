import { pendantHeight } from './fixtures.js'
import * as T from 'three'
import { bays, fanY } from './building.js'

export function structure(w) {
  const { box, bar, pipe, wire, part, hoop, block, rand } = w
  const white = 0xe6d6bc,
    oxide = 0x9a704e,
    grey = 0x989289
  for (const z of bays) {
    // Tall round-headed windows with deep reveals and missing lights.
    for (const s of [-1, 1]) {
      box('masonry', -8.16, 4.86, z + s * 2.23, 0.52, 7.53, 0.48)
      box('iron', -8.11, 3.55, z + s * 1.95, 0.25, 4.96, 0.14)
      box('stone', -7.82, 1.05, z + s * 1.98, 0.7, 0.25, 0.48, white)
      box('iron', 8.08, 7.34, z + s * 1.72, 0.24, 2.1, 0.16)
    }
    const arch = (i) => [-7.98, 6 + 2 * Math.sin((i * Math.PI) / 28), z - 2 * Math.cos((i * Math.PI) / 28)]
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI + Math.PI / 56
      box(
        'masonry',
        -8.03,
        6 + 2.146 * Math.sin(a),
        z - 2.146 * Math.cos(a),
        0.62,
        0.31,
        0.234,
        rand() < 0.3 ? 0xddb692 : 0xf8e2c3,
        [Math.PI / 2 - a, 0, 0],
      )
      bar('iron', arch(i), arch(i + 1), 0.23, 0.097)
    }
    for (let i = 0; i <= 6; i++) {
      const u = ((i - 3) * 2) / 3
      if (i !== 0 && i !== 6) {
        box('iron', -8.09, 3.575, z + u, 0.107, 4.85, i === 3 ? 0.089 : 0.043)
        bar('iron', [-8.09, 6, z], arch((i * 28) / 6), 0.07, 0.052)
      }
      if (i < 6) {
        for (let j = 0; j < 5; j++) {
          if (rand() < 0.43) continue
          box(
            'glass',
            -8.11,
            1.635 + j * 0.97,
            z + u + 1 / 3,
            0.013,
            0.93,
            0.631,
            rand() > 0.45 ? 0xa9a89a : 0x847465,
          )
        }
      }
    }
    for (let i = 0; i <= 5; i++) box('iron', -8.08, 1.15 + 0.97 * i, z, 0.122, i === 5 ? 0.13 : 0.052, 3.94)
    hoop('iron', [-8.08, 6, z], 0.41, 0.039, 'x', undefined, 20)
    box('stone', -7.96, 1.112, z, 0.96, 0.167, 4.41, white)
    box('stone', -8.15, 0.42, z, 0.4, 1.2, 4.29)
    box('iron', -7.84, 0.23, z, 0.07, 0.155, 4.9)
    for (let i = 0; i <= 5; i++) box('iron', 8.06, 7.35, z - 1.72 + i * 0.688, 0.145, 2, 0.054)
    for (let i = 0; i < 4; i++) box('iron', 8.07, 6.35 + i * 0.666, z, 0.17, 0.095, 3.54)
    box('stone', 7.89, 6.28, z, 0.45, 0.18, 3.82)
    box('stone', 7.94, 0.165, z, 0.17, 0.33, 5)
    box('iron', 7.95, 2.44, z, 0.12, 0.061, 5)
    // Corroded radiators beneath the sill, on curved supply lines.
    if (z !== -10 && z !== 5) {
      for (let i = 0; i < 28; i++) box('metal', -7.56, 0.54, z - 1.35 + 0.1 * i, 0.22, 0.71, 0.064, 0x897a68)
      for (const y of [0.29, 0.82]) pipe('patina', [-7.55, y, z - 1.66], [-7.55, y, z + 1.66], 0.062)
    }
  }
  for (const y of [0.28, 0.81]) pipe('patina', [-7.67, y, -17.4], [-7.67, y, 17.4], 0.047)
  for (const x of [-7.25, 4.8, 7.77]) box('iron', x, 7.52, 0, 0.39, 0.52, 35)
  for (let i = -1; i <= 1; i += 2) {
    box('iron', i * 6.76, 7.32, 0, 0.51, 0.51, 35)
    for (const y of [7.06, 7.59]) box('patina', i * 6.76, y, 0, 0.64, 0.088, 35)
    box('metal', i * 6.76, 7.73, 0, 0.12, 0.2, 35, grey)
    for (let j = 0; j <= 7; j++) {
      const x = i * (0.17 + j * 1.09)
      box('patina', x, 12.225 - 0.3625 * Math.abs(x), 0, 0.136, 0.178, 35, grey)
    }
  }
  for (let z = -17.5; z <= 17.5; z += 5) {
    for (const x of [-7.4, 4.78, 7.8]) {
      const left = x < 0
      box('stone', x, 0.47, z, 0.92, 0.94, 0.91)
      box('stone', x, 0.96, z, 0.99, 0.14, 0.96, grey)
      box('iron', x, 1.083, z, 0.84, 0.12, 0.82)
      box('iron', x, 5.24, z, 0.095, 8.48, 0.46)
      for (const s of [-1, 1]) {
        box('patina', x, 5.29, z + s * 0.216, 0.46, 8.56, 0.072, 0xb7af97)
        for (let j = 0; j < 23; j++) {
          for (const d of [-1, 1])
            box('metal', x + d * 0.156, 1.26 + j * 0.331, z + s * 0.266, 0.054, 0.054, 0.043, grey)
        }
        for (const y of [1.32, 3.23, 6.94, 8.85]) box('iron', x, y, z + s * 0.248, 0.485, 0.28, 0.05)
      }
      if (left) box('masonry', -7.84, 4.85, z, 0.382, 9.3, 0.76)
      if (x !== 4.78) bar('iron', [x, 5.76, z], [Math.sign(x) * 6.51, 7.04, z], 0.246, 0.39)
      else {
        bar('patina', [x, 5.24, z], [x + 1.83, 7.2, z], 0.224, 0.29)
        bar('iron', [x, 2.53, z], [x + 1.37, 3.5, z], 0.16, 0.19)
      }
      block(x, z, 1, 1)
      if (x === 4.78) block(x, z, 0.58, 0.55, 1)
    }
    // Tied steel roof trusses with gusset plates and bracing.
    for (const x of [-7.75, 7.75]) {
      bar('patina', [x, 9.35, z], [0, 12.16, z], 0.29, 0.34)
      bar('iron', [x, 9.36, z], [0, 9.36, z], 0.27, 0.33)
      bar('patina', [x, 9.16, z], [0, 9.16, z], 0.053, 0.52)
      for (let j = 0; j < 6; j++) {
        const a = (x * j) / 6,
          b = (x * (j + 1)) / 6,
          h = 12.1 - j * 0.46
        bar('iron', [a, 9.36, z], [a, h, z], 0.123, 0.14)
        bar('iron', [a, h, z], [b, 9.36, z], 0.12, 0.128)
        box('patina', a, 9.4, z, 0.398, 0.46, 0.206)
      }
      if (z < 17) bar('iron', [x, 9.5, z], [0, 12.21, z + 5], 0.055, 0.052)
    }
    if (z > -17 && z < 17) {
      for (const x of [-3.45, 2]) {
        const y = pendantHeight(x, z, 7.65 + rand() * 0.83)
        wire(
          'black',
          [
            [x, 9.34, z],
            [x + 0.017, y + 0.84, z],
            [x, y + 0.42, z],
          ],
          0.022,
          undefined,
          5,
        )
        pipe('iron', [x, y + 0.18, z], [x, y + 0.58, z], 0.136)
        pipe('enamel', [x, y, z], [x, y + 0.265, z], 0.379, 0x637370, 22, 0.114)
        hoop('metal', [x, y, z], 0.375, 0.017, 'y', grey, 20)
        pipe('metal', [x, y - 0.025, z], [x, y, z], 0.303, white)
      }
      for (const s of [-1, 1])
        wire(
          'black',
          [
            [s * 6.6, 7.2, z],
            [s * 6.5, 6.37 - rand(), z + 2.67],
            [s * 6.67, 7.2, z + 5],
          ],
          0.023,
        )
    }
  }
  // Raised service walk. Leave a gap for the stairs.
  box('iron', 4.63, 3.54, 0, 0.28, 0.435, 35)
  box('yellow', 4.47, 3.69, 0, 0.047, 0.16, 35)
  function rail(a, b) {
    for (let i = 0; i <= Math.ceil((b - a) / 1.59); i++) {
      const z = a + ((b - a) * i) / Math.ceil((b - a) / 1.59)
      pipe('yellow', [4.66, 3.69, z], [4.66, 4.737, z], 0.038)
      box('iron', 4.658, 3.78, z, 0.126, 0.22, 0.101)
    }
    for (const y of [4.1, 4.737]) pipe('yellow', [4.66, y, a], [4.66, y, b], 0.034)
  }
  rail(-17.48, 2.78)
  rail(4.65, 17.48)
  // Stair flight parallel to the service walk.
  box('stone', 3.76, 3.54, 3.71, 1.72, 0.22, 1.86)
  for (let i = 0; i < 20; i++) {
    box('grip', 3.77, 3.61 - (i + 1) * 0.1825, 4.65 + (i + 0.5) * 0.298, 1.57, 0.087, 0.303)
    if (i % 4 === 0)
      for (const x of [3.03, 4.52])
        pipe(
          'yellow',
          [x, 3.49 - i * 0.1825, 4.65 + i * 0.298],
          [x, 4.56 - i * 0.1825, 4.65 + i * 0.298],
          0.036,
        )
  }
  for (const x of [3.03, 4.52]) {
    bar('iron', [x, 3.49, 4.65], [x, -0.12, 10.64], 0.158, 0.213)
    for (const y of [4.03, 4.62]) pipe('yellow', [x, y, 4.65], [x, y - 3.65, 10.61], 0.035)
    pipe('yellow', [x, 0, 10.6], [x, 1.02, 10.6], 0.039)
  }
  for (const y of [4.03, 4.62]) {
    pipe('yellow', [3.03, y, 2.82], [3.03, y, 4.65], 0.033)
    pipe('yellow', [3.03, y, 2.82], [4.67, y, 2.82], 0.033)
  }
  pipe('yellow', [3.03, 3.58, 2.82], [3.03, 4.64, 2.82], 0.044)
  for (const z of [-17.32, 17.32]) {
    for (const x of [-6.6, -4.75, 4.76, 6.6]) box('masonry', x, 4.7, z, 0.615, 9.5, 0.555)
    box('iron', 0, 2.14, z, 16, 0.129, 0.19)
    for (const x of [-3.95, 3.95]) {
      box('patina', x, 5.1, z, 0.307, 10.3, 0.34)
      for (let i = 0; i < 2; i++)
        pipe(
          'metal',
          [x - 0.4 - i * 0.124, 0.15, z - Math.sign(z) * 0.19],
          [x - 0.4 - i * 0.124, 9.6, z - Math.sign(z) * 0.19],
          0.046,
          oxide,
        )
    }
  }
  exhaust(w)
  crane(w)
}

function exhaust({ box, pipe, hoop, part }) {
  const at = [0, fanY, -17.28]
  for (const [r, t] of [
    [3.09, 0.255],
    [3.44, 0.079],
    [2.86, 0.11],
    [2.71, 0.045],
    [0.69, 0.105],
  ]) {
    hoop('patina', at, r, t, 'z', 0xf3d7ab, 96)
  }
  const baffle = new T.CylinderGeometry(3.045, 3.045, 1.2, 80, 1, true).rotateX(-Math.PI / 2)
  part('iron', baffle.translate(0, fanY, -17.77))
  for (let j = 0; j < 48; j++) {
    const a = (2 * Math.PI * j) / 48,
      x = Math.cos(a),
      y = Math.sin(a)
    pipe('metal', [3.14 * x, fanY + 3.14 * y, -17.08], [3.14 * x, fanY + 3.14 * y, -16.97], 0.06, 0x81796e, 6)
    if (j % 4 === 0) {
      const shape = new T.Shape()
      shape.moveTo(0.4, -0.17)
      shape.lineTo(1.13, -0.39)
      shape.lineTo(2.67, -0.82)
      shape.lineTo(2.94, -0.44)
      shape.lineTo(2.83, 0.26)
      shape.lineTo(1.33, 0.16)
      shape.lineTo(0.4, 0.14)
      shape.closePath()
      const blade = new T.ExtrudeGeometry(shape, {
        depth: 0.07,
        bevelSegments: 1,
        bevelThickness: 0.012,
        bevelSize: 0.038,
      })
      blade.rotateX(0.55).rotateZ(a).translate(0, fanY, -17.62)
      part('metal', blade, 0x52636a)
    }
    if (j % 6 === 0) pipe('iron', at, [x * 3, fanY + y * 3, -17.28], 0.059)
  }
  pipe('iron', [0, fanY, -18], [0, fanY, -16.98], 0.62, 0xddd4c6, 48)
  pipe('metal', [0, fanY, -17], [0, fanY, -16.83], 0.36, 0xc3ac78, 32)
  for (let i = 0; i < 10; i++) hoop('iron', [0, fanY, -17.12], 0.74 + i * 0.224, 0.014, 'z', undefined, 80)
  for (let i = 0; i < 6; i++) box('iron', 0, fanY - 2.5 + i, -18.04, 6, 0.037, 0.036)
}

function crane({ box, bar, pipe, wire, hoop }) {
  const z = -5.6,
    x = -1.24
  for (const y of [z - 0.85, z + 0.85]) {
    box('yellow', 0, 8.24, y, 13.85, 1.01, 0.421)
    for (const h of [7.753, 8.74]) box('iron', 0, h, y, 13.86, 0.087, 0.548)
    for (let i = -6; i <= 6; i++) {
      box('yellow', i, 8.23, y + 0.23, 0.062, 1, 0.146)
      if (i % 2 === 0) pipe('iron', [i, 8.8, y], [i, 9.39, y], 0.028)
    }
    for (const h of [9.07, 9.39]) pipe('iron', [-6, h, y], [6, h, y], 0.033)
  }
  for (const xx of [-6.64, 6.64]) box('iron', xx, 8.06, z, 0.83, 0.63, 3.54)
  box('patina', x, 7.61, z, 1.96, 0.43, 2.52)
  pipe('iron', [x - 0.78, 7.32, z], [x + 0.78, 7.32, z], 0.329)
  for (const d of [-1, 1]) {
    for (const dz of [-0.13, 0.13])
      wire(
        'black',
        [
          [x + d * 0.6, 7.41, z + dz],
          [x + d * 0.36, 5.22, z + dz],
          [x + d * 0.31, 4.88, z + dz],
        ],
        0.021,
        undefined,
        5,
      )
    pipe('iron', [x, 4.85, z + d * 0.22], [x, 4.85, z + d * 0.34], 0.386, 0xe2d6c3, 24)
    box('yellow', x, 4.81, z + d * 0.36, 0.82, 0.39, 0.092)
    for (let i = -1; i <= 1; i++)
      box('black', x + i * 0.249, 4.81, z + d * 0.415, 0.108, 0.438, 0.013, undefined, [0, 0, -0.52])
  }
  pipe('iron', [x, 4.17, z], [x, 4.73, z], 0.103)
  wire(
    'patina',
    [
      [x, 4.24, z],
      [x + 0.02, 4.061, z],
      [x + 0.201, 3.873, z],
      [x + 0.12, 3.683, z],
      [x - 0.145, 3.65, z],
      [x - 0.26, 3.849, z],
      [x - 0.196, 3.978, z],
    ],
    0.079,
    undefined,
    24,
    9,
  )
}
