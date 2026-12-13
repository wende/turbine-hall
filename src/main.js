import { makeView, defaults } from './render.js'
import { desktopViews } from './building.js'
import { fixtures } from './fixtures.js'
import { lightControls } from './light-controls.js'
import { workshop } from './fabrication.js'
import { structure } from './architecture.js'
import { equipment } from './machines.js'
import { dressing } from './patina.js'
import { Walker, tourPose } from './motion.js'
import { acoustics } from './sound.js'

const el = (id) => document.getElementById(id)
const canvas = el('scene')
const paths = {
  jump: 'M6 10l6-6 6 6M12 4v13M5 21h14',
  drop: 'M6 10l6 6 6-6M12 3v13M5 21h14',
  day: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  night: 'M20.9 14.35A9.2 9.2 0 0 1 9.65 3.1a9.2 9.2 0 1 0 11.25 11.25ZM17 3v5m-2.5-2.5h5',
  settings:
    'M3 6H14M18 6H21M3 12H6M10 12H21M3 18H12M16 18H21 M18 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  muted: 'M11 4 5.7 9H2v6h3.7l5.3 5z M16 9l6 6m-6 0 6-6',
  sound: 'M11 4 5.7 9H2v6h3.7l5.3 5z M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  full: 'M3 9V4h5m8 0h5v5M3 15v5h5m13-5v5h-5',
  exit: 'M8 3v6H2m20 0h-6V3m-8 18v-6H2m14 6v-6h6',
  prev: 'M15 5 8 12l7 7',
  next: 'M9 5l7 7-7 7',
  close: 'm6 6 12 12M6 18 18 6',
  leave: 'M4 6h16M4 12h16M4 18h16',
  lamp: 'M6 2h12v4l-3 4v11H9V10L6 6zM6 6h12m-9 4h6m-3 3v2',
  play: 'M6 4a1 1 0 0 1 1.5-.85l13 8a1 1 0 0 1 0 1.7l-13 8A1 1 0 0 1 6 20z',
  enter:
    'M14 5a1.65 1.65 0 1 1 0-3.3A1.65 1.65 0 0 1 14 5ZM5 13l1.5-4 5-2 2 1.4 2.7 3.8 3.8.8m-8.5-6-2 7 4.7 2.5L16 22m-6.5-8-1 4L4 22',
  pause: 'M8 5v14m8-14v14',
}
function icon(id, name = id) {
  const btn = el(id)
  btn.querySelector('svg')?.remove()
  btn.insertAdjacentHTML(
    'afterbegin',
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
      paths[name] +
      '"' +
      (name === 'play' ? ' fill="currentColor"' : '') +
      ' /></svg>',
  )
}
for (const id of ['settings', 'full', 'prev', 'next', 'lamp', 'leave', 'close', 'enter', 'day', 'night'])
  icon(id)
icon('closeMixer', 'close')
icon('jump')
icon('sound', 'muted')
icon('tour', 'play')
icon('play', 'pause')
el('retry').onclick = () => location.reload()

