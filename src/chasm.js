import * as T from 'three'

// All dimensions are metres in the same world as the turbine hall.
export const mouth = { x: -0.68, z: -0.32, rx: 2.12, rz: 2.03 }
export const bed = -14.4
export const waterLevel = bed + 0.115
export const ladder = { x: -2.42, z: mouth.z, exit: -3.55 }
export const chamber = { x: mouth.x, z: -9.6, rx: 13.8, rz: 20.5 }
export const iris = { x: mouth.x, y: bed + 5.88, z: -24.1 }
const steps = 80
const tau = Math.PI * 2
const { x, z, rx, rz } = mouth
export const rim = Array.from({ length: steps }, (_, i) => {
  const a = (i * tau) / steps
  const r =
    1 +
    0.069 * Math.sin(5 * a + 0.1) +
    0.035 * Math.sin(9 * a) +
    0.05 * Math.sin(31 * a + 1.6) +
    0.026 * Math.cos(21 * a)
  return [x + rx * r * Math.cos(a), z + rz * r * Math.sin(a)]
})

// Exact ray/polygon intersection, using the same two edge vertices as the slab.
export function breachDistance(px, pz) {
  const u = (px - x) / rx,
    v = (pz - z) / rz
  const i = Math.floor((Math.atan2(v, u) / tau + 1) * steps) % steps
  const [ax, az] = rim[i],
    [bx, bz] = rim[(i + 1) % steps]
  const dx = bx - ax,
    dz = bz - az
  const t = ((ax - x) * dz - (az - z) * dx) / ((px - x) * dz - (pz - z) * dx)
  return Number.isFinite(t) ? Math.hypot(px - x, pz - z) * (1 - t) : -2
}

// Triangulate the existing planar lightmap chart around the new opening.
// Interpolating its original pair of UV sets keeps the surrounding bake intact.
export function cutSlab(g) {
  const points = [[-8, -17.5], [8, -17.5], [8, 17.5], [-8, 17.5], ...rim]
  const v = points.map((p) => new T.Vector2(...p))
  const faces = T.ShapeUtils.triangulateShape(v.slice(0, 4), [v.slice(4)])
  const pos = g.attributes.position
  for (const name of ['uv', 'uv2']) {
    const uv = g.attributes[name]
    const values = points.flatMap(([px, pz]) => {
      for (let i = 0; i < 6; i += 3) {
        const ids = Array.from(g.index.array.slice(i, i + 3))
        const tri = ids.map((index) => new T.Vector3().fromBufferAttribute(pos, index))
        const b = T.Triangle.getBarycoord(new T.Vector3(px, 0, pz), ...tri, new T.Vector3())
        if (b.x < -0.00001 || b.y < -0.00001 || b.z < -0.00001) continue
        const [a, c, d] = ids.map((index) => new T.Vector2().fromBufferAttribute(uv, index))
        return a.multiplyScalar(b.x).addScaledVector(c, b.y).addScaledVector(d, b.z).toArray()
      }
      throw Error('Breach outside the floor chart')
    })
    g.setAttribute(name, new T.Float32BufferAttribute(values, 2))
  }
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      points.flatMap(([x, z]) => [x, 0, z]),
      3,
    ),
  )
  g.deleteAttribute('normal')
  g.setIndex(faces.flatMap(([a, b, c]) => [a, c, b]))
  g.computeVertexNormals()
}

// Rock shelves form two traversable paths to the far bank. Heights are
// measured from the submerged floor. The same outlines drive collision.
export const shelves = [
  [-4.3, -4.25, 2.1, 1.8, 0.72],
  [-5.95, -7.65, 2.38, 2.14, 1.98],
  [-5.15, -11.92, 2.08, 2.32, 3.32],
  [-4.62, -15.86, 2.4, 1.85, 2.05],
  [3.83, -5.7, 1.9, 1.54, 1.28],
  [5.26, -8.93, 2.12, 2.06, 2.67],
  [5.08, -12.1, 1.82, 1.98, 1.46],
  [2.78, -15.6, 1.77, 2.05, 0.78],
  [-0.69, -19.5, 4.32, 2.65, 1.44],
  [-0.73, -21.6, 3.12, 2.04, 2.8],
  [-5.7, 2.3, 1.9, 2.2, 1.47],
  [3.8, 2.8, 1.7, 1.94, 0.76],
].map(([x, z, rx, rz, h], i) => ({ x, z, rx, rz, y: bed + h, i }))

export function shelfScale(s, a) {
  return 1 + 0.056 * Math.sin(5 * a + s.i * 7) + 0.035 * Math.sin(9 * a + 2 * s.i) + 0.019 * Math.cos(13 * a)
}
export function caveFloor(x, z) {
  let y = bed
  for (const s of shelves) {
    const u = (x - s.x) / s.rx,
      v = (z - s.z) / s.rz
    if (Math.abs(u) > 1.12 || Math.abs(v) > 1.12) continue
    if (Math.hypot(u, v) <= shelfScale(s, Math.atan2(v, u))) y = Math.max(y, s.y)
  }
  return y
}
export function insideCave(x, z) {
  return ((x - chamber.x) / 10.25) ** 2 + ((z - chamber.z) / 17.36) ** 2 < 1 && z > -22.27
}
