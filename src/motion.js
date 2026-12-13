import * as T from 'three'
import { desktopViews, portraitViews, eye } from './building.js'
import { mouth, breachDistance, bed, caveFloor, insideCave, ladder } from './chasm.js'
const { clamp, damp, lerp, smoothstep } = T.MathUtils
const gravity = 13.8
const bodyRadius = 0.205
const stairHeight = (z) => clamp((10.61 - z) / 5.96, 0, 1) * 3.65
const origin = new T.Vector2()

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
    const data = (innerWidth < innerHeight && portraitViews[i]) || desktopViews[i]
    this.pos.fromArray(data)
    this.yaw = Math.atan2(data[0] - data[3], data[2] - data[5])
    this.pitch = Math.atan2(data[4] - data[1], Math.hypot(data[0] - data[3], data[2] - data[5]))
    if (innerWidth < innerHeight && i === 0) this.yaw += 0.019
    this.reset()
    this.place()
  }
  reset() {
    this.stop()
    this.impact = 0
    this.settle = 0
    this.active = false
    this.vertical = 0
    this.grounded = true
    this.traversal = null
    this.diving = false
    this.recoverLook = false
    this.underground = this.pos.y < -4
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
    if (dy) this.recoverLook = false
  }
  place() {
    this.cam.position.copy(this.pos)
    const dip = this.impact * this.settle * Math.exp(-10 * this.settle)
    this.cam.position.y += this.bob * 0.032 * Math.sin(this.gait * 2) - dip
    this.cam.rotation.set(
      this.pitch + 0.003 * this.bob * Math.cos(this.gait * 2) - 0.29 * dip,
      this.yaw,
      this.bob * 0.008 * Math.sin(this.gait),
      'YXZ',
    )
  }
  begin() {
    // Pausing to adjust lights must keep an in-flight jump or climb intact.
    if (this.active) return
    this.active = true
    const { x, y, z } = this.pos
    this.underground = y < -4
    this.stairs = !this.underground && x > 3.22 && x < 4.32 && z > 4.42 && z < 10.68
    this.gallery = !this.stairs && y > 4
    this.floor = this.underground ? caveFloor(x, z) : this.stairs ? stairHeight(z) : this.gallery ? 3.65 : 0
    this.pos.y = this.floor + eye
  }
  nearLadder() {
    const { x, z } = this.pos
    return Math.hypot(x - ladder.x, z - ladder.z) < 1.56 && this.grounded && !this.gallery
  }
  canDive() {
    if (
      this.breachClosed ||
      !this.grounded ||
      this.underground ||
      this.stairs ||
      this.gallery ||
      this.traversal
    )
      return false
    const dx = this.pos.x - mouth.x,
      dz = this.pos.z - mouth.z
    const d = Math.hypot(dx, dz)
    return d < 5.29 && dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw) > 0.81 * d
  }
  support(x, z, top = false) {
    if (this.underground) return caveFloor(x, z)
    let floor = top ? 3.65 : 0
    for (const b of this.blocks) {
      if (b.level !== Number(top)) continue
      const pad = Number.isFinite(b.height) ? 0.065 : bodyRadius
      if (Math.abs(x - b.x) < b.rx + pad && Math.abs(z - b.z) < b.rz + pad) {
        floor = Math.max(floor, b.height)
      }
    }
    return floor
  }
  ledge() {
    if (!this.grounded || this.stairs || this.gallery) return null
    const { x, z } = this.pos,
      dx = -Math.sin(this.yaw),
      dz = -Math.cos(this.yaw)
    for (let d = 0.14; d < 1.17; d += 0.09) {
      const h = this.support(x + dx * d, z + dz * d)
      if (h <= this.floor + 0.24) continue
      const u = x + dx * (d + 0.47),
        v = z + dz * (d + 0.47)
      if (h - this.floor > 1.61 || (this.underground && !insideCave(u, v)) || this.support(u, v) !== h)
        return null
      return new T.Vector3(u, h + eye, v)
    }
    return null
  }
  action() {
    if (this.traversal?.ladder) return this.pos.x < ladder.x + 0.21 && this.pos.y > 0 ? '' : 'release'
    if (!this.grounded || this.traversal) return ''
    if (this.nearLadder()) return this.underground ? 'up' : 'down'
    if (this.ledge()) return 'ledge'
    return this.canDive() ? 'dive' : ''
  }
  jump() {
    if (this.traversal?.ladder) {
      // Drop away from the rungs. At the top, first clear the cut edge.
      if (this.pos.x < ladder.x + 0.21 && this.pos.y > 0) return
      this.traversal = null
      this.underground = this.pos.y < eye
      this.velocity.set(1.7, 0)
      this.vertical = 0
      this.grounded = false
      this.floor = bed
      this.recoverLook = this.pitch < -0.2
      return
    }
    if (!this.grounded || this.traversal) return
    this.diving = this.canDive()
    this.vertical = 5.45
    this.grounded = false
    this.stride = 0
  }
  climb() {
    if (this.traversal?.ladder) {
      this.jump()
      return
    }
    if (!this.grounded || this.traversal) return
    const attach = this.nearLadder()
    const to = attach
      ? new T.Vector3(
          this.underground ? ladder.exit : ladder.x + 0.83,
          this.underground ? eye : bed + eye,
          ladder.z,
        )
      : this.ledge()
    if (!to) return
    this.traversal = { ladder: attach, up: this.underground, from: this.pos.clone(), to, time: 0 }
    this.grounded = false
    this.velocity.set(0, 0)
    this.bob = 0
  }
  advanceClimb(dt) {
    const c = this.traversal
    c.time += dt
    const t = clamp(c.time / (c.ladder ? 4.85 : 0.61), 0, 1)
    if (c.ladder) {
      const x = ladder.x + 0.48
      const a = smoothstep(t, 0, 0.115),
        b = smoothstep(t, 0.886, 1)
      this.pos.x = lerp(lerp(c.from.x, x, a), c.to.x, b)
      this.pos.z = lerp(c.from.z, ladder.z, a)
      const progress = clamp((t - 0.112) / 0.776, 0, 1)
      this.pos.y = lerp(c.from.y, c.to.y, progress)
      if (this.motion) this.pos.y += 0.023 * Math.sin(progress * Math.PI * 42)
      const angle = Math.atan2(Math.sin(Math.PI / 2 - this.yaw), Math.cos(Math.PI / 2 - this.yaw))
      if (t < 0.15) {
        this.yaw += angle * (1 - Math.exp(-dt * 7))
        this.pitch = damp(this.pitch, c.up ? 1.13 : -1.04, 6, dt)
      }
      if (t > 0.8) this.pitch = damp(this.pitch, 0, 4, dt)
    } else {
      this.pos.lerpVectors(c.from, c.to, smoothstep(t, 0.42, 1))
      this.pos.y = lerp(c.from.y, c.to.y, smoothstep(t, 0, 0.72)) + 0.13 * Math.sin(Math.PI * t)
    }
    if (t === 1) {
      this.pos.copy(c.to)
      this.underground = c.to.y < 0
      this.floor = this.pos.y - eye
      this.traversal = null
      this.grounded = true
      this.vertical = 0
      this.step('land')
      this.view.splash?.(this.pos)
    }
    this.place()
  }
  // Resolve each horizontal axis separately so that rock and masonry slide
  // past the player. The gallery level is independent of jump height.
  tryStep(x, z) {
    if (this.underground) {
      if (this.pos.y > -4.68) {
        if (breachDistance(x, z) > -0.19) return
      } else if (!insideCave(x, z)) return
      if (Math.abs(x - ladder.x) < 0.24 && Math.abs(z - ladder.z) < 0.56) return
      const floor = caveFloor(x, z)
      if (floor > this.pos.y - eye + 0.22) return
      if (floor < this.floor - 0.24) this.grounded = false
      this.floor = floor
      this.pos.x = x
      this.pos.z = z
      return
    }
    if (x < -7.05 || x > 6.57 || Math.abs(z) > 16.82) return
    const flight = x > 3.24 && x < 4.31 && z >= 4.37 && z <= 10.76
    const landing = z >= 3.06 && z <= 4.39 && x >= 3.24
    let stairs = this.stairs,
      top = this.gallery
    if (stairs) {
      if (z > 10.76) stairs = false
      else if (landing) {
        stairs = false
        top = true
      } else if (!flight) return
    } else if (top) {
      if (flight && this.pos.z < 4.45 && this.pos.x < 4.55) {
        stairs = true
        top = false
      } else if (x < 4.96 && !landing) return
    } else {
      if (flight && this.pos.z > 10.55) stairs = true
      else if (x > 2.76 && x < 4.75 && z < 10.71 && z > 2.61) return
    }
    const floor = stairs ? stairHeight(z) : this.support(x, z, top)
    if (!stairs && floor > this.pos.y - eye + 0.22) return
    if (floor < this.floor - 0.24) this.grounded = false
    this.stairs = stairs
    this.gallery = top
    this.pos.x = x
    this.pos.z = z
    this.floor = floor
  }
  update(dt) {
    this.settle += dt
    if (this.traversal) {
      this.advanceClimb(dt)
      return
    }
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
    input.rotateAround(origin, -this.yaw)
    const ox = this.pos.x,
      oz = this.pos.z
    // Substep even at rest. Gravity and lip collision should be identical
    // on a slow phone and on a high-refresh desktop.
    const n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n
    for (let i = 0; i < n; i++) {
      const p = this.pos
      if (this.diving) {
        this.velocity
          .set(mouth.x - p.x, mouth.z - p.z)
          .multiplyScalar(3.2)
          .clampLength(0, 5.17)
        if (p.y < -4.68) this.diving = false
      } else this.velocity.lerp(input, 1 - Math.exp(-h * (this.grounded ? 13 : 5.7)))
      this.tryStep(p.x + h * this.velocity.x, p.z)
      this.tryStep(p.x, p.z + h * this.velocity.y)
      if (
        !this.breachClosed &&
        !this.underground &&
        !this.gallery &&
        !this.stairs &&
        p.y + (this.vertical - gravity * h) * h <= eye &&
        this.vertical <= 0 &&
        breachDistance(p.x, p.z) < -0.21
      ) {
        this.underground = true
        this.grounded = false
        this.diving = true
        this.floor = bed
        this.recoverLook = this.pitch < -0.2
      }
      if (!this.grounded) {
        this.vertical -= gravity * h
        p.y += this.vertical * h
        if (!this.gallery && !this.stairs && p.x > 4.44 && p.y > 3.32) {
          p.y = 3.32
          this.vertical = Math.min(this.vertical, 0)
        }
        if (p.y <= this.floor + eye && this.vertical < 0) {
          p.y = this.floor + eye
          this.grounded = true
          this.bob = 0
          const hitWater = this.floor === bed && this.vertical < -10
          this.settle = 0
          this.impact = this.motion ? Math.min(6.7, -this.vertical * 0.36) : 0
          this.step(hitWater ? 'splash' : 'land')
          this.view.splash?.(p, hitWater && this.motion)
          this.vertical = 0
          this.diving = false
          this.recoverLook = false
        }
      } else p.y = eye + this.floor
      if (this.recoverLook && p.y < -2) this.pitch = damp(this.pitch, 0.105, 4.4, h)
    }
    const distance = Math.hypot(this.pos.x - ox, this.pos.z - oz)
    if (this.grounded) {
      this.stride += distance
      this.gait += distance * 3.84
    }
    this.bob = damp(
      this.bob,
      this.motion && this.grounded ? Math.min(1, distance / Math.max(0.001, dt) / 2.3) : 0,
      8,
      dt,
    )
    if (this.stride > 0.82) {
      this.stride = 0
      this.step('walk')
      this.view.splash?.(this.pos)
    }
    this.place()
  }
}

// A slow, continuous walk. Unwrapped angles keep the turn by the fan smooth.
const route = [
  [0, 1.35, 1.58, 12.85, 0.208, 0.037],
  [5, 0.49, 1.55, 9.46, 0.44, 0.087],
  [10, -1.5, 1.42, 5.87, 0.74, 0.147],
  [15, -3.72, 1.63, 2.73, 0.14, 0.133],
  [20, -3.88, 1.61, -1.92, -0.68, 0.125],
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