async function boot() {
  const options = { ...defaults }
  const view = await makeView(canvas, options, (p) => {
    el('progress').value = 0.78 * p
  })
  el('phase').textContent = 'Bringing in the light'
  const w = workshop(view.scene, view.mats)
  structure(w)
  equipment(w)
  dressing(w, view.scene)
  fixtures(w, view.mats)
  w.assemble()
  view.prepare()
  el('progress').value = 0.94
  const sound = acoustics()
  const walker = new Walker(view, w.colliders, sound.step)
  const prompt = el('interact')
  const prompts = {
    dive: ['Space', 'Jump in'],
    up: ['E', 'Climb ladder'],
    down: ['E', 'Climb down'],
    ledge: ['E', 'Climb ledge'],
    release: ['Space', 'Let go'],
  }
  let action = ''
  function showAction(next) {
    if (action === next) return
    action = next
    prompt.hidden = !next
    if (next) {
      const [key, label] = prompts[next]
      prompt.querySelector('kbd').textContent = key
      prompt.querySelector('span').textContent = label
    }
  }
  function jumpOrClimb(jump) {
    if (mode !== 'walk' || !unobstructed()) return
    if (jump) walker.jump()
    else walker.climb()
    canvas.focus()
  }
  el('jump').onclick = () => jumpOrClimb(true)
  prompt.onclick = () => jumpOrClimb(action === 'dive' || action === 'release')
  const panel = el('panel')
  const mixer = el('mixer')
  const lamps = lightControls(options, () => {
    if (!mixer.hidden) showPanel(false)
  })
  const unobstructed = () => panel.hidden && mixer.hidden
  let mode = 'home',
    shot = 0,
    playing = false,
    time = 0,
    elapsed = 0,
    prev = 0,
    noticeTimer,
    helpTimer,
    hasMoved = false
  const pads = new Map()
  function note(text) {
    clearTimeout(noticeTimer)
    el('notice').textContent = text
    el('notice').classList.add('show')
    noticeTimer = setTimeout(() => el('notice').classList.remove('show'), 1350)
  }
  function stopInputs() {
    walker.stop()
    pads.clear()
    el('stick').hidden = true
  }
  function showPanel(open, focus = false, target = panel) {
    panel.hidden = !open || target !== panel
    mixer.hidden = !open || target !== mixer
    el('settings').setAttribute('aria-expanded', String(!panel.hidden))
    el('lights').setAttribute('aria-expanded', String(!mixer.hidden))
    stopInputs()
    if (open) {
      el('notice').classList.remove('show')
      if (document.pointerLockElement) document.exitPointerLock()
      if (mode === 'tour') play(false)
      if (focus) el(target === panel ? 'close' : 'closeMixer').focus()
    } else if (focus) el(target === panel ? 'settings' : 'lights').focus()
  }
  function screen(next) {
    mode = next
    document.body.dataset.mode = next
    el('notice').classList.remove('show')
    if (next !== 'walk' && document.pointerLockElement) document.exitPointerLock()
    showPanel(false)
    const atBreach = shot === 5 && !hasMoved
    document.querySelector('#home h1').textContent = atBreach
      ? 'The Breach'
      : (hasMoved ? walker.pos.y < -4 : shot === 6)
        ? 'The Hollow'
        : 'Turbine Hall'
    icon('enter', atBreach ? 'drop' : 'enter')
    el('enter').querySelector('span').textContent = hasMoved ? 'Resume' : atBreach ? 'Jump in' : 'Explore'
  }
  const count = desktopViews.length
  el('total').textContent = String(count).padStart(2, '0')
  function set(i) {
    shot = (i + count) % count
    el('number').textContent = '0' + (shot + 1)
    hasMoved = false
    screen('home')
    walker.snap(shot)
  }
  function chooseView(i) {
    set(i)
    const url = new URL(location.href)
    if (shot) url.searchParams.set('view', String(shot + 1))
    else url.searchParams.delete('view')
    if (url.href !== location.href) history.replaceState(history.state, '', url)
  }
  const initial = Number(new URLSearchParams(location.search).get('view'))
  if (Number.isInteger(initial) && initial >= 1 && initial <= count) set(initial - 1)
  addEventListener('resize', () => {
    if (mode === 'home' && !hasMoved) walker.snap(shot)
  })
  function lock() {
    if (!canvas.requestPointerLock || matchMedia('(pointer:coarse)').matches) return
    try {
      canvas.requestPointerLock()?.catch(() => note('Drag to look around'))
    } catch {
      note('Drag to look around')
    }
  }
  function walk(useLock = true) {
    hasMoved = true
    screen('walk')
    walker.begin()
    canvas.focus()
    if (useLock) lock()
    el('help').classList.add('show')
    clearTimeout(helpTimer)
    helpTimer = setTimeout(() => el('help').classList.remove('show'), 4600)
  }
  function play(run) {
    playing = run
    icon('play', playing ? 'pause' : 'play')
    el('play').setAttribute('aria-label', playing ? 'Pause tour' : 'Play tour')
  }
  function seek(t) {
    time = t
    tourPose(walker, t)
    el('seek').value = String(t)
    el('remaining').textContent = '0:' + String(Math.ceil(48 - t)).padStart(2, '0')
  }
  el('enter').onclick = () => {
    const dive = shot === 5 && !hasMoved
    walk()
    if (dive) walker.jump()
  }
  el('walkHere').onclick = () => walk()
  el('leave').onclick = () => screen('home')
  el('prev').onclick = () => chooseView(shot - 1)
  el('next').onclick = () => chooseView(shot + 1)
  el('tour').onclick = () => {
    screen('tour')
    walker.reset()
    hasMoved = true
    seek(0)
    play(true)
  }
  el('play').onclick = () => {
    if (time >= 48) seek(0)
    play(!playing)
  }
  el('seek').oninput = (e) => seek(+e.target.value)
  el('settings').onclick = () => showPanel(panel.hidden)
  el('close').onclick = () => showPanel(false, true)
  el('lights').onclick = () => showPanel(mixer.hidden, false, mixer)
  el('closeMixer').onclick = () => showPanel(false, true, mixer)
  el('start').onclick = () => chooseView(0)
  el('sound').onclick = () => {
    const active = sound.toggle()
    icon('sound', active ? 'sound' : 'muted')
    el('sound').setAttribute('aria-pressed', String(active))
  }
  if (!document.fullscreenEnabled) el('full').hidden = true
  el('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      note('Full screen is unavailable')
    }
  }
  document.addEventListener('fullscreenchange', () =>
    icon('full', document.fullscreenElement ? 'exit' : 'full'),
  )
  const switches = {
    KeyG: 'gi',
    KeyO: 'ao',
    KeyV: 'shafts',
    KeyF: 'torch',
    KeyR: 'reflections',
    KeyM: 'metalReflections',
    KeyB: 'lens',
  }
  function controls() {
    for (const k of Object.values(switches)) el(k).checked = options[k]
    el('lamp').setAttribute('aria-pressed', String(options.torch))
    el('exposure').value = options.exposure
    el('ev').value = (options.exposure > 0 ? '+' : '') + options.exposure + ' EV'
    el('quality').value = options.quality
  }
  function toggle(id) {
    options[id] = !options[id]
    controls()
    if (unobstructed()) note(el(id).parentNode.firstChild.textContent.trim() + (options[id] ? ' on' : ' off'))
  }
  for (const k of Object.values(switches)) el(k).onchange = () => toggle(k)
  el('lamp').onclick = () => toggle('torch')
  el('exposure').oninput = (e) => {
    options.exposure = +e.target.value
    controls()
  }
  el('quality').onchange = (e) => {
    options.quality = +e.target.value
    view.resize()
  }
  el('reset').onclick = () => {
    Object.assign(options, defaults, { night: options.night })
    lamps.refresh()
    controls()
    view.resize()
  }
  controls()
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const code = e.code
    if (code === 'Escape') {
      if (!unobstructed()) showPanel(false)
      else if (mode !== 'home') screen('home')
      return
    }
    if (/^(INPUT|SELECT)$/.test(e.target.tagName)) return
    if (!e.repeat && code === 'KeyN') {
      lamps.setNight(!options.night)
      return
    }
    if (!e.repeat && code === 'KeyC' && options.night) {
      showPanel(mixer.hidden, true, mixer)
      return
    }
    if (!e.repeat && switches[code]) {
      toggle(switches[code])
      return
    }
    if (!e.repeat && code === 'KeyL') {
      showPanel(panel.hidden, true)
      return
    }
    if (!unobstructed()) return
    if (mode === 'walk' && (code === 'Space' || code === 'KeyE')) {
      e.preventDefault()
      if (!e.repeat) jumpOrClimb(code === 'Space')
      return
    }
    if (mode === 'home') {
      if (code === 'Space' && shot === 5 && !hasMoved && e.target.tagName !== 'BUTTON') {
        e.preventDefault()
        if (!e.repeat) el('enter').click()
        return
      }
      if (!e.repeat && code === 'ArrowRight') chooseView(shot + 1)
      if (!e.repeat && code === 'ArrowLeft') chooseView(shot - 1)
      if (!e.repeat && /^Digit[1-9]$/.test(code) && +code.at(-1) <= count) chooseView(+code.at(-1) - 1)
      if (['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(code)) walk(false)
    }
    if (mode === 'tour' && code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault()
      if (!e.repeat) el('play').click()
    }
    if (mode === 'walk') walker.keys.add(code)
  })
  addEventListener('keyup', (e) => walker.keys.delete(e.code))
  addEventListener('blur', stopInputs)
  document.addEventListener('pointerlockchange', () => {
    document.body.classList.toggle('locked', document.pointerLockElement === canvas)
    if (!document.pointerLockElement && mode === 'walk' && unobstructed()) screen('home')
  })
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas && mode === 'walk')
      walker.look(e.movementX * 0.00235, e.movementY * 0.00235)
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (!unobstructed()) {
      showPanel(false)
      return
    }
    if (mode === 'tour') return
    if (mode === 'home') {
      walk(e.pointerType === 'mouse')
    } else if (e.pointerType === 'mouse' && !document.pointerLockElement) lock()
    const joy = e.clientX < innerWidth * 0.45 && e.pointerType !== 'mouse'
    pads.set(e.pointerId, { joy, x: e.clientX, y: e.clientY })
    canvas.setPointerCapture(e.pointerId)
    if (joy) Object.assign(el('stick').style, { left: e.clientX + 'px', top: e.clientY + 'px' })
  })
  canvas.addEventListener('pointermove', (e) => {
    const p = pads.get(e.pointerId)
    if (!p || document.pointerLockElement || mode !== 'walk') return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (p.joy) {
      walker.joy
        .set(dx, dy)
        .multiplyScalar(1 / 42)
        .clampLength(0, 1)
      el('stick').hidden = false
      el('stick').firstChild.style.transform =
        'translate(' + walker.joy.x * 33 + 'px,' + walker.joy.y * 33 + 'px)'
    } else {
      const k = e.pointerType === 'mouse' ? 0.0034 : 2.55 / Math.min(innerWidth, innerHeight)
      walker.look(dx * k, dy * k)
      p.x = e.clientX
      p.y = e.clientY
    }
  })
  function release(e) {
    if (pads.get(e.pointerId)?.joy) {
      walker.joy.set(0, 0)
      el('stick').hidden = true
    }
    pads.delete(e.pointerId)
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, release)
  let frames = 0
  function loop(now) {
    const dt = prev ? Math.min(0.075, (now - prev) / 1000) : 0.016
    prev = now
    elapsed += dt
    if (unobstructed()) {
      if (mode === 'walk') walker.update(dt)
      if (mode === 'tour' && playing) {
        seek(Math.min(48, time + dt))
        if (time >= 48) play(false)
      }
    }
    showAction(mode === 'walk' && unobstructed() ? walker.action() : '')
    sound.tick(view.camera, options)
    view.draw(elapsed, dt)
    if (++frames === 2) {
      el('loading').hidden = true
      el('viewer').hidden = false
      document.body.dataset.ready = 'true'
    }
    requestAnimationFrame(loop)
  }
  if (new URLSearchParams(location.search).has('test') || import.meta.env.DEV)
    window.demo = {
      ...view,
      options,
      set,
      walker,
      get frames() {
        return frames
      },
    }
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    failure(new Error('The graphics context was lost. Reload to restore the hall.'))
  })
  loop(performance.now())
}
function failure(e) {
  console.error(e)
  el('viewer').hidden = true
  el('loading').hidden = false
  el('phase').textContent = e.message
  el('progress').hidden = true
  el('retry').hidden = false
}
boot().catch(failure)
