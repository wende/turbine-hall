import * as T from 'three'
import { desktopViews, portraitViews, eye } from './building.js'
const clamp = T.MathUtils.clamp

export class Walker {
  keys = new Set()
  joy = new T.Vector2()
  pos = new T.Vector3()
  velocity = new T.Vector2()
  pitch = 0
  yaw = 0
  gait = 0
  stride = 0
  bob = 0
  constructor(view, colliders, step) {
    this.view = view
    this.blocks = colliders
    this.step = step
    this.cam = view.camera
    this.cam.rotation.order = 'YXZ'
    this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
    this.snap(0)
  }
  snap(i) {
    const portrait = innerWidth < innerHeight
    const data = (portrait && portraitViews[i]) || desktopViews[i]
    this.pos.fromArray(data)
    this.yaw = Math.atan2(data[0] - data[3], data[2] - data[5])
    this.pitch = Math.atan2(data[4] - data[1], Math.hypot(data[0] - data[3], data[2] - data[5]))
    if (portrait && i === 0) this.yaw += 0.019
    this.stop()
    this.place()
  }
  stop() {
    this.keys.clear()
    this.joy.set(0, 0)
    this.velocity.set(0, 0)
    this.bob = 0
  }
  look(dx, dy) {
    this.yaw -= dx
    this.pitch = clamp(this.pitch - dy, -1.47, 1.47)
  }
  place() {
    this.cam.position.copy(this.pos)
    this.cam.position.y += this.bob * 0.032 * Math.sin(this.gait * 2)
    this.cam.rotation.set(
      this.pitch + 0.003 * this.bob * Math.cos(this.gait * 2),
      this.yaw,
      this.bob * 0.008 * Math.sin(this.gait),
      'YXZ',
    )
  }
  // The stair landing is part of the upper floor and accessible only through
  // the break in the rail. Swept movement uses short steps so rails stay solid.
  tryStep(x, z) {
    if (x < -7.05 || x > 6.57 || Math.abs(z) > 16.82) return
    const onStairs = this.stairs
    const lower = this.pos.y < 2.1 && !onStairs
    const inFlight = x > 3.24 && x < 4.31 && z >= 4.37 && z <= 10.76
    const onLanding = z >= 3.06 && z <= 4.39 && x >= 3.24
    let stairs = onStairs,
      top = !lower && !onStairs
    if (lower) {
      if (inFlight && this.pos.z > 10.55) stairs = true
      else if (x > 2.76 && x < 4.75 && z < 10.71 && z > 2.61) return
    } else if (onStairs) {
      if (z > 10.76) stairs = false
      else if (onLanding) {
        stairs = false
        top = true
      } else if (!inFlight) return
    } else {
      if (inFlight && this.pos.z < 4.45 && this.pos.x < 4.55) {
        stairs = true
        top = false
      } else if (x < 4.96 && !onLanding) return
    }
    const level = top ? 1 : 0
    if (!stairs) {
      for (const b of this.blocks) {
        if (b.level !== level) continue
        if (Math.abs(x - b.x) < b.rx + 0.205 && Math.abs(z - b.z) < b.rz + 0.205) return
      }
    }
    this.stairs = stairs
    this.pos.x = x
    this.pos.z = z
    this.floor = stairs ? clamp((10.61 - z) / 5.96, 0, 1) * 3.65 : top ? 3.65 : 0
  }
  begin() {
    this.stairs = this.pos.x > 3.22 && this.pos.x < 4.32 && this.pos.z > 4.42 && this.pos.z < 10.68
    this.floor = this.stairs ? this.pos.y - eye : this.pos.y > 4 ? 3.65 : 0
  }
  update(dt) {
    const key = (k) => Number(this.keys.has(k))
    this.look(
      (key('ArrowRight') - key('ArrowLeft')) * dt * 1.6,
      (key('ArrowDown') - key('ArrowUp')) * dt * 1.2,
    )
    const input = new T.Vector2(
      key('KeyD') - key('KeyA') + this.joy.x,
      key('KeyS') - key('KeyW') + this.joy.y,
    )
    input.clampLength(0, 1).multiplyScalar(key('ShiftLeft') || key('ShiftRight') ? 4.7 : 2.55)
    input.rotateAround({ x: 0, y: 0 }, -this.yaw)
    this.velocity.lerp(input, 1 - Math.exp(-dt * 13))
    const ox = this.pos.x,
      oz = this.pos.z
    const n = Math.max(1, Math.ceil((this.velocity.length() * dt) / 0.05))
    for (let i = 0; i < n; i++) {
      this.tryStep(this.pos.x + (dt * this.velocity.x) / n, this.pos.z)
      this.tryStep(this.pos.x, this.pos.z + (dt * this.velocity.y) / n)
    }
    this.pos.y = T.MathUtils.damp(this.pos.y, eye + this.floor, 13, dt)
    const distance = Math.hypot(this.pos.x - ox, this.pos.z - oz)
    this.stride += distance
    this.gait += distance * 3.84
    this.bob = T.MathUtils.damp(
      this.bob,
      this.motion ? Math.min(1, distance / Math.max(0.001, dt) / 2.3) : 0,
      8,
      dt,
    )
    if (this.stride > 0.82) {
      this.stride = 0
      this.step()
    }
    this.place()
  }
}

// A slow, continuous walk. Unwrapped angles keep the turn by the fan smooth.
const route = [
  [0, 1.35, 1.58, 12.85, 0.208, 0.037],
  [5, 0.49, 1.55, 9.46, 0.44, 0.087],
  [10, -1.5, 1.42, 5.87, 0.74, 0.147],
  [15, -2.62, 1.63, 2.61, 0.14, 0.133],
  [20, -1.74, 1.61, -1.92, -0.68, 0.125],
  [25, -0.68, 1.38, -5.51, -0.47, 0.207],
  [30, -0.3, 1.57, -9.81, -0.09, 0.472],
  [35, -2.47, 1.54, -12.94, 1.41, 0.199],
  [40, -2.94, 1.61, -12.22, 2.86, 0.119],
  [44, -2.39, 1.53, -9.41, 3.31, 0.04],
  [48, -1.93, 1.48, -6.29, 3.29, 0.087],
]
export function tourPose(walker, t) {
  const i = Math.max(
    0,
    route.findLastIndex((f) => f[0] < t),
  )
  const a = route[Math.max(0, i - 1)],
    b = route[i],
    c = route[i + 1],
    d = route[Math.min(route.length - 1, i + 2)]
  const f = (t - b[0]) / (c[0] - b[0])
  function interp(k) {
    const u = b[k],
      v = c[k],
      s = (v - a[k]) * 0.5,
      h = (d[k] - u) * 0.5
    return u + f * (s + f * (3 * (v - u) - 2 * s - h + f * (2 * (u - v) + s + h)))
  }
  walker.pos.set(interp(1), interp(2), interp(3))
  walker.yaw = interp(4)
  walker.pitch = interp(5)
  walker.place()
}
