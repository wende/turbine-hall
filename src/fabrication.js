import * as T from 'three'
import { merge, rng } from './building.js'
const up = new T.Vector3(0, 1, 0)
const v = ([x, y, z]) => new T.Vector3(x, y, z)

// Batch all fixed parts by finish, preserving a continuous texture scale.
export function workshop(scene, materials) {
  const rand = rng(878),
    parts = {},
    colliders = []
  function part(key, geo, color = 0xffffff, uvScale = 1) {
    const c = new T.Color(color)
    const p = geo.attributes.position,
      t = geo.attributes.uv
    const colors = new Float32Array(p.count * 3)
    const ox = rand() * 4,
      oy = rand() * 4
    for (let i = 0; i < p.count; i++) {
      const dim = 0.98 - 0.38 * Math.exp(-Math.max(0, p.getY(i)) * 5)
      colors[i * 3] = c.r * dim
      colors[i * 3 + 1] = c.g * dim
      colors[i * 3 + 2] = c.b * dim
      t.setXY(i, t.getX(i) * uvScale + ox, t.getY(i) * uvScale + oy)
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (!geo.index) geo.setIndex(Array.from({ length: p.count }, (_, i) => i))
    ;(parts[key] ??= []).push(geo)
  }
  function box(k, x, y, z, w, h, d, c, rot) {
    const g = new T.BoxGeometry(w, h, d)
    const uv = g.attributes.uv
    for (let i = 0; i < 24; i++)
      uv.setXY(i, uv.getX(i) * (i < 8 ? d : w), uv.getY(i) * (i >= 8 && i < 16 ? d : h))
    if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2])
    part(k, g.translate(x, y, z), c)
  }
  function along(g, a, b) {
    const vec = v(b).sub(v(a))
    const center = v(a).lerp(v(b), 0.5)
    return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, vec.normalize())).translate(...center)
  }
  function bar(k, a, b, w, d, c) {
    const len = v(a).distanceTo(v(b)),
      g = new T.BoxGeometry(w, len, d),
      uv = g.attributes.uv
    for (let i = 0; i < 24; i++)
      uv.setXY(i, uv.getX(i) * (i < 8 ? d : w), uv.getY(i) * (i >= 8 && i < 16 ? d : len))
    part(k, along(g, a, b), c)
  }
  function pipe(k, a, b, r, c, segments = 12, r2 = r) {
    const len = v(a).distanceTo(v(b))
    // Turn the shoulders of machined rings and large casings. A real bevel
    // catches a sliver of light even when the end face is in shadow.
    if (
      r === r2 &&
      segments >= 12 &&
      (k === 'machined' || (r > 0.3 && ['metal', 'iron', 'enamel'].includes(k)))
    ) {
      const d = Math.min(0.019, len * 0.16, r * 0.07)
      const h = len / 2
      const profile = [
        [0, -h],
        [r - d, -h],
        [r - d * 0.26, -h + d * 0.26],
        [r, -h + d],
        [r, h - d],
        [r - d * 0.26, h - d * 0.26],
        [r - d, h],
        [0, h],
      ].map(([x, y]) => new T.Vector2(x, y))
      const g = new T.LatheGeometry(profile, segments)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) {
        const { x, y } = profile[i % profile.length]
        uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, y + Math.sign(y) * (r - x))
      }
      part(k, along(g, a, b), c)
      return
    }
    const geo = new T.CylinderGeometry(r2, r, len, segments, 1, false)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (segments + 1)) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, uv.getY(i) * len)
      else uv.setXY(i, uv.getX(i) * 2 * r, uv.getY(i) * 2 * r)
    }
    part(k, along(geo, a, b), c)
  }
  function hoop(k, p, r, t, axis, c, n = 32) {
    const g = new T.TorusGeometry(r, t, 6, n)
    if (axis === 'x') g.rotateY(Math.PI / 2)
    if (axis === 'y') g.rotateX(-Math.PI / 2)
    part(k, g.translate(...p), c, Math.max(0.15, r * 2))
  }
  function wire(k, points, r, c, n = 18, s = 6) {
    const curve = new T.CatmullRomCurve3(points.map(v))
    part(k, new T.TubeGeometry(curve, n, r, s, false), c, Math.min(3, curve.getLength()))
  }
  function block(x, z, w, d, level = 0, height = Infinity) {
    colliders.push({ x, z, rx: w / 2, rz: d / 2, level, height })
  }
  function addMesh(key, geometry) {
    const mat = materials[key]
    mat.vertexColors = true
    const mesh = new T.Mesh(geometry, mat)
    mesh.name = key
    mesh.receiveShadow = true
    mesh.castShadow = !mat.transparent && !mat.isMeshBasicMaterial
    if (mesh.castShadow) mat.shadowSide = T.DoubleSide
    scene.add(mesh)
  }
  function assemble(emit = addMesh) {
    for (const [key, batch] of Object.entries(parts)) {
      emit(key, merge(batch))
      delete parts[key]
    }
  }
  return { part, box, bar, pipe, hoop, wire, block, assemble, rand, colliders }
}
