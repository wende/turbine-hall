import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const bays = [-15, -10, -5, 0, 5, 10, 15]
export const sunDir = new T.Vector3(-0.74, 0.335, -0.65).normalize()
export const fanY = 5.65
export const eye = 1.63
export const machines = [-10, -1.6, 14.37]
export const desktopViews = [
  [1.35, 1.58, 12.85, -3.2, 2.4, -9],
  [-3.76, 1.36, 2.4, 1.4, 3.12, -11.2],
  [5.3, 5.25, -9.6, -7.5, 2.65, 3.5],
  [-2.45, 1.42, -12.68, 0.3, 2.37, 5.65],
  [-0.13, 1.33, 2.26, 2.04, 1.72, -1.43],
  [-0.52, 1.63, 3.54, -0.74, -0.59, -0.34],
  [-0.68, -12.77, -0.7, -0.68, -9.6, -21],
]
// Pull back to keep the valve and the end bearing in a portrait frame.
export const portraitViews = {
  4: [-1.45, 1.39, 3.4, 2.82, 1.48, -0.51],
  5: [-0.86, 1.63, 4.78, -1.01, -1.62, -0.34],
}

export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function merge(gs) {
  const geo = mergeGeometries(gs, false)
  for (const g of gs) g.dispose()
  return geo
}

// Inward-facing receiving surfaces. UVs are in metres, independent of atlas UVs.
export function receivers() {
  const groups = {}
  const add = (key, geo) => (groups[key] ??= []).push(geo)
  function quad(k, pts, n, axes = [0, 1]) {
    const g = new T.BufferGeometry()
    const [a, b, c] = pts.map((p) => new T.Vector3(...p))
    const right =
      b
        .sub(a)
        .cross(c.sub(a))
        .dot(new T.Vector3(...n)) > 0
    g.setIndex(right ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])
    g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3))
    g.setAttribute(
      'uv',
      new T.Float32BufferAttribute(
        pts.flatMap((p) => axes.map((i) => p[i])),
        2,
      ),
    )
    g.computeVertexNormals()
    add(k, g)
  }
  function side(k, x, y, Y, z, Z) {
    quad(
      k,
      [
        [x, y, z],
        [x, Y, z],
        [x, Y, Z],
        [x, y, Z],
      ],
      [-x, 0, 0],
      [2, 1],
    )
  }
  function end(k, z, x, X, y, Y) {
    quad(
      k,
      [
        [x, y, z],
        [X, y, z],
        [X, Y, z],
        [x, Y, z],
      ],
      [0, 0, -z],
    )
  }
  function plane(k, y, x, X, z, Z, sign = 1) {
    quad(
      k,
      [
        [x, y, z],
        [X, y, z],
        [X, y, Z],
        [x, y, Z],
      ],
      [0, sign, 0],
      [0, 2],
    )
  }
  plane('slabs', 0, -8, 8, -17.5, 17.5)
  plane('deck', 3.65, 4.6, 8, -17.5, 17.5)
  plane('under', 3.48, 4.6, 8, -17.5, 17.5, -1)
  side('tile', 8, 0, 2.45, -17.5, 17.5)
  side('plaster', 8, 2.45, 6.35, -17.5, 17.5)
  side('brick', 8, 8.35, 9.5, -17.5, 17.5)
  side('tile', -8, 0, 1.15, -17.5, 17.5)
  side('brick', -8, 8.14, 9.5, -17.5, 17.5)
  for (const z of bays) {
    for (const sign of [-1, 1]) {
      const [a, b] = [z + sign * 2, z + sign * 2.5].sort((a, b) => a - b)
      side('brick', -8, 1.15, 8.14, a, b)
      const [c, d] = [z + sign * 1.72, z + sign * 2.5].sort((a, b) => a - b)
      side('brick', 8, 6.35, 8.35, c, d)
    }
    const arc = (i) => [-8, 6 + 2 * Math.sin((i * Math.PI) / 24), z - 2 * Math.cos((i * Math.PI) / 24)]
    for (let i = 0; i < 24; i++) {
      const a = arc(i),
        b = arc(i + 1)
      quad('brick', [a, b, [-8, 8.14, b[2]], [-8, 8.14, a[2]]], [1, 0, 0], [2, 1])
    }
  }
  for (const x of [-8, 8]) {
    quad(
      'roof',
      [
        [x, 9.5, -17.5],
        [0, 12.4, -17.5],
        [0, 12.4, 17.5],
        [x, 9.5, 17.5],
      ],
      [0, -1, 0],
      [0, 2],
    )
  }
  // Square-to-round brickwork around the central exhaust.
  const at = (i, outer) => {
    const a = (2 * Math.PI * i) / 64,
      x = Math.cos(a),
      y = Math.sin(a)
    const s = outer ? 3.5 / Math.max(Math.abs(x), Math.abs(y)) : 3.06
    return [s * x, fanY + s * y, -17.5]
  }
  for (let i = 0; i < 64; i++) quad('plaster', [at(i, 0), at(i, 1), at(i + 1, 1), at(i + 1, 0)], [0, 0, 1])
  end('tile', -17.5, -8, 8, 0, fanY - 3.5)
  end('plaster', -17.5, -8, -3.5, fanY - 3.5, fanY + 3.5)
  end('plaster', -17.5, 3.5, 8, fanY - 3.5, fanY + 3.5)
  end('brick', -17.5, -8, 8, 9.15, 9.5)
  end('plaster', 17.5, -8, 8, 2.45, 9.5)
  end('tile', 17.5, -8, 8, 0, 2.45)
  for (const z of [-17.5, 17.5]) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-8, 9.5, z, 8, 9.5, z, 0, 12.4, z], 3))
    g.setAttribute('uv', new T.Float32BufferAttribute([-8, 9.5, 8, 9.5, 0, 12.4], 2))
    g.setIndex(z > 0 ? [2, 1, 0] : [0, 1, 2])
    g.computeVertexNormals()
    add('brick', g)
  }
  return Object.fromEntries(Object.entries(groups).map(([k, gs]) => [k, merge(gs)]))
}

