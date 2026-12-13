import { machines, bays } from './building.js'

export function equipment(w) {
  const { box, bar, pipe, wire, hoop, block, rand } = w
  const red = 0xd3452a,
    green = 0x539e90,
    orange = 0xe49345,
    cream = 0xe9ded2,
    mid = 0x9b947e
  const tau = Math.PI * 2
  function valve(x, y, z, r, axis = 'x') {
    const p = (u, v, d = 0) => (axis === 'x' ? [x + d, y + v, z + u] : [x + u, y + v, z + d])
    hoop('metal', [x, y, z], r, 0.021, axis, red)
    pipe('machined', p(0, 0, -0.055), p(0, 0, 0.052), 0.056, 0xf2c47e, 18)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * tau
      pipe('metal', p(0, 0), p(r * Math.cos(a), r * Math.sin(a)), 0.013, red, 7)
    }
  }
  function dial(x, y, z, r) {
    pipe('iron', [x + 0.078, y, z], [x - 0.062, y, z], r * 1.1, cream, 28)
    pipe('mark', [x - 0.064, y, z], [x - 0.073, y, z], r, 0xd4c59d, 28)
    hoop('machined', [x - 0.073, y, z], r, 0.015, 'x', 0xf7cf8e, 32)
    pipe('machined', [x - 0.078, y, z], [x - 0.09, y, z], r * 0.096, 0xffc46d)
    for (let i = 0; i <= 18; i++) {
      const a = -0.77 * Math.PI + (i * 1.54 * Math.PI) / 18
      const end = (s) => [x - 0.076, y + r * s * Math.cos(a), z + r * s * Math.sin(a)]
      bar(
        i > 14 ? 'metal' : 'black',
        end(0.84),
        end(i % 3 ? 0.77 : 0.66),
        0.006,
        0.005,
        i > 14 ? red : undefined,
      )
    }
    const a = rand() * 3 - 1.6
    bar(
      'black',
      [x - 0.08, y, z],
      [x - 0.08, y + 0.74 * r * Math.cos(a), z + 0.74 * r * Math.sin(a)],
      0.009,
      0.008,
    )
  }
  // Motor, flexible coupling, split casing and pipe flange.
  for (const z of machines) {
    const x = 3.35
    block(x - 0.23, z, 3.01, 4.12)
    box('stone', x, 0.293, z, 2.38, 0.586, 3.94)
    box('metal', x, 0.613, z, 2.29, 0.108, 3.86, mid)
    for (const dir of [-1, 1]) {
      box('iron', x + dir * 0.82, 0.71, z, 0.26, 0.23, 3.72)
      for (let j = 0; j < 7; j++) {
        const zz = z - 1.59 + j * 0.53
        pipe('machined', [x + dir * 1.03, 0.63, zz], [x + dir * 1.03, 0.794, zz], 0.058, 0xcac6b9, 6)
      }
    }
    const cyl = (k, a, b, r, c, segments = 40, r2) =>
      pipe(k, [x, 1.52, z + a], [x, 1.52, z + b], r, c, segments, r2)
    cyl('iron', -1.76, 1.79, 0.215)
    for (const sign of [-1, 1]) box('metal', x + sign * 0.57, 0.876, z - 0.95, 0.28, 0.49, 1.33, green)
    cyl('enamel', -1.8, -1.62, 0.467, green, 32, 0.73)
    cyl('enamel', -1.62, -0.34, 0.73, green)
    for (let i = 0; i < 34; i++) {
      const a = (i * tau) / 34
      box(
        'enamel',
        x + 0.748 * Math.cos(a),
        1.52 + 0.748 * Math.sin(a),
        z - 0.996,
        0.104,
        0.038,
        1.185,
        green,
        [0, 0, a],
      )
    }
    cyl('metal', -0.374, -0.204, 0.78, green)
    cyl('machined', -0.19, -0.09, 0.486)
    cyl('yellow', -0.08, 0.235, 0.414)
    for (let i = 0; i < 12; i++) cyl('black', -0.07 + i * 0.024, -0.062 + i * 0.024, 0.418)
    cyl('metal', 0.235, 0.66, 0.624, red, 40, 0.99)
    cyl('metal', 0.66, 1.28, 0.99, red)
    cyl('metal', 1.28, 1.62, 0.99, red, 40, 0.66)
    for (const dz of [0.62, 0.81, 1.24, 1.58]) {
      const r = dz > 1.5 ? 0.735 : 1.04
      cyl('patina', dz, dz + 0.073, r, cream, 64)
      cyl('machined', dz + 0.047, dz + 0.068, r + 0.004, 0xc1bba8, 64)
    }
    // Stepped bearing carrier, gasket, retaining ring and oil cap.
    cyl('iron', 1.618, 1.745, 0.52, undefined, 64)
    cyl('machined', 1.737, 1.76, 0.397, 0xe4d9c4, 56)
    cyl('black', 1.759, 1.794, 0.355)
    cyl('metal', 1.79, 1.883, 0.341, orange, 56)
    cyl('machined', 1.88, 1.906, 0.266, 0xe2dfd5, 48)
    cyl('iron', 1.904, 1.971, 0.194)
    cyl('machined', 1.969, 1.997, 0.132, 0xffc071, 32)
    cyl('iron', 1.996, 2.013, 0.066, cream, 6)
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24
      const u = x + 0.95 * Math.cos(a),
        v = 1.52 + 0.95 * Math.sin(a)
      pipe('machined', [u, v, z + 1.31], [u, v, z + 1.39], 0.041, 0xdfd5c1, 6)
      pipe(
        'machined',
        [x + 0.43 * Math.cos(a), 1.52 + 0.43 * Math.sin(a), z + 1.68],
        [x + 0.43 * Math.cos(a), 1.52 + 0.43 * Math.sin(a), z + 1.79],
        0.037,
        0xddd4c6,
        6,
      )
    }
    for (const dir of [-1, 1]) {
      box('patina', x + dir * 0.863, 1.514, z + 0.965, 0.46, 0.119, 1.29)
      box('metal', x + dir * 0.72, 0.876, z + 0.99, 0.391, 0.49, 1.33, red)
    }
    wire(
      'metal',
      [
        [x, 2.36, z + 1],
        [x, 2.78, z + 1],
        [x + 0.129, 3.01, z + 1],
        [x + 0.46, 3.087, z + 1],
        [5, 3.08, z + 1],
        [7.95, 3.08, z + 1],
      ],
      0.255,
      0x966d50,
      20,
      20,
    )
    for (let j = 0; j < 3; j++) {
      const xx = x + 0.77 + j * 1.5
      pipe('machined', [xx, 3.08, z + 1], [xx + 0.124, 3.08, z + 1], 0.339, 0xc5c1b6, 32)
    }
    wire(
      'iron',
      [
        [x - 0.64, 1.53, z + 0.96],
        [1.99, 1.53, z + 0.96],
        [1.74, 1.37, z + 0.96],
        [1.69, 1.12, z + 0.96],
        [1.69, 0, z + 0.96],
      ],
      0.151,
      cream,
      20,
      24,
    )
    for (const h of [0.16, 0.88, 1.02])
      pipe('machined', [1.69, h, z + 0.96], [1.69, h + 0.091, z + 0.96], 0.23, 0xc3bcae, 32)
    pipe('machined', [1.32, 1.05, z + 0.96], [1.64, 1.05, z + 0.96], 0.075, 0xedbc83)
    valve(1.3, 1.05, z + 0.96, 0.259)
    box('iron', 2.55, 1.61, z - 0.91, 0.36, 0.51, 0.73)
    box('enamel', 2.36, 1.61, z - 0.91, 0.067, 0.46, 0.7, green)
    for (let i = 0; i < 2; i++) {
      const d = z - 0.735 - i * 0.35
      pipe('metal', [2.39, 1.8, d], [2.39, 2.26, d], 0.037, mid)
      dial(2.39, 2.26, d, 0.152)
      wire(
        'black',
        [
          [2.48, 1.47, d],
          [2.35, 0.95, d],
          [2.29, 0.79, d - 0.35],
          [2.29, 0.72, d - 0.85],
        ],
        0.02,
      )
    }
  }
  // An insulated steam main with ring clamps, valves and several branch drops.
  for (let i = 0; i < 5; i++) {
    const x = 7.49 - 0.55 * (i % 2),
      y = 1.15 + 0.46 * i,
      r = i === 1 ? 0.26 : i === 3 ? 0.15 : 0.086
    pipe(i % 2 ? 'metal' : 'iron', [x, y, -17.35], [x, y, 17.35], r, i % 2 ? red : cream, 16)
    for (let z = -16; z < 17; z += 2.5) pipe('iron', [x, y, z], [x, y, z + 0.067], r + 0.048, cream)
  }
  for (const z of bays) {
    for (let i = 0; i < 2; i++) {
      const y = 4.36 + i * 0.55
      pipe('metal', [7.68, y, z - 2.51], [7.68, y, z + 2.51], 0.143, i ? 0xbe6633 : mid)
      pipe('iron', [7.68, y, z], [7.68, y, z + 0.149], 0.201)
    }
    box('iron', 7.55, 4.63, z, 0.36, 1.01, 0.126)
    if (z !== 5 && z !== -5) {
      pipe('metal', [7.15, 0.06, z], [7.15, 5.69, z], 0.184, 0xb05a3c)
      for (const h of [0.64, 1.16, 1.32, 4.32, 4.85]) pipe('iron', [7.15, h, z], [7.15, h + 0.077, z], 0.26)
      pipe('iron', [6.5, 1.29, z], [7.21, 1.29, z], 0.066)
      valve(6.5, 1.29, z, 0.349)
      block(7.23, z, 1.64, 0.7)
      block(7.23, z, 0.82, 0.6, 1)
    }
  }
  for (const z of [-14.45, -8.6, 1.27, 8.94, 15.51]) {
    const x = 5.32
    box('enamel', x, 1.16, z, 0.71, 2.32, 1.48, mid)
    for (let i = 0; i < 2; i++) {
      const zz = z - 0.36 + i * 0.72
      box('metal', x - 0.39, 1.19, zz, 0.07, 2.12, 0.688, mid)
      dial(x - 0.463, 1.88, zz, 0.153)
      for (let j = 0; j < 13; j++) box('iron', x - 0.449, 0.393 + j * 0.038, zz, 0.028, 0.011, 0.384)
      for (let j = 0; j < 3; j++) {
        pipe(
          'black',
          [x - 0.425, 1.514, zz - 0.153 + j * 0.151],
          [x - 0.474, 1.514, zz - 0.153 + j * 0.151],
          0.046,
        )
        pipe(
          j === 0 ? 'lit' : 'metal',
          [x - 0.474, 1.514, zz - 0.153 + j * 0.151],
          [x - 0.48, 1.514, zz - 0.153 + j * 0.151],
          0.028,
          red,
        )
      }
    }
    block(x, z, 0.92, 1.51)
  }
  // Condenser banks and overhead service pipes.
  for (let i = 0; i < 3; i++) {
    const y = 1.61 + 0.185 * i
    pipe('metal', [-7.88, y, -16.745], [7.92, y, -16.745], 0.068, mid)
    for (let x = -7; x < 8; x += 1.36) pipe('iron', [x, y, -16.745], [x + 0.087, y, -16.745], 0.09)
  }
  for (let i = 0; i < 3; i++) {
    let x = -6.93 + i * 0.382
    pipe('patina', [x, 6.53, -17.25], [x, 6.53, 17.45], 0.116, mid)
    for (const z of bays) pipe('iron', [x, 6.53, z], [x, 6.53, z + 0.09], 0.168, cream)
  }
  for (const x of [-5.64, 5.72]) {
    pipe('enamel', [x, 0.16, -15.58], [x, 3.74, -15.58], 0.716, green, 32)
    for (const h of [0.28, 0.95, 2.33, 3.65]) hoop('patina', [x, h, -15.58], 0.72, 0.054, 'y')
    pipe('patina', [x, 3.74, -15.58], [x, 4.18, -15.58], 0.716, mid, 24, 0.25)
    pipe('iron', [x, 4.18, -15.58], [x, 8.28, -15.58], 0.124)
    block(x, -15.58, 1.55, 1.55)
  }
  // Shuttered loading door, lower and upper conduit runs.
  for (let j = 0; j < 42; j++) box('metal', 0, 0.055 + j * 0.112, 17.345, 5.9, 0.106, 0.08, 0x727675)
  for (const x of [-3.02, 3.02]) box('iron', x, 2.45, 17.25, 0.25, 4.95, 0.26)
  box('enamel', 0, 4.92, 17.12, 6.5, 0.568, 0.69, green)
  for (const x of [-3.22, 3.22]) pipe('lit', [x, 3.55, 17.01], [x, 3.82, 17.01], 0.092)
  for (const z of [-12.48, 7.53, 16.91]) {
    const x = -7
    box('iron', x, 1.75, z, 0.49, 0.79, 0.64)
    box('enamel', x + 0.262, 1.75, z, 0.06, 0.71, 0.56, mid)
    for (let j = 0; j < 3; j++) {
      dial(x + 0.39, 1.953, z - 0.16 + 0.16 * j, 0.06)
      wire(
        'black',
        [
          [x, 1.5, z - 0.15 + 0.15 * j],
          [x, 0.7, z - 0.22 + 0.23 * j],
          [x + 0.13, 0.53, z - 0.34 + 0.31 * j],
          [x + 0.12, 0.04, z - 0.56 + 0.31 * j],
        ],
        0.021,
      )
    }
  }
  // Cable drops on the bridge.
  for (let j = 0; j < 6; j++) {
    const x = -6.5 + 0.764 * j
    wire(
      'black',
      [
        [x, 7.83, -4.68],
        [x + 0.081, 6.76 + rand() * 0.63, -4.63],
        [x + 0.45, 6.73 + rand() * 0.55, -4.62],
        [x + 0.764, 7.83, -4.68],
      ],
      0.023,
    )
  }
}
