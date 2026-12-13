import * as T from 'three'
import { rng } from './building.js'
import { mouth, rim, bed, chamber, iris, shelves, shelfScale, ladder, waterLevel } from './chasm.js'
import { caveMaterials } from './cave-materials.js'

const tau = Math.PI * 2
const { cos, sin, PI } = Math
const mix = T.MathUtils.lerp
const basalt = [0.085, 0.11, 0.14],
  slate = [0.19, 0.235, 0.25],
  bone = [0.4, 0.285, 0.212],
  tendon = [0.135, 0.059, 0.046]
const cyan = [0.05, 2.95, 3.54],
  gold = [4.81, 1.66, 0.14],
  ember = [5.3, 0.28, 0.018]
const shade = (color, k) => color.map((c) => c * k)
const vec = (xyz) => new T.Vector3(...xyz)

// One indexed batch for each side of the waterline. No scene nodes per
// stalactite, filament or pebble. All vertices are in world coordinates.
function batch() {
  const positions = [],
    colors = [],
    kinds = [],
    indices = []
  function patch(cols, rows, sample, color, kind = 0, wrap = true) {
    const first = kinds.length,
      stride = cols + (wrap ? 0 : 1)
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < stride; j++) {
        const t = i / rows,
          s = j / cols
        positions.push(...sample(s, t, j, i))
        colors.push(...(typeof color === 'function' ? color(s, t) : color))
        kinds.push(kind)
        if (i === rows || j === cols) continue
        const a = first + i * stride + j,
          b = first + i * stride + ((j + 1) % stride)
        indices.push(a, b, a + stride, b, b + stride, a + stride)
      }
    }
  }
  function bulb([x, y, z], [rx, ry, rz], color, kind = 0, side = 8, noise = 0.06, angle = 0) {
    patch(
      side,
      Math.max(4, Math.floor(side * 0.6)),
      (s, t) => {
        const a = s * tau,
          b = PI * (t - 0.5)
        const rough = 1 + noise * (0.67 * sin(a * 3 + z + 3 * b) + 0.43 * cos(a * 7 + b * 6 + x)) * cos(b)
        const u = rx * cos(a) * cos(b) * rough,
          v = rz * sin(a) * cos(b) * rough
        return [
          x + u * cos(angle) - v * sin(angle),
          y + ry * sin(b) * rough,
          z + u * sin(angle) + v * cos(angle),
        ]
      },
      color,
      kind,
    )
  }
  function tube(points, radius, color, kind = 1, segments = 12, sides = 7, flute = 0) {
    const path = new T.CatmullRomCurve3(points.map(vec))
    path.arcLengthDivisions = segments * 2
    const frames = path.computeFrenetFrames(segments, false)
    const centers = path.getSpacedPoints(segments)
    patch(
      sides,
      segments,
      (s, t, j, i) => {
        const a = s * tau
        const r =
          (typeof radius === 'function' ? radius(t) : radius) *
          (1 + flute * (sin(4 * a + 3 * t) + 0.47 * sin(34 * t + 4 * a)))
        return centers[i]
          .clone()
          .addScaledVector(frames.normals[i], cos(a) * r)
          .addScaledVector(frames.binormals[i], sin(a) * r)
          .toArray()
      },
      color,
      kind,
    )
  }
  function geometry() {
    const g = new T.BufferGeometry()
    for (const [name, data, size] of [
      ['position', positions, 3],
      ['ink', colors, 3],
      ['finish', kinds, 1],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(data, size))
    g.setIndex(indices)
    g.computeVertexNormals()
    return g
  }
  return { patch, bulb, tube, geometry }
}

