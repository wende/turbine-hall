import * as T from 'three'
import { makeView, defaults } from '../render.js'
import { workshop } from '../fabrication.js'
import { structure } from '../architecture.js'
import { equipment } from '../machines.js'
import { fixtures } from '../fixtures.js'
import { dressing } from '../patina.js'
import { fittings, otherEnd } from './props.js'
import { shore } from './shore.js'
import { visitor } from './visitor.js'
import { soundscape } from './audio.js'
import { story } from './story.js'

const el = (id) => document.getElementById(id)
const canvas = el('world')
const small = matchMedia('(pointer:coarse)').matches
const progress = document.querySelector('progress')
const sound = soundscape()
const options = {
  ...defaults,
  night: true,
  quality: small ? 0 : 1,
  exposure: -0.72,
  sodium: 0.41,
  signal: 0.38,
  work: 0.43,
  workColor: '#93d4d0',
  sodiumColor: '#ffad58',
}
const set = (target, value) => {
  if (target.textContent !== value) target.textContent = value
}

function framing(camera, t) {
  const narrow = innerWidth <= innerHeight
  const aspect = innerWidth / innerHeight
  const sway = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.012 * Math.sin(0.28 * t)
  if (narrow) {
    const z = 11 + Math.max(1.934, 0.822 / aspect)
    camera.position.set(-1.28, 1.36, z)
    camera.rotation.set(0.056 + sway, Math.atan2(-0.73, z - 11), 0.006, 'YXZ')
  } else {
    camera.position.set(-1.52, 1.43, 12.41 + sway)
    camera.rotation.set(0.025 + sway, Math.atan2(-0.97, 1.41) + Math.atan(0.286 * aspect), -0.017, 'YXZ')
  }
}
function interfaceFor(game) {
  const { player, state } = game
  const pads = new Map()
  const switches = Array.from(el('levers').children)
  const prompt = el('act')
  const labels = small
    ? {
        move: 'Left thumb to walk · Right to look',
        torch: 'Tap the flashlight',
        light: 'Tap the compass to find the grate',
      }
    : {
        move: 'W A S D   Walk     ·     Mouse   Look     ·     Shift   Run     ·     T   Direction',
        torch: 'F   Flashlight',
        light: 'F   Flashlight     ·     T   Direction',
      }
  let mode = 'loading',
    muted = false,
    help = false
  function stop() {
    player.stop()
    pads.clear()
    el('pad').hidden = true
  }
  function capture() {
    if (!canvas.requestPointerLock || small || document.pointerLockElement) return
    try {
      canvas.requestPointerLock()?.catch(() => {})
    } catch {}
  }
  function show(next) {
    mode = next
    document.body.dataset.mode = mode
    stop()
    for (const id of ['menu', 'pausePage', 'game', 'panel', 'choice', 'end', 'loading'])
      el(id).hidden = id !== next
    el('tools').hidden = !['menu', 'pausePage', 'end'].includes(mode)
    sound.pause(mode === 'pausePage')
    if (mode === 'game') {
      canvas.focus()
      capture()
    } else if (document.pointerLockElement) document.exitPointerLock()
    if (mode === 'pausePage') {
      el('clue').textContent = help ? 'A short tale of cosmic horror. Headphones recommended.' : game.clue()
      el('clue').hidden = !el('clue').textContent
      el('pauseTitle').textContent = help ? 'How to play' : 'Paused'
      el('resume').textContent = help ? 'Back' : 'Resume'
      el('again').hidden = help
    }
    if (mode === 'panel') sync('Pull the switches in order.')
    if (mode === 'end') {
      const answered = state.ending === 'call'
      el('endTitle').textContent = answered ? 'The night shift' : 'An open line'
      el('epilogue').textContent = answered
        ? 'On Saturday they opened Daniel’s coffin. Inside lay the receiver, still warm. I have been at this desk for sixty years now, waiting for myself to pick up.'
        : 'I came home on the morning tide. There are no telephones left in our village. Last night, at the turn of the hour, every sleeping mouth began to ring.'
    }
  }
  function pause() {
    if (mode === 'game' || mode === 'menu') {
      help = mode === 'menu'
      show('pausePage')
    } else if (mode === 'pausePage') show(help ? 'menu' : 'game')
    else if (mode === 'panel') show('game')
  }
  function sync(hint) {
    switches.forEach((s, i) => {
      s.disabled = state.switched.includes(i)
      s.querySelector('kbd').textContent = s.disabled ? '✓' : i + 1
    })
    el('breakerHint').textContent = hint
  }
  for (const [i, s] of switches.entries())
    s.onclick = () => {
      if (mode !== 'panel' || s.disabled) return
      const hint = game.throwSwitch(i)
      if (hint) sync(hint)
    }
  el('start').onclick = () => {
    game.start()
    show('game')
  }
  el('back').onclick = el('pause').onclick = el('guide').onclick = el('resume').onclick = pause
  el('cut').onclick = () => game.end('cut')
  el('call').onclick = () => game.end('call')
  el('rewind').onclick = game.rewind
  el('again').onclick = el('restart').onclick = () => location.reload()
  el('hint').onclick = () => (state.hint = 7)
  el('flash').onclick = game.torch
  el('jump').onclick = game.jump
  el('act').onclick = game.interact
  if (!document.fullscreenEnabled) el('full').hidden = true
  el('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      el('full').hidden = true
    }
  }
  el('mute').onclick = () => {
    muted = !muted
    sound.setMuted(muted)
    el('mute').setAttribute('aria-pressed', String(muted))
    el('mute').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
    const k = e.code
    if (k === 'KeyM') {
      el('mute').click()
      return
    }
    if (k === 'Escape' || k === 'KeyP') {
      pause()
      return
    }
    if (mode === 'panel' && /^Digit[123]$/.test(k)) {
      switches[+k.at(-1) - 1].click()
      return
    }
    if (mode === 'menu' && k === 'Enter' && e.target.tagName !== 'BUTTON') {
      el('start').click()
      return
    }
    if (mode !== 'game') return
    e.preventDefault()
    if (k === 'KeyE' || k === 'Enter') game.interact()
    else if (k === 'Space') game.jump()
    else if (k === 'KeyF') game.torch()
    else if (k === 'KeyT') el('hint').click()
    else player.keys.add(k)
  })
  addEventListener('keyup', (e) => player.keys.delete(e.code))
  addEventListener('blur', () => {
    if (mode === 'game') pause()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'game') pause()
    sound.pause(document.hidden || mode === 'pausePage')
  })
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && mode === 'game') pause()
  })
  document.addEventListener('mousemove', (e) => {
    if (mode === 'game' && document.pointerLockElement === canvas && !game.locked)
      player.look(e.movementX * 0.00235, e.movementY * 0.00235)
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'game') return
    if (e.pointerType === 'mouse' && document.pointerLockElement === canvas) {
      if (e.button === 0) game.interact()
      return
    }
    const joy = e.clientX < innerWidth * 0.45 && e.pointerType !== 'mouse'
    pads.set(e.pointerId, { joy, x: e.clientX, y: e.clientY })
    canvas.setPointerCapture(e.pointerId)
    if (joy) Object.assign(el('pad').style, { left: e.clientX + 'px', top: e.clientY + 'px' })
  })
  canvas.addEventListener('pointermove', (e) => {
    const ref = pads.get(e.pointerId)
    if (!ref || document.pointerLockElement || mode !== 'game' || game.locked) return
    const dx = e.clientX - ref.x,
      dy = e.clientY - ref.y
    if (ref.joy) {
      const stick = player.joy.set(dx, dy).multiplyScalar(1 / 44)
      if (stick.length() > 1.62) player.keys.add('ShiftLeft')
      else player.keys.delete('ShiftLeft')
      stick.clampLength(0, 1)
      el('pad').hidden = false
      el('pad').firstChild.style.transform = 'translate(' + stick.x * 32 + 'px,' + stick.y * 32 + 'px)'
    } else {
      const k = e.pointerType === 'mouse' ? 0.0034 : 2.55 / Math.min(innerWidth, innerHeight)
      player.look(dx * k, dy * k)
      ref.x = e.clientX
      ref.y = e.clientY
    }
  })
  function release(e) {
    if (pads.get(e.pointerId)?.joy) {
      player.joy.set(0, 0)
      player.keys.delete('ShiftLeft')
      el('pad').hidden = true
    }
    pads.delete(e.pointerId)
  }
  for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(e, release)
  const target = new T.Vector3()
  function update() {
    const a = game.action()
    prompt.hidden = !a
    if (a) {
      set(prompt.querySelector('kbd'), a[0] === 'jump' ? 'Space' : 'E')
      set(prompt.querySelector('span'), a[1])
    }
    set(el('captions'), state.caption)
    set(el('lesson'), labels[state.lesson] || '')
    el('lastWord').hidden = !state.word
    set(el('lastWord'), state.word)
    el('blink').style.opacity = state.fade
    el('glass').style.setProperty('--fear', state.tension * 0.82)
    el('flash').setAttribute('aria-pressed', String(options.torch))
    el('touch').hidden = el('sight').hidden = game.locked
    el('objective').hidden = game.locked
    set(el('goal'), game.objective())
    const point = game.direction()?.[1]
    const mark = el('mark')
    mark.hidden = !point || (!state.hint && state.age % 25 < 20) || (!!a && a[0] !== 'grate')
    if (!mark.hidden) {
      const cam = player.cam
      cam.updateMatrixWorld()
      target.copy(point).project(cam)
      const side = cam.worldToLocal(point.clone())
      const edge = side.z >= 0 || Math.max(Math.abs(target.x), Math.abs(target.y)) > 0.88
      mark.classList.toggle('edge', edge)
      let x = target.x,
        y = -target.y
      if (edge) {
        if (side.z >= 0) {
          x = Math.sign(side.x) || 1
          y = 0
        }
        const d = Math.max(Math.abs(x), Math.abs(y))
        x *= 0.84 / d
        y *= 0.74 / d
      }
      mark.style.left = 50 + x * 50 + '%'
      mark.style.top = 50 + y * 50 + '%'
      mark.style.transform =
        'translate(-50%,-50%) rotate(' +
        (Math.PI / 4 + (edge ? Math.atan2(y * innerHeight, x * innerWidth) : 0)) +
        'rad)'
    }
  }
  return {
    show,
    update,
    get mode() {
      return mode
    },
  }
}
async function boot() {
  const view = await makeView(canvas, options, (p) => {
    progress.value = p * 0.78
  })
  const { camera, scene, shared, mats } = view
  shared.opening = { value: 0 }
  const w = workshop(scene, mats)
  structure(w)
  equipment(w)
  dressing(w, scene)
  fixtures(w, mats)
  const props = fittings(view, w)
  w.assemble()
  view.prepare()
  const hall = new T.Group()
  hall.add(...scene.children.filter((o) => !o.isLight && o !== camera))
  scene.add(hall)
  const monster = visitor(small)
  scene.add(monster.root)
  let distant, ui
  function arrive() {
    distant = shore(small, shared)
    monster.water.value = 0
    scene.add(distant.root)
    hall.visible = false
    scene.add(props.phone)
    props.phone.position.set(otherEnd.x, 0, otherEnd.z)
    props.phone.rotation.set(0, 0, 0)
    scene.fog = null
    camera.far = 500
    camera.updateProjectionMatrix()
  }
  const game = story({
    view,
    options,
    sound,
    blocks: w.colliders,
    monster,
    arrive,
    show: (mode) => ui.show(mode),
  })
  ui = interfaceFor(game)
  const { state } = game
  let prev = 0,
    frames = 0,
    time = 0
  function frame(now) {
    const dt = prev ? Math.min(0.075, (now - prev) / 1000) : 0.016
    prev = now
    if (ui.mode !== 'pausePage') {
      time += dt
      if (ui.mode === 'game') {
        game.update(dt)
        ui.update()
      } else if (ui.mode === 'menu' || ui.mode === 'loading') framing(camera, time)
      if (distant) distant.update(time, state.aperture)
      props.update(state.time || time, state)
      view.draw(time, dt)
      sound.tick(dt, camera, state)
    }
    if (++frames === 2) {
      progress.value = 1
      ui.show('menu')
      document.body.dataset.ready = 'true'
    }
    requestAnimationFrame(frame)
  }
  if (new URLSearchParams(location.search).has('test') || import.meta.env.DEV)
    window.sounding = { game, ui, view, options, monster }
  progress.value = 0.92
  requestAnimationFrame(frame)
}
function failure(e) {
  console.error(e)
  el('loading').hidden = false
  el('loadText').textContent = e.message
  progress.hidden = true
  el('retry').hidden = false
}
el('retry').onclick = () => location.reload()
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  failure(Error('The connection to the hall was lost.'))
})
boot().catch(failure)
