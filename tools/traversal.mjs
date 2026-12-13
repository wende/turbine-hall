import assert from 'node:assert/strict'
import * as T from 'three'
import { Walker } from '../src/motion.js'
import { eye } from '../src/building.js'
import { bed, breachDistance, ladder, shelves } from '../src/chasm.js'

export function checkTraversal(blocks) {
  function checkAt(fps) {
    const impacts = []
    const w = new Walker({ camera: new T.PerspectiveCamera() }, blocks, (kind) => impacts.push(kind))
    function advance(seconds) {
      for (let i = 0; i < Math.round(fps * seconds); i++) w.update(1 / fps)
    }
    const atFloor = (y) => assert(w.grounded && Math.abs(w.pos.y - eye - y) < 0.001, 'feet on floor at ' + y)
    w.begin()
    w.jump()
    advance(0.33)
    const v = w.vertical
    assert(w.pos.y > eye + 0.9 && !w.grounded, 'jump clears a low obstacle')
    w.jump()
    assert.equal(w.vertical, v, 'cannot jump again in the air')
    advance(0.7)
    atFloor(0)
    w.snap(2)
    w.begin()
    w.jump()
    advance(1)
    atFloor(3.65)
    // The wooden cable drum in the aisle can be vaulted or jumped onto.
    for (const jump of [false, true]) {
      w.reset()
      w.pos.set(-2.21, eye, 7.16)
      w.yaw = Math.PI / 2
      w.begin()
      assert.equal(w.action(), 'ledge')
      if (jump) {
        w.jump()
        w.keys.add('KeyW')
        advance(0.65)
        w.stop()
      } else w.climb()
      advance(0.78)
      atFloor(0.65 * 1.38)
      w.keys.add('KeyS')
      advance(1.25)
      atFloor(0)
    }
    // The first view leads into the hole with just forward movement.
    w.snap(0)
    w.begin()
    w.keys.add('KeyW')
    advance(6.7)
    w.stop()
    atFloor(bed)
    w.snap(5)
    w.begin()
    assert.equal(w.action(), 'dive')
    w.jump()
    advance(1.12)
    assert(w.underground && !w.grounded && breachDistance(w.pos.x, w.pos.z) < -0.18)
    const height = w.pos.y
    w.stop()
    w.begin()
    assert.equal(w.pos.y, height, 'opening the menu preserves the fall')
    advance(1.6)
    atFloor(bed)
    assert.equal(impacts.filter((k) => k === 'splash').length, 2)
    w.keys.add('KeyA')
    advance(0.44)
    w.stop()
    assert.equal(w.action(), 'up')
    w.climb()
    advance(2.4)
    assert.equal(w.action(), 'release')
    assert(w.pos.y < 0 && w.pos.y > bed + eye)
    w.stop()
    w.begin()
    advance(2.7)
    atFloor(0)
    assert.equal(w.pos.x, ladder.exit)
    assert(breachDistance(w.pos.x, w.pos.z) > 0.4)
    assert.equal(w.action(), 'down')
    w.climb()
    advance(1.8)
    w.jump()
    advance(2)
    atFloor(bed)
    assert.equal(w.action(), 'up')
    // Walk the flooded aisle. Each of the final two steps must be climbed.
    w.snap(6)
    w.begin()
    w.keys.add('KeyW')
    advance(7.1)
    w.stop()
    atFloor(bed)
    assert.equal(w.action(), 'ledge')
    w.climb()
    advance(0.71)
    atFloor(shelves[8].y)
    w.keys.add('KeyW')
    advance(1.2)
    w.stop()
    assert.equal(w.action(), 'ledge')
    w.climb()
    advance(0.71)
    atFloor(shelves[9].y)
    w.keys.add('KeyS')
    advance(2.75)
    atFloor(bed)
    for (const [x, z, id] of [
      [-4.3, -1.96, 0],
      [-5.65, -5.27, 1],
      [-5.15, -9.43, 2],
      [3.83, -3.65, 4],
      [4.43, -6.69, 5],
    ]) {
      w.reset()
      w.pos.set(x, bed + eye, z)
      w.yaw = 0
      w.begin()
      assert.equal(w.action(), 'ledge', 'approach to ledge ' + id)
      w.climb()
      advance(0.7)
      atFloor(shelves[id].y)
    }
  }
  for (const fps of [15, 30, 60, 144]) checkAt(fps)
  console.log('Jump, fall, ladder, both ledge routes, menu resume and upper gallery passed at 15–144 Hz')
}