function rupture(upper, cave, rand) {
  const ring = (i, y, scale) => [
    mouth.x + (rim[i][0] - mouth.x) * scale,
    y,
    mouth.z + (rim[i][1] - mouth.z) * scale,
  ]
  // Torn reinforced slab, a rim of displaced blocks and split rock.
  cave.patch(rim.length, 1, (s, t, j) => ring(j, -0.41 * t, 1 + 0.054 * t), [0.47, 0.38, 0.29])
  cave.patch(
    rim.length,
    9,
    (s, t, j) => ring(j, -0.41 - 2.85 * t, 1.054 + t * (0.21 + 0.047 * sin(12 * t + s * tau * 7))),
    basalt,
  )
  for (let i = 0; i < rim.length; i++) {
    const a = (i * tau) / rim.length,
      size = 0.052 + 0.21 * rand()
    if (i > 34 && i < 46) continue
    for (let j = 0; j < 3; j++) {
      const r = j ? size * 0.41 : size
      const p = ring(i, r * 0.1, 1 + 0.25 * r + rand() * (j ? 0.39 : 0.065))
      upper.bulb(p, [r, 0.38 * r, r * 1.35], shade(slate, 0.66 + rand() * 1.37), 0, 7, 0.29, a)
    }
    if (i % 3 === 0) {
      const p = ring(i, -0.18, 0.97)
      cave.tube([ring(i, -0.22, 1.1), p, ring(i, -0.29, 0.89)], 0.019, tendon, 1, 6, 6)
    }
    if (i % 2 === 0) {
      const path = [
        ring(i, -0.18, 1.01),
        ring(i, -0.54, 0.99),
        ring((i + 2) % rim.length, -1.7, 0.98),
        ring((i + 5) % rim.length, -3.3, 1.23),
      ]
      cave.tube(path, (t) => 0.035 + (0.085 + 0.08 * sin(i)) * t, basalt, 0, 9, 7)
      for (let j = 0; j < 3; j++) {
        const k = rand()
        cave.bulb(
          ring(i, -0.37 - 2.09 * k, 0.947 + 0.1 * k),
          [0.026, 0.03 + rand() * 0.08, 0.029],
          shade(cyan, 0.18 + rand()),
          2,
          6,
        )
      }
    }
    if (i % 5 === 1) {
      // Crawling roots laid over the broken floor.
      const k = 0.12 + rand() * 0.49
      const root = Array.from({ length: 8 }, (_, j) => {
        const t = j / 7
        const p = ring(i, 0.04 + 0.02 * sin(a + j), 1 + t * k)
        p[0] += 0.09 * sin(i + j)
        p[2] += 0.073 * sin(2 * i + j)
        return p
      })
      upper.tube(root, (t) => 0.082 * (1 - t) + 0.006, basalt, 1, 15, 7)
      upper.tube(
        root.map(([x, y, z]) => [x, y + 0.037, z]),
        (t) => 0.014 * (1 - t) + 0.002,
        cyan,
        2,
        15,
        5,
      )
    }
  }
  // An old emergency ladder has been fixed to the broken west edge.
  const { x, z } = ladder,
    yellow = [0.95, 0.49, 0.032],
    metal = [0.255, 0.295, 0.33]
  for (const s of [-1, 1]) {
    const zz = z + s * 0.39
    cave.tube(
      [
        [x, bed - 0.1, zz],
        [x, 0.01, zz],
      ],
      0.054,
      yellow,
      4,
      2,
      10,
    )
    upper.tube(
      [
        [x, 0, zz],
        [x, 0.78, zz],
        [x - 0.12, 0.94, zz],
        [x - 0.58, 0.94, zz],
        [x - 0.78, 0.7, zz],
        [x - 0.78, -0.01, zz],
      ],
      0.056,
      yellow,
      4,
      18,
      10,
    )
    upper.tube(
      [
        [x, 0.68, zz],
        [x, 0.81, zz],
      ],
      0.06,
      gold,
      2,
      2,
      10,
    )
    for (let y = bed + 0.5; y < 0; y += 1.69) {
      cave.tube(
        [
          [x, y, zz],
          [x, y + 0.165, zz],
        ],
        0.061,
        gold,
        2,
        1,
        9,
      )
      cave.tube(
        [
          [x, y - 0.08, zz],
          [x, y + 0.02, zz],
        ],
        0.068,
        metal,
        4,
        1,
        9,
      )
    }
  }
  for (let i = 0; i < 43; i++) {
    const y = -0.13 - i * 0.333
    cave.tube(
      [
        [x, y, z - 0.41],
        [x, y, z + 0.41],
      ],
      0.037,
      metal,
      4,
      1,
      10,
    )
  }
}

