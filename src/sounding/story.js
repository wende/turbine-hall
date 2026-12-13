import * as T from 'three'
import { Walker } from '../motion.js'
import { mouth, iris, bed } from '../chasm.js'
import { bells, breakers, telephone, otherEnd } from './props.js'

const { damp, smoothstep, clamp, lerp } = T.MathUtils
const grate = new T.Vector3(mouth.x, 0, mouth.z)
const pupil = new T.Vector3(iris.x, iris.y, iris.z)
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

const passages = {
  call: ['Answer the telephone', telephone, 'The night line has been dead since the flood.'],
  pumps: [
    'Stop the pumps under the fan',
    breakers,
    'Cross the grate. The three switches are beneath the great fan at the far end of the hall.',
  ],
  dive: [
    'Descend through the open grate',
    grate,
    'Return to the hole in the floor. Jump in or take the yellow ladder.',
  ],
  first: [
    'Ring the first brass bell',
    bells[0],
    'Follow the amber light on the left. If something stirs, put out your lamp and stand still.',
  ],
  second: [
    'Ring the bell on the far bank',
    bells[1],
    'The second bell hangs to the right, deeper in the cave. If it returns, look away and stay still in the dark.',
  ],
  gate: [
    'Climb to the open eye',
    pupil,
    'Wade down the middle. Face each ledge and climb twice, then approach the pupil.',
  ],
  shore: ['Follow the ringing', otherEnd, 'Walk to the end of the causeway. The telephone is ringing again.'],
}

class Player extends Walker {
  nearLadder() {
    return !this.breachClosed && !this.hunting && super.nearLadder()
  }
  support(x, z, top) {
    if (this.atSea) return 0
    return super.support(x, z, top)
  }
  tryStep(x, z) {
    if (this.atSea) {
      if (Math.abs(x) > 2.13 || z > 10.9 || z < -15.85 || distance({ x, z }, otherEnd) < 0.6) return
      this.pos.x = x
      this.pos.z = z
      return
    }
    if (this.underground && bells.some((b) => Math.abs(x - b.x) < 0.93 && Math.abs(z - b.z) < 0.48)) return
    super.tryStep(x, z)
  }
  warp(x, y, z, yaw, pitch) {
    this.pos.set(x, y, z)
    this.yaw = yaw
    this.pitch = pitch
    this.reset()
    this.begin()
    this.place()
  }
}

