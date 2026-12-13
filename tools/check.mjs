import { chromium } from 'playwright'
import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { Walker, tourPose } from '../src/motion.js'
import { PerspectiveCamera } from 'three'
import { workshop } from '../src/fabrication.js'
import { structure } from '../src/architecture.js'
import { equipment } from '../src/machines.js'
import { fixtures, circuits } from '../src/fixtures.js'
import { dressing } from '../src/patina.js'
import { breachDistance } from '../src/chasm.js'
import { checkTraversal } from './traversal.mjs'

globalThis.innerWidth = 1280
globalThis.innerHeight = 768
globalThis.matchMedia = () => ({ matches: false })
const walker = new Walker({ camera: new PerspectiveCamera() }, [], () => {})
const w = workshop()
structure(w)
equipment(w)
dressing(w)
fixtures(w)
walker.blocks = w.colliders
checkTraversal(w.colliders)
walker.pos.set(3.75, 1.63, 11.3)
walker.begin()
walker.yaw = 0
walker.keys.add('KeyW')
for (let i = 0; i < 176; i++) walker.update(1 / 60)
assert(walker.pos.z < 4.25 && walker.pos.y > 5.12, 'upstairs')
walker.keys.clear()
walker.keys.add('KeyD')
for (let i = 0; i < 52; i++) walker.update(1 / 60)
assert(walker.pos.x > 5.2, 'catwalk')
walker.stop()
walker.keys.add('KeyA')
for (let i = 0; i < 52; i++) walker.update(1 / 60)
walker.stop()
walker.keys.add('KeyS')
for (let i = 0; i < 192; i++) walker.update(1 / 60)
assert(walker.pos.y < 1.8 && walker.pos.z > 10.8, 'downstairs')
for (let t = 0; t <= 48; t += 0.25) {
  tourPose(walker, t)
  const { x, z } = walker.pos
  assert(breachDistance(x, z) > 0.25, 'tour stays clear of breach at ' + t)
  for (const body of walker.blocks) {
    if (body.level === 0)
      assert(
        Math.abs(body.x - x) > body.rx + 0.17 || Math.abs(body.z - z) > body.rz + 0.17,
        'tour collision at ' + t,
      )
  }
}
console.log('Passage up the stair, onto the catwalk and down OK')