function strata(cave, rand) {
  const { x, z, rx, rz } = chamber
  function wall(a, t) {
    const r =
      1 +
      0.064 * sin(a * 7.0 + 2 * t) +
      0.036 * sin(a * 23 + 4 * t) +
      0.029 * cos(a * 57 - t * 5) +
      0.034 * sin(16 * t + sin(7 * a))
    return [x + rx * r * cos(a), bed - 0.8 + t * 10.53 + 0.8 * t * sin(9 * a), z + rz * r * sin(a)]
  }
  cave.patch(
    182,
    33,
    (s, t) => wall(s * tau, t),
    (s, t) => shade(slate, 0.45 + 0.37 * sin(57 * s + 3 * t) + 0.14 * rand()),
  )
  // A continuous ceiling between the exact shaft outline and outer wall.
  cave.patch(
    rim.length,
    25,
    (s, t, j) => {
      const a = tau * s,
        p = wall(a, 1)
      const sc = 1.264 + 0.047 * sin(12 + a * 7)
      return [
        mix(mouth.x + (rim[j][0] - mouth.x) * sc, p[0], t),
        mix(-3.26, p[1], t) +
          sin(t * PI) * (0.94 * sin(16 * a + t * 8) + 0.82 * sin(a * 5 + 12 * t) + 0.69 * rand()),
        mix(mouth.z + (rim[j][1] - mouth.z) * sc, p[2], t),
      ]
    },
    basalt,
  )
  // Overlap the two tessellations at the wall/roof joint.
  for (let i = 0; i < 115; i++) {
    const p = wall((i * tau) / 115, 1)
    cave.bulb(p, [2.1, 1.6 + rand(), 2.3], basalt, 0, 10, 0.21)
  }
  for (let i = 0; i < 350; i++) {
    const a = rand() * tau,
      p = wall(a, rand() * 0.84)
    const size = 0.41 + rand() ** 2 * 1.88
    cave.bulb(p, [size, size * (1 + rand() * 1.8), size], shade(slate, 0.51 + rand() * 0.47), 0, 8, 0.35, a)
  }
  for (let i = 0; i < 266; i++) {
    const a = rand() * tau,
      r = 0.29 + 0.58 * rand()
    const px = x + rx * cos(a) * r,
      pz = z + rz * sin(a) * r
    if (Math.hypot(px - mouth.x, pz - mouth.z) < 3.3) continue
    const h = 0.55 + rand() ** 3 * 3.86
    cave.tube(
      [
        [px, -1.3, pz],
        [px + 0.12, -3.5, pz + 0.31],
        [px - 0.2, -4.41 - h, pz + 0.24],
      ],
      (t) => (0.53 + 0.35 * h) * (1 - t) ** 1.48 + 0.008,
      basalt,
      0,
      5,
      7,
      0.16,
    )
  }
  for (const block of shelves) {
    const { x, z, y, rx, rz } = block
    function edge(a, t, h) {
      const r = shelfScale(block, a) * t
      return [x + rx * r * cos(a), h, z + rz * r * sin(a)]
    }
    cave.patch(
      64,
      12,
      (s, t) => {
        const a = s * tau
        const layer =
          0.065 * sin(17 * t + sin(5 * a)) + 0.07 * sin(17 * a + sin(11 * t)) + 0.035 * sin(28 * a + 5 * t)
        return edge(
          a,
          1 + (1 - t) * 0.104 + sin(PI * t) * (layer - 0.044 * rand()),
          mix(bed - 0.18, y - 0.065, t),
        )
      },
      (s, t) => shade(slate, 0.34 + 0.65 * t + 0.11 * sin(s * tau * 13)),
    )
    cave.patch(
      64,
      7,
      (s, t) => edge(s * tau, 1 - t, y - 0.065 * (1 - t) + 0.081 * rand() * sin(PI * t)),
      slate,
    )
    for (let i = 0; i < 54; i++) {
      const a = rand() * tau,
        r = 0.025 + 0.395 * rand() ** 2
      cave.bulb(edge(a, 0.94, y - 0.032), [r, r * 0.48, r * 0.85], basalt, 0, 6, 0.22, a)
      if (i % 3 === 0)
        cave.bulb(edge(a, 1.02, y - 0.12), [0.016, 0.03 + rand() * 0.09, 0.022], shade(cyan, 0.72), 2, 5)
      if (i % 2 === 0) {
        const q = edge(a, 1.04, bed + 0.09)
        cave.bulb(q, [r * 1.9, r * 1.68, r * 1.4], slate, 0, 7, 0.33, a)
      }
    }
  }
}