export function story({ view, options, sound, blocks, monster, arrive, show }) {
  const player = new Player(view, blocks, sound.step)
  player.breachClosed = true
  const p = player.pos
  const state = {
    stage: 'call',
    zone: 'hall',
    time: 0,
    age: 0,
    phone: true,
    phonePosition: telephone,
    tension: 0,
    hunter: null,
    hidden: false,
    running: false,
    open: 0,
    switched: [],
    strikes: [-100, -100],
    hunt: null,
    ending: null,
    aperture: 0,
    fade: 0,
    caption: '',
    word: '',
    hint: 0,
    lesson: '',
  }
  const motion = player.motion
  const ghost = monster.root
  ghost.visible = false
  let lines = [],
    sequence = null,
    landing = false,
    glimpse = 0,
    passed = false
  function narrate(...speech) {
    let t = state.time
    lines = speech.map(([text, length]) => ({ text, until: (t += length) }))
  }
  function stage(next) {
    state.stage = next
    state.age = 0
    state.hint = 4.5
  }
  function direction() {
    if (state.hunt || sequence) return null
    if (state.zone === 'hall' && ['first', 'second', 'gate'].includes(state.stage)) return passages.dive
    return passages[state.stage]
  }
  function objective() {
    if (sequence) return ''
    if (!state.hunt) return direction()[0]
    if (state.hunt.retreat) return 'Keep still…'
    if (options.torch) return 'Turn off your flashlight'
    if (state.hunt.id && state.hunt.seen && state.hunt.age > 2.45) return 'Look away from it'
    return state.hidden ? 'Don’t move.' : 'Stand still in the dark'
  }
  function clue() {
    return state.hunt
      ? 'Stand still. Turn off your light.' + (state.hunt.id ? ' Turn away until it passes.' : '')
      : direction()?.[2] || ''
  }
  function aim(point, rate, dt) {
    const dx = p.x - point.x,
      dz = p.z - point.z
    player.yaw += angle(Math.atan2(dx, dz) - player.yaw) * (1 - Math.exp(-rate * dt))
    player.pitch = damp(player.pitch, Math.atan2(point.y - p.y, Math.hypot(dx, dz)), rate, dt)
    player.place()
  }
  function scene(name) {
    player.stop()
    sequence = name
    state.age = 0
    state.hint = 0
    state.word = ''
    narrate()
  }
  function start() {
    sound.start()
    scene('start')
    state.phone = true
    player.warp(-1.97, 1.63, 12.58, -0.14, 0)
    narrate(
      ['We buried my brother on Tuesday.', 3.7],
      ['On Friday he telephoned the pump house.', 4.2],
      ['“Tom? It’s Daniel. Will you stop the pumps?”', 4.6],
    )
  }
  function walk() {
    sequence = null
    state.phone = false
    stage('pumps')
    aim(breakers, 1, 100)
  }
  function throwSwitch(index) {
    const list = state.switched
    if (list.includes(index)) return
    sound.cue('switch')
    if (index !== [1, 2, 0][list.length]) {
      list.length = 0
      return 'The cut-outs sprang back. Try again.'
    }
    list.push(index)
    if (list.length === 3) {
      sound.cue('trip')
      stage('dive')
      state.hint = 8
      options.torch = true
      show('game')
      narrate(
        ['The pumps ran down. The floor began to breathe.', 4.2],
        ['“Two bells, Tom. Ring them both and I can come up.”', 5.3],
        ['“When you hear it breathe, go dark. Keep still.”', 4.6],
      )
      return
    }
    return list.length === 1 ? 'One pump has stopped.' : 'One more switch.'
  }
  function action() {
    if (sequence === 'start') return ['skip', 'Skip']
    if (sequence || state.hunt) return
    if (player.grounded && !player.traversal) {
      if (state.stage === 'pumps' && p.y < 3 && distance(p, breakers) < 2.57)
        return ['panel', 'Inspect the switches']
      if (state.stage === 'shore' && distance(p, otherEnd) < 2.15) return ['choice', 'Lift the receiver']
      if (state.zone === 'cave') {
        const id = state.stage === 'first' ? 0 : 1
        if (state.stage !== 'gate' && distance(p, bells[id]) < 2.18 && Math.abs(p.y - bells[id].y) < 1.9)
          return ['strike', id ? 'Ring the second bell' : 'Ring the first bell']
        if (state.stage === 'gate' && p.z < -19.05 && p.y > -10.32 && Math.abs(p.x - iris.x) < 2.88)
          return ['cross', 'Step through']
      }
    }
    const a = player.action()
    if (a === 'down' || a === 'up' || a === 'ledge')
      return ['climb', a === 'ledge' ? 'Climb ledge' : a === 'up' ? 'Climb ladder' : 'Climb down']
    if (a === 'dive' || a === 'release') return ['jump', a === 'dive' ? 'Jump in' : 'Let go']
    if (state.stage === 'pumps' && distance(p, grate) < 2.6) return ['grate', 'Grate locked']
  }
  function strike() {
    const id = Number(state.stage === 'second')
    state.hunt = { id, age: 0, quiet: 0, retreat: 0, seen: true }
    player.hunting = true
    state.strikes[id] = state.time
    sound.cue('bell', id)
    // It comes up in the water ahead, on the opposite side of the bell.
    ghost.position.set(id ? -0.95 : 0.57, bed - 3.55, id ? -15.28 : -9.91)
    ghost.visible = true
    state.hunter = ghost.position
    state.hint = 0
    player.stop()
    if (id) narrate(['“It remembers your face.”', 2.45], ['“Look away, Tom. Look away.”', 3.3])
    else narrate(['“Put out the light, Tom. Don’t move.”', 4.2])
  }
  function interact() {
    const key = action()?.[0]
    switch (key) {
      case 'skip':
        narrate()
        walk()
        break
      case 'choice':
        state.phone = false
        sound.cue('phone')
        show('choice')
        break
      case 'panel':
        show('panel')
        break
      case 'strike':
        strike()
        break
      case 'climb':
        player.climb()
        break
      case 'jump':
        player.jump()
        break
      case 'grate':
        state.hint = 7
        narrate(['The switches under the fan must release it.', 3.1])
        break
      case 'cross':
        scene('cross')
        sound.cue('cross')
        break
    }
  }
  function jump() {
    if (!sequence) player.jump()
  }
  function torch() {
    if (sequence) return
    options.torch = !options.torch
    sound.cue('torch')
  }
  function dismiss() {
    ghost.visible = false
    player.hunting = false
    state.hunt = state.hunter = null
    state.hidden = false
    state.tension = 0
  }
  function haunt(dt) {
    const h = state.hunt,
      pos = ghost.position
    h.age += dt
    const age = h.age
    const d = distance(pos, p)
    // The sound pulls the gaze to the source during its first breath.
    // Yield to deliberate mouse, keyboard or touch look immediately.
    if (age < 1.6 && !h.turned && motion) {
      if (
        h.lastYaw !== undefined &&
        (Math.abs(player.yaw - h.lastYaw) > 0.003 || Math.abs(player.pitch - h.lastPitch) > 0.003)
      )
        h.turned = true
      else if (Math.abs(angle(Math.atan2(p.x - pos.x, p.z - pos.z) - player.yaw)) < 1.65) {
        aim({ x: pos.x, y: bed + 2.01, z: pos.z }, 2.4, dt)
        h.lastYaw = player.yaw
        h.lastPitch = player.pitch
      }
    }
    const facing = angle(Math.atan2(p.x - pos.x, p.z - pos.z) - player.yaw)
    h.seen = Math.cos(facing) > 0.05 && Math.abs(player.pitch) < 1.18
    ghost.rotation.y = Math.atan2(p.x - pos.x, p.z - pos.z)
    const quiet = !options.torch && player.velocity.length() < 0.13 && player.grounded && (!h.id || !h.seen)
    if (age >= 1 && age - dt < 1) {
      sound.cue('wake')
      view.splash(pos)
    }
    if (age > 1 && quiet && !state.hidden) sound.cue('hide')
    state.hidden = quiet && age > 1
    if (h.retreat) {
      h.retreat += dt
      pos.y = bed - 3.55 * smoothstep(h.retreat, 0, 2.1)
      state.tension = damp(state.tension, 0, 1.8, dt)
      if (h.retreat > 2.1) {
        dismiss()
        stage(h.id ? 'gate' : 'second')
        if (h.id) {
          sound.cue('gate')
          narrate(
            ['The eye filled with stars.', 3.5],
            ['Somewhere on the far side a telephone began to ring.', 4.5],
          )
        } else
          narrate(
            ['There was a second bell beyond it.', 3.7],
            ['“Next time, don’t let it see your eyes.”', 4.4],
          )
      }
      return
    }
    const rise = smoothstep(age, 0.7, 3.3)
    const target = quiet ? 2.45 : 0.62
    const speed = Math.min(3.9, (h.id ? 1.06 : 0.86) + Math.max(age - 9, 0) * 0.24)
    const advance = Math.max(0, Math.min(d - target, dt * speed * smoothstep(age, 2.5, 4.7)))
    pos.x += ((p.x - pos.x) * advance) / Math.max(0.01, d)
    pos.z += ((p.z - pos.z) * advance) / Math.max(0.01, d)
    pos.y = lerp(bed - 3.55, Math.max(bed, player.floor - 0.24), rise)
    state.tension = rise * clamp(1.26 - d * 0.125, 0.28, 1)
    if (age > 3) h.quiet = quiet ? h.quiet + dt : 0
    if (h.quiet > (h.id ? 5.3 : 4.15)) {
      h.retreat = 0.001
      view.splash(pos)
    } else if (!quiet && age > 4.65 && d < 1.38) {
      sound.cue('catch')
      scene('caught')
    }
  }
  function end(answer) {
    state.ending = answer
    sound.cue('end')
    scene('ending')
    show('game')
  }
  function ashore() {
    dismiss()
    ghost.scale.setScalar(1)
    state.zone = 'shore'
    state.ending = null
    state.phone = true
    state.phonePosition = otherEnd
    options.shafts = false
    options.exposure = 0
    options.torch = false
    player.atSea = player.breachClosed = true
    player.warp(0, 1.63, 10, 0, 0.084)
    state.fade = state.aperture = 0
    stage('shore')
    state.hint = 0
    narrate(['', 2.2], ['They had set the city on end.', 3.3], ['Those were streets above me.', 3.7])
  }
  function rewind() {
    ashore()
    sequence = null
    show('game')
  }
  function cutscene(dt) {
    const t = state.age
    if (sequence === 'start') {
      if (t >= 1.5 && t - dt < 1.5) {
        state.phone = false
        sound.cue('phone')
      }
      if (t < 6.2) aim(telephone, 2.6, dt)
      else aim(breakers, 1.32, dt)
      if (t > 9.6) walk()
    } else if (sequence === 'landing') {
      // Briefly close the eyes on impact. Reframe the chamber behind
      // the blink so there's no forced half-turn during the fall.
      state.fade = smoothstep(t, 0, 0.18) * (1 - smoothstep(t, 0.34, 1))
      if (t >= 0.22 && t - dt < 0.22) {
        player.yaw = Math.atan2(p.x - mouth.x, p.z + 13)
        player.pitch = 0.102
      }
      player.settle += dt
      player.place()
      if (t >= 1) {
        sequence = null
        stage('first')
        narrate(['I knew these bells. We lost them with the chapel, nine miles out to sea.', 5.8])
      }
    } else if (sequence === 'caught') {
      const id = state.hunt.id
      if (t < 0.85) {
        const g = ghost.position
        aim({ x: g.x, y: g.y + 1.79, z: g.z }, 12, dt)
        g.x = damp(g.x, p.x, 1.18, dt)
        g.z = damp(g.z, p.z, 1.18, dt)
      }
      state.fade = smoothstep(t, 0.48, 0.88) * (1 - smoothstep(t, 3.55, 4.6))
      state.word =
        t > 0.86 && t < 3.51 ? (id ? 'This time, look away.' : 'Darkness. Stillness. Try again.') : ''
      if (t >= 3.5 && t - dt < 3.5) {
        const b = bells[id]
        player.warp(b.x + (id ? -0.94 : 0.94), bed + 1.63, b.z + 1.71, 0, 0.05)
        options.torch = false
        ghost.visible = false
        state.tension = 0
      }
      if (t > 4.6) {
        dismiss()
        sequence = null
        stage(id ? 'second' : 'first')
      }
    } else if (sequence === 'cross') {
      state.fade = smoothstep(t, 0.94, 2.58) * (1 - smoothstep(t, 3.12, 4.7))
      if (state.zone === 'cave') {
        aim(pupil, 3.6, dt)
        if (motion) {
          player.cam.position.lerp(pupil, 0.848 * smoothstep(t, 0.44, 2.59))
        }
        if (t >= 2.73) {
          arrive()
          ashore()
          state.fade = 1
          sequence = null
        }
      }
    } else if (sequence === 'ending') {
      const answer = state.ending === 'call'
      state.aperture = answer ? smoothstep(t, 0.58, 4.65) : 0
      if (!answer) {
        // The thing in the flooded chapel was only the clapper.
        const rising = smoothstep(t, 2.1, 7.36)
        ghost.visible = t >= 2.1
        ghost.scale.setScalar(13.6)
        ghost.position.set(0, lerp(-51, -6.8, rising), -84)
        ghost.rotation.y = 0
        if (t >= 4.94 && t - dt < 4.94) {
          sound.cue('knock')
          state.hunter = ghost.position
        }
      }
      p.x = damp(p.x, 0, 2.3, dt)
      p.z = damp(p.z, answer ? -11.6 : -10.75, 2.3, dt)
      player.yaw += angle(-player.yaw) * (1 - Math.exp(-dt * 2.9))
      player.pitch = damp(player.pitch, answer ? 0.248 : 0.196, 2, dt)
      player.place()
      if (t >= 0.7 && t - dt < 0.7) {
        if (!answer) sound.cue('trip')
        narrate(
          [
            answer
              ? '“Tom? It’s Daniel. Will you stop the pumps?”'
              : 'For the first time in my life, the sea was quiet.',
            4.5,
          ],
          [
            answer
              ? 'The voice came out of my own mouth.'
              : 'Then something knocked on the other side of the sun.',
            4,
          ],
        )
      }
      if (t > 9.18) {
        sequence = null
        show('end')
      }
    }
  }
  function update(dt) {
    state.time += dt
    state.age += dt
    state.hint = Math.max(0, state.hint - dt)
    state.running = false
    if (sequence) cutscene(dt)
    else {
      const lastZone = state.zone
      player.update(dt)
      state.running = player.grounded && player.velocity.length() > 3.1
      if (state.zone !== 'shore') state.zone = p.y < -3 ? 'cave' : 'hall'
      if (lastZone !== state.zone && state.zone === 'cave' && state.stage === 'dive') landing = true
      if (landing && player.grounded) {
        landing = false
        scene('landing')
      }
      if (state.zone === 'shore') state.fade = Math.max(0, state.fade - dt * 0.72)
      if (state.hunt) haunt(dt)
      else {
        // A brief sighting in the aisle on the return to the grate.
        if (state.stage === 'dive' && !passed && p.z < -7 && Math.cos(player.yaw) < -0.43) {
          passed = true
          glimpse = 2.75
          ghost.visible = true
          ghost.position.set(-0.35, 0, -5.56)
          ghost.rotation.y = Math.PI
          state.hunter = ghost.position
          sound.cue('wake')
        }
        if (glimpse > 0) {
          glimpse -= dt
          ghost.position.x = -0.35 - 2.9 * smoothstep(2.75 - glimpse, 1.7, 2.75)
          state.tension = 0.55 * smoothstep(glimpse, 0, 0.53)
          if (glimpse <= 0) dismiss()
        }
      }
    }
    if (state.switched.length === 3) state.open = Math.min(1, state.open + dt * 0.45)
    if (!player.atSea) player.breachClosed = state.open < 0.86
    if (state.open) {
      options.work = 0.02 * Math.max(0, 1 - state.open * 4)
      options.sodium = 0.035 + 0.02 * Math.sin(state.time)
      options.signal = 0.64
    }
    if (state.stage === 'gate') view.shared.opening.value = damp(view.shared.opening.value, 1, 1.4, dt)
    if (ghost.visible) monster.update(state.time, state.tension)
    if (motion && state.tension > 0.1) player.cam.rotateZ(state.tension * 0.018 * Math.sin(state.time * 2.8))
    state.caption = lines.find((line) => line.until >= state.time)?.text || ''
    state.lesson = sequence
      ? ''
      : state.stage === 'pumps' && state.age < 8
        ? 'move'
        : state.hunt && !state.hunt.retreat && options.torch
          ? 'torch'
          : state.stage === 'dive' && state.zone === 'hall' && state.age < 8 && distance(p, grate) > 5.4
            ? 'light'
            : ''
  }
  return {
    state,
    player,
    action,
    interact,
    jump,
    torch,
    start,
    update,
    throwSwitch,
    end,
    rewind,
    objective,
    clue,
    direction,
    get locked() {
      return !!sequence
    },
  }
}