const url = process.env.URL || 'http://127.0.0.1:18536/'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal'],
})
const errors = []
async function open(touch) {
  const p = await b.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 768 },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-800))
  })
  p.on('pageerror', (m) => errors.push(m.message))
  p.on('requestfailed', (r) => errors.push(r.url() + ' failed ' + r.failure()?.errorText))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  await p.goto(url + (touch ? '?test&night&view=5' : ''))
  await p.waitForSelector('body[data-ready=true]', { timeout: 35000 })
  await p.evaluate(() => document.fonts.ready)
  console.log(
    'Loaded',
    await p.title(),
    touch ? 'touch' : 'desktop',
    await p.evaluate(() => document.querySelectorAll('canvas').length),
  )
  return p
}
async function shot(p, name) {
  await p.waitForTimeout(540)
  const data = await p.screenshot({ path: '/tmp/turbine-' + name + '.png' })
  const { channels } = await sharp(data).stats()
  assert(channels[0].stdev > 22, 'scene has contrast')
  return sharp(data).resize(180, 108).raw().toBuffer()
}
function difference(a, b) {
  return a.reduce((s, n, i) => s + Math.abs(n - b[i]), 0) / a.length
}
async function checkNight(p) {
  const day = await shot(p, 'day')
  await p.keyboard.press('n')
  assert.equal(await p.locator('#night').getAttribute('aria-pressed'), 'true')
  const night = await shot(p, 'night')
  assert(difference(day, night) > 16, 'night changes the illumination')
  await p.keyboard.press('c')
  await p.locator('#mixer').waitFor({ state: 'visible' })
  await shot(p, 'mixer')
  for (const { key } of circuits) {
    const dimmer = p.locator('#' + key)
    await dimmer.fill('0')
    await p.locator('#closeMixer').click()
    const changed = await shot(p, 'without-' + key)
    const delta = difference(night, changed)
    console.log(key, 'mean pixel difference', delta.toFixed(2))
    assert(delta > 0.45, key + ' lights the scene')
    await p.locator('#lights').click()
    await dimmer.fill('100')
  }
  await p.locator('[data-look="neon"]').click()
  assert.equal(new URL(p.url()).searchParams.get('look'), 'neon')
  await p.locator('#closeMixer').click()
  const neon = await shot(p, 'neon')
  assert(difference(night, neon) > 6, 'preset changes the scene')
  await p.locator('#lights').click()
  await p.locator('#workColor').fill('#41ff28')
  await p.locator('#signal').fill('42')
  await p.reload()
  await p.waitForSelector('body[data-ready=true]', { timeout: 35000 })
  assert.equal(await p.locator('#workColor').inputValue(), '#41ff28')
  assert.equal(await p.locator('#signal').inputValue(), '42')
  await p.locator('#lights').click()
  await p.locator('[data-look="moon"]').click()
  for (const { key } of circuits) assert.equal(await p.locator('#' + key).inputValue(), '0')
  await p.locator('#settings').click()
  assert(await p.locator('#mixer').isHidden())
  await p.locator('#reset').click()
  for (const { key, color } of circuits) {
    assert.equal(await p.locator('#' + key + 'Color').inputValue(), color)
    assert.equal(await p.locator('#' + key).inputValue(), '100')
  }
  await p.locator('#close').click()
  assert.equal(await p.locator('#night').getAttribute('aria-pressed'), 'true')
  await p.locator('#day').click()
  assert(await p.locator('#lights').isHidden())
  assert(!new URL(p.url()).searchParams.has('night'))
  const restored = await shot(p, 'restored')
  assert(difference(day, restored) < 4, 'daylight restored after switching')
}
async function checkReflections(page, start = 0) {
  const [moved, returned] = await page.evaluate((start) => {
    const { shared, set, draw, renderer } = window.demo
    const target = shared.mirrorMap.value.renderTarget
    const { width, height } = target
    // At fixed scene time, returning to a view must reproduce its reflection
    // regardless of the closer objects drawn by the intervening camera.
    function capture(view) {
      set(view)
      draw(1, 0)
      const pixels = new Uint16Array(width * height * 4)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      return pixels
    }
    const first = capture(start)
    function changed(view) {
      const pixels = capture(view)
      let count = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] !== first[i] || pixels[i + 1] !== first[i + 1] || pixels[i + 2] !== first[i + 2])
          count++
      }
      return count / (width * height)
    }
    return [changed(1), changed(start)]
  }, start)
  console.log('Fraction of reflection pixels changed', { moved, returned })
  assert(moved > 0.25, 'reflection responds to the new viewpoint')
  assert(returned < 0.001, 'reflection contains no remnants of the previous view')
}
try {
  const p = await open(false)
  const assets = (await readdir('dist', { recursive: true })).filter((f) => f.includes('.'))
  let count = 0
  for (const name of assets) {
    const req = await p.request.get(new URL(name, url).href)
    assert(req.ok(), name + ' HTTP ' + req.status())
    const body = await req.body()
    assert(body.equals(await readFile('dist/' + name)), name + ' bytes')
    count += body.length
  }
  console.log('All', assets.length, 'files match the production build (' + count + ' bytes)')
  let original = await shot(p, 'entry')
  for (const key of ['g', 'v', 'r', 'b', 'f', 'm', 'o']) {
    if (key === 'm') {
      await p.keyboard.press('5')
      assert.equal(await p.locator('#number').textContent(), '05')
      await p.waitForTimeout(1000)
      original = await shot(p, 'machine')
    }
    await p.keyboard.press(key)
    await p.waitForTimeout(1200)
    const changed = await shot(p, key)
    const diff = difference(original, changed)
    console.log(key, 'mean pixel difference', diff.toFixed(2))
    assert(diff > 0.3, key + ' visible')
    await p.keyboard.press(key)
    await p.waitForTimeout(350)
  }
  await p.locator('#next').click()
  assert.equal(await p.locator('#number').textContent(), '06')
  assert.equal(await p.locator('#enter span').textContent(), 'Jump in')
  await p.locator('#next').click()
  assert.equal(await p.locator('#number').textContent(), '07')
  await p.locator('#next').click()
  assert.equal(await p.locator('#number').textContent(), '01')
  await checkNight(p)
  await p.locator('#settings').click()
  await p.locator('#quality').selectOption('0')
  await p.locator('#gi').click()
  await p.locator('#ao').click()
  await p.locator('#metalReflections').click()
  await shot(p, 'panel')
  await p.locator('#quality').selectOption('2')
  await p.locator('#reset').click()
  assert(await p.locator('#gi').isChecked())
  assert(await p.locator('#ao').isChecked())
  assert(await p.locator('#metalReflections').isChecked())
  await p.locator('#close').click()
  await p.locator('#sound').click()
  await p.locator('#sound').click()
  await p.locator('#next').click()
  assert.equal(await p.locator('#number').textContent(), '02')
  await p.locator('#tour').click()
  await p.waitForTimeout(900)
  await p.locator('#play').click()
  assert(+(await p.locator('#seek').inputValue()) > 0.2)
  await p.locator('#seek').fill('32')
  await shot(p, 'tour')
  await p.locator('#walkHere').click()
  await p.keyboard.down('w')
  await p.waitForTimeout(620)
  await p.keyboard.up('w')
  assert.equal(await p.locator('body').getAttribute('data-mode'), 'walk')
  await p.keyboard.press('Escape')
  if (!(await p.locator('#enter').isVisible())) await p.evaluate(() => document.exitPointerLock())
  await p.locator('#enter').waitFor({ state: 'visible' })
  await p.close()
  const m = await open(true)
  assert.equal(await m.locator('#number').textContent(), '05')
  assert.equal(await m.locator('#night').getAttribute('aria-pressed'), 'true')
  await shot(m, 'phone-night-machine')
  await m.locator('#lights').tap()
  await m.locator('[data-look="sodium"]').tap()
  assert.equal(new URL(m.url()).searchParams.get('view'), '5')
  assert.equal(await m.locator('#work').inputValue(), '0')
  await shot(m, 'phone-mixer')
  await m.locator('[data-look="default"]').tap()
  await m.locator('#closeMixer').tap()
  await checkReflections(m)
  await m.locator('#prev').tap()
  await shot(m, 'cave-phone')
  await checkReflections(m, 6)
  await m.locator('#prev').tap()
  assert.equal(new URL(m.url()).searchParams.get('view'), '6')
  await m.locator('#enter').tap()
  await m.waitForFunction(() => window.demo.walker.underground && window.demo.walker.grounded, null, {
    timeout: 10000,
  })
  await shot(m, 'landing')
  await m.locator('#jump').tap()
  await m.waitForFunction(() => !window.demo.walker.grounded)
  await m.waitForFunction(() => window.demo.walker.grounded)
  await m.keyboard.down('a')
  await m.waitForFunction(() => window.demo.walker.action() === 'up')
  await m.keyboard.up('a')
  await m.locator('#interact').tap()
  await m.waitForFunction(() => window.demo.walker.action() === 'down', null, { timeout: 12000 })
  assert.equal(await m.evaluate(() => window.demo.walker.underground), false)
  await m.locator('#leave').tap()
  await m.locator('#day').tap()
  await m.locator('#prev').tap()
  assert.equal(new URL(m.url()).searchParams.get('view'), '5')
  await shot(m, 'phone-machine')
  await m.keyboard.press('1')
  await shot(m, 'mobile')
  await checkReflections(m)
  await m.locator('#enter').tap()
  await m.locator('#night').tap()
  assert.equal(await m.locator('#night').getAttribute('aria-pressed'), 'true')
  assert(!new URL(m.url()).searchParams.has('view'))
  const session = await m.context().newCDPSession(m)
  const input = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const pose = () =>
    m.evaluate(() => [...window.demo.camera.position.toArray(), window.demo.camera.rotation.y])
  const start = await pose()
  await input('touchStart', [
    { x: 70, y: 637, id: 1 },
    { x: 280, y: 360, id: 2 },
  ])
  await input('touchMove', [
    { x: 70, y: 574, id: 1 },
    { x: 254, y: 358, id: 2 },
  ])
  await m.waitForTimeout(830)
  await input('touchEnd', [])
  const end = await pose()
  console.log('Touch distance', Math.abs(start[2] - end[2]), 'yaw', Math.abs(start[3] - end[3]))
  assert(Math.abs(start[2] - end[2]) > 0.25 && Math.abs(start[3] - end[3]) > 0.04)
  await m.locator('#lamp').tap()
  await m.locator('#leave').tap()
  await m.locator('#settings').tap()
  await shot(m, 'phonepanel')
  const gl = await m.evaluate(() => window.demo.renderer.getContext().getError())
  assert.equal(gl, 0)
  assert.deepEqual(errors, [])
  console.log('Navigation, controls, tour and touch passed. No WebGL or resource errors.')
} finally {
  await b.close()
  if (errors.length) console.error(errors)
}