// Tapered ribs and smaller, branching filaments sweep towards the same
// focus. The ceiling stays clear of the ladder and the centre aisle.
function ribs(cave, rand) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 4.8 - i * 5.2 + 0.67 * rand(),
        x = chamber.x + s * (i === 5 ? 9 : 10.85)
      const points = [
        [x, bed - 1, z + 1.5],
        [x - s * 0.42, bed + 2.6, z + 0.57],
        [x - s * 1.94, bed + 6.6, z - 0.82],
        [x - s * 4.6, -4.76, z - 1.6],
        [x - s * 7.2, -4.11, z - 2.24],
        [x - s * 9.15, -3.15, z - 3.1],
      ]
      cave.tube(
        points,
        (t) => 0.055 + 0.89 * (1 - t) ** 0.8,
        (u, t) => shade(bone, 0.49 + 0.18 * sin(u * tau * 5 + 4 * t)),
        1,
        30,
        16,
        0.146,
      )
      for (let j = 0; j < 7; j++) {
        const a = (tau * j) / 7
        const strand = points.map(([u, v, w], k) => [
          u + s * 0.79 * cos(a + k * 0.38) * (1 - k / 6),
          v + 0.35 * sin(a + k * 0.18),
          w + 0.85 * sin(a + k * 0.38) * (1 - k / 6),
        ])
        cave.tube(strand, (t) => 0.038 + 0.13 * (1 - t), j === 3 ? bone : tendon, 1, 18, 6, 0.1)
      }
      for (let j = 0; j < 11; j++) {
        const f = j / 11
        const a = [x - s * (1.85 + 4.57 * f), -7.9 + 3.99 * f, z - 0.57 - f]
        const len = 0.21 + rand() ** 2 * 2.7
        const b = [a[0] - s * (0.65 + rand()), a[1] - len, a[2] - 0.96]
        if (j % 4 === 0)
          cave.tube(
            [a, [a[0] - s * 0.3, a[1] - len * 0.76, a[2] - 0.5], b],
            (t) => 0.28 * (1 - t) ** 1.5 + 0.004,
            bone,
            1,
            9,
            8,
            0.08,
          )
        else {
          b[0] = a[0] + 0.15
          cave.tube(
            [a, [a[0] - 0.12, a[1] - 0.52 * len, a[2] + 0.15], b],
            (t) => 0.048 * (1 - t) + 0.009,
            basalt,
            1,
            7,
            5,
          )
          if (rand() < 0.68) cave.bulb(b, [0.042, 0.125, 0.043], z < -12 ? ember : cyan, 2, 6)
        }
      }
    }
  }
}