// Simplified opaque casters used for indirect transport only.
export function occluders() {
  const list = []
  function block(x, y, z, w, h, d) {
    list.push(new T.BoxGeometry(w, h, d).translate(x, y, z))
  }
  for (const z of bays) {
    for (let j = 1; j <= 5; j++) block(-8, 3.9, z - 2 + (j * 2) / 3, 0.1, 5.6, 0.05)
    for (let j = 1; j <= 5; j++) block(-8, 1.15 + j * 0.97, z, 0.1, 0.05, 4)
    for (let j = 1; j <= 3; j++) block(8, 7.35, z - 1.72 + j * 0.86, 0.12, 2, 0.07)
    block(-7.73, 1.1, z, 0.45, 0.16, 4.4)
  }
  for (let z = -17.5; z <= 17.5; z += 5) {
    block(-7.69, 4.7, z, 0.6, 9.4, 0.8)
    block(4.81, 4.7, z, 0.38, 9.4, 0.38)
    block(0, 9.28, z, 16, 0.22, 0.28)
  }
  block(0, 8.28, -4.75, 14, 0.91, 0.66)
  block(0, 8.28, -6.45, 14, 0.91, 0.66)
  block(3.78, 1.33, 7.35, 1.45, 2.66, 4.67)
  for (const z of machines) {
    block(3.35, 0.35, z, 2.36, 0.7, 3.8)
    block(3.35, 1.43, z, 1.96, 1.86, 3.26)
  }
  for (let j = 0; j < 12; j++) {
    const a = (2 * Math.PI * j) / 12
    list.push(new T.BoxGeometry(2.4, 0.51, 0.28).translate(1.7, 0, 0).rotateZ(a).translate(0, fanY, -17.63))
  }
  return merge(list)
}