function presence(cave, rand, eye) {
  const { x, y, z } = iris
  function loop(a, r, d = 0) {
    return [x + 3.34 * cos(a) * r, y + 2.36 * sin(a) * r * (0.73 + 0.27 * Math.abs(sin(a))), z + d]
  }
  // The socket overhangs a convex iris. Its shape and edges are visible
  // in profile, in the pool and through the gaps between spines.
  const disc = new T.RingGeometry(0.00001, 1, 112, 26)
  const pos = disc.attributes.position,
    uv = disc.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = pos.getY(i)
    uv.setXY(i, u, v)
    pos.setXYZ(i, x + 3.34 * u, y + 2.36 * v * (0.73 + 0.27 * Math.abs(v)), z + 0.87 * (1 - u * u - v * v))
  }
  for (let k = 0; k < 11; k++) {
    const d = k / 10
    cave.patch(
      128,
      12,
      (u, v) => {
        const a = u * tau,
          b = v * tau
        const r =
          1.018 +
          0.78 * d +
          0.045 * sin(a * 7 + d * 4) +
          0.034 * sin(a * 19 + d * 11) +
          (0.061 + d * 0.044) * cos(b)
        return loop(a, r, 0.18 + 0.21 * sin(a * 5 + 4 * d) + (0.17 + 0.37 * d) * sin(b) - d * 0.63)
      },
      (u, t) => shade(k % 3 === 0 ? bone : tendon, 0.48 + 0.24 * sin(4 * tau * t + u * 50)),
      1,
    )
  }
  for (let i = 0; i < 96; i++) {
    const a = (tau * i) / 96,
      f = rand(),
      k = rand() - 0.5
    const path = [
      loop(a, 1.14, 0.11),
      loop(a + 0.05, 1.53, 0.39),
      loop(a + k * 0.17, 1.95, -0.31),
      loop(a + 0.18 * k, 2.4 + rand() * 0.65, -1.7),
      loop(a + k * 0.28, 3.8, -3.4),
    ]
    cave.tube(
      path,
      (t) => (0.082 + 0.24 * f) * (0.21 + sin(PI * t)),
      i % 3 === 0 ? bone : tendon,
      1,
      16,
      8,
      0.1,
    )
    if (i % 3 === 0) {
      const path = [
        loop(a, 1.78, -0.52),
        loop(a + 0.17, 1.65, 0.78),
        loop(a + 0.24, 1.44, 1.24),
        loop(a + 0.28, 1.17, 1.35 + f * 0.79),
      ]
      cave.tube(
        path,
        (t) => 0.34 * (1 - t) ** 1.32 + 0.004,
        shade(bone, 0.41 + rand() * 0.72),
        1,
        15,
        10,
        0.12,
      )
    }
    const p = loop(a, 1.08 + f * 0.24, 0.34 + 0.21 * sin(a * 5))
    cave.bulb(p, [0.033, 0.036, 0.038], shade(ember, 0.38 + f), 2, 5)
  }
  for (let i = 0; i < 30; i++) {
    const s = i % 2 ? 1 : -1
    const anchor = loop(s * (0.55 + rand() * 1.14) + (s < 0 ? PI : 0), 1.29, -0.19)
    const end = [x + s * (5.2 + rand() * 6.41), bed - 0.58, z + rand() * 14]
    const path = [
      anchor,
      [x + 4.2 * s, y + rand() - 0.52, z + 0.65],
      [x + 5.25 * s, y - 1.35, z + 1.51],
      [end[0], bed + rand() * 2.2, end[2] - 1.5],
      end,
    ]
    cave.tube(path, (t) => 0.08 + 0.31 * (1 - t) ** 0.9, i % 3 ? tendon : bone, 1, 21, 9, 0.16)
  }
  const m = new T.Mesh(disc, eye)
  m.renderOrder = 1
  return m
}

function colonies(cave, rand) {
  // Fans of light-sensitive filaments grow towards the open water.
  for (const block of shelves) {
    for (let i = 0; i < 5; i++) {
      const a = rand() * tau
      const scale = 0.86 * shelfScale(block, a)
      const x = block.x + block.rx * scale * cos(a),
        z = block.z + block.rz * scale * sin(a)
      const base = [x, block.y - 0.12, z]
      const size = 0.27 + 0.56 * rand(),
        glow = z < -15 ? ember : cyan
      for (let j = 0; j < 12; j++) {
        const u = (rand() - 0.5) * size,
          v = (rand() - 0.5) * size
        const h = size * (0.35 + 0.75 * rand())
        const tip = [x + u, block.y + h, z + v]
        const stem = [base, [x + u * 0.36, block.y + h * 0.4, z + v * 0.39], tip]
        cave.tube(stem, (t) => 0.006 + 0.031 * (1 - t), basalt, 1, 6, 5)
        const k = 0.017 + rand() * 0.028
        cave.bulb(tip, [k, 2.12 * k, k], shade(glow, 0.22 + 1.94 * rand() ** 3), 2, 6)
      }
    }
  }
  // Barnacle-like growths, mineral teeth and lights along the waterline.
  for (let i = 0; i < 64; i++) {
    const side = i % 2 ? -1 : 1,
      z = 5.81 - rand() * 27
    const x = chamber.x + side * (4.83 + rand() * 5.13)
    const warm = z < -14 && rand() > 0.41
    const glow = warm ? ember : cyan
    const size = 0.13 + rand() ** 2 * 1.11
    for (let j = 0; j < 8; j++) {
      const r = 0.045 + size * rand() * 0.24,
        h = r * (1.6 + rand() * 6.31)
      const u = x + 0.61 * rand(),
        v = z + rand() * 0.7
      cave.tube(
        [
          [u, bed - 0.15, v],
          [u, bed + 0.3 * h, v],
          [u - side * 0.37 * h, bed + h, v + 0.12 * h],
        ],
        (t) => 0.005 + r * (1 - t) ** 1.3,
        slate,
        0,
        6,
        6,
        0.19,
      )
    }
    for (let j = 0; j < 10; j++) {
      const u = x - side * (0.25 + rand()),
        v = z + rand() * 1.75,
        h = 0.24 + size * rand() * 0.99
      const point = [u - side * 0.19, bed + h, v + 0.12]
      cave.tube(
        [[u, bed, v], [u + 0.04, bed + h * 0.67, v + 0.1], point],
        (t) => 0.012 + 0.036 * (1 - t),
        basalt,
        1,
        5,
        5,
      )
      const r = 0.026 + 0.06 * rand()
      cave.bulb(point, [r, 1.49 * r, r], shade(glow, 0.18 + rand() ** 2 * 1.49), 2, 6)
    }
  }
  for (let i = 0; i < 450; i++) {
    const a = tau * rand(),
      r = 0.16 + 0.72 * rand(),
      s = 0.047 + rand() ** 3 * 0.49
    const x = chamber.x + 12 * r * cos(a),
      z = chamber.z + 18.75 * r * sin(a)
    if (Math.abs(x - chamber.x) < 2.8) continue
    cave.bulb([x, bed + 0.03, z], [s, s * rand() * 0.91, s * 1.21], basalt, 0, 6, 0.31, a)
  }
}

function spores(rand, params, small) {
  const g = new T.BufferGeometry(),
    points = []
  for (let i = 0; i < (small ? 1300 : 3100); i++) {
    const shaft = i % 5 === 0
    points.push(
      mouth.x + (rand() - 0.5) * (shaft ? 2.73 : 21),
      bed + rand() * (shaft ? 15.6 : 10.8),
      shaft ? mouth.z + 2.57 * (rand() - 0.5) : 7 - rand() * 34,
    )
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  const m = new T.ShaderMaterial({
    uniforms: params,
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float seconds;
      varying vec3 color0;
      void main(){
        float id=float(gl_VertexID);
        vec3 p=position+.23*vec3(sin(id+.37*seconds),sin(3.*id+.68*seconds),cos(.52*seconds+id));
        float twinkle=.63+.37*sin(id+seconds*.67);
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(34.*twinkle/max(.5,-v.z),1.,12.);
        color0=mix(vec3(.11,.87,1.),vec3(1.,.24,.036),smoothstep(11.,20.,-p.z))*twinkle*twinkle*smoothstep(.32,1.9,-v.z);
      }`,
    fragmentShader: `varying vec3 color0;void main(){float r=distance(gl_PointCoord,vec2(.5));gl_FragColor=vec4(color0,.92*exp(-19.*r*r));}`,
  })
  return new T.Points(g, m)
}

function spray(rand, params, small) {
  const velocities = []
  for (let i = 0; i < (small ? 210 : 420); i++) {
    const a = rand() * tau,
      speed = 1.5 + rand() * 2.9
    velocities.push(speed * cos(a), 3.7 + rand() ** 1.3 * 4.4, speed * sin(a))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(velocities, 3))
  const origin = { value: new T.Vector3(0, 0, -2) }
  const m = new T.ShaderMaterial({
    uniforms: { origin, seconds: params.seconds },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec3 origin;uniform float seconds;
      varying float glint;
      void main(){
        float id=float(gl_VertexID);
        float t=seconds-origin.z-.082*fract(.68*id);
        vec3 p=vec3(origin.x,${waterLevel},origin.y)+position*t;
        p.y-=6.9*t*t;
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((3.5+8.*fract(id*.37))/max(.5,-v.z),1.,12.);
        glint=smoothstep(.04,.18,t)*(1.-smoothstep(.42,.93,t))*(.36+.33*sin(id));
      }`,
    fragmentShader: `
      varying float glint;
      void main(){
        vec2 d=(gl_PointCoord-.5)*vec2(1.7,1.);
        gl_FragColor=vec4(.34,.81,1.,glint*exp(-dot(d,d)*15.));
      }`,
  })
  const points = new T.Points(g, m)
  points.frustumCulled = false
  points.visible = false
  return { points, origin }
}

export function fracture() {
  const rand = rng(7315)
  const above = batch(),
    below = batch()
  rupture(above, below, rand)
  return { top: above.geometry(), shaft: below.geometry(), rand }
}

export function cavern(scene, shared, small) {
  const { top, shaft, rand } = fracture()
  const { params, shell, eye, lake, lids } = caveMaterials(shared)
  const below = batch()
  strata(below, rand)
  ribs(below, rand)
  colonies(below, rand)
  const under = new T.Group(),
    room = new T.Group()
  room.add(presence(below, rand, eye), lids, new T.Mesh(below.geometry(), shell), lake)
  const burst = spray(rand, params, small)
  room.add(burst.points)
  under.add(new T.Mesh(shaft, shell), room, spores(rand, params, small))
  under.renderOrder = 1
  const lip = new T.Mesh(top, shell)
  lip.castShadow = true
  scene.add(under, lip)
  function update(camera, options) {
    // Outside this cone even a ray skimming both sides of the shaft
    // hits its wall. Skip the entire lower room from the distant hall.
    const { x, y, z } = camera.position
    room.visible = y < 0 || Math.hypot(x - mouth.x, z - mouth.z) < 3 + 2 * y
    burst.points.visible = shared.timer.value - burst.origin.value.z < 1.1
    camera.getWorldDirection(params.gaze.value)
    params.viewer.value.copy(camera.position)
    params.below.value = Number(camera.position.y < 0)
    params.shafts.value = Number(options.shafts)
    params.torch.value = Number(options.torch)
  }
  function splash(p, impact) {
    if (impact) burst.origin.value.set(p.x, p.z, shared.timer.value)
    if (p.y < waterLevel + 2) params.rippleOrigin.value.set(p.x, p.z, shared.timer.value)
  }
  return { under, lake, update, splash }
}
