// Browser walkthrough. Advance only the simulation between inputs so the
// player still collides with the fixtures, falls, climbs and can get caught.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const root = process.env.URL || 'http://127.0.0.1:18536/'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal'],
})
const issues = []
async function play(touch) {
  const page = await b.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 768 },
    isMobile: touch,
    hasTouch: touch,
    deviceScaleFactor: touch ? 2 : 1,
  })
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(-900))
  })
  page.on('pageerror', (m) => issues.push(m.message))
  page.on('requestfailed', (r) => issues.push(r.url() + ' ' + r.failure()?.errorText))
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url())
  })
  const url = new URL('sounding/', root)
  const response = await page.goto(url.href + '?test')
  assert(
    (await response.body()).equals(await readFile('dist/sounding/index.html')),
    'expected the game build',
  )
  await page.waitForSelector('body[data-ready=true]')
  await page.evaluate(() => document.fonts.ready)
  const click = async (selector) => page.locator(selector)[touch ? 'tap' : 'click']({ timeout: 5000 })
  const key = (k) => page.keyboard.press(k)
  const use = () => (touch ? click('#act') : key('e'))
  const mode = (s) => page.waitForSelector('body[data-mode=' + s + ']', { timeout: 5000 })
  const frame = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  async function check(stage, action) {
    await frame()
    const result = await page.evaluate(() => {
      const { game, view } = window.sounding
      return [game.state.stage, game.action()?.[0], view.renderer.getContext().getError()]
    })
    assert.deepEqual(result, [stage, action, 0])
    assert.deepEqual(issues, [])
  }
  async function shot(name) {
    await frame()
    const path = '/tmp/sounding-' + (touch ? 'phone-' : '') + name + '.jpg'
    const data = await page.screenshot({ path, quality: 90 })
    const { channels } = await sharp(data).stats()
    assert(
      channels.some((c) => c.stdev > 16),
      name + ' has visible details',
    )
  }
  async function move(seconds, keys = [], stop) {
    await page.evaluate(
      ({ seconds, keys, stop }) => {
        const { game } = window.sounding
        keys.forEach((k) => game.player.keys.add(k))
        for (let f = 0; f < seconds * 60; f++) {
          game.update(1 / 60)
          if (stop && game.action()?.[0] === stop) break
        }
        keys.forEach((k) => game.player.keys.delete(k))
        game.player.stop()
      },
      { seconds, keys, stop },
    )
    await frame()
  }
  const walk = async (action) => move(14, ['KeyW'], action)
  const turn = async (yaw) =>
    page.evaluate((yaw) => {
      const { player } = window.sounding.game
      player.look(player.yaw - yaw, player.pitch)
    }, yaw)
  await shot('title')
  await click('#guide')
  await mode('pausePage')
  await click('#resume')
  await click('#mute')
  await click('#start')
  await mode('game')
  await check('call', 'skip')
  await use()
  await check('pumps')
  await (touch ? click('#pause') : key('p'))
  await mode('pausePage')
  await click('#mute')
  await click('#resume')
  if (touch) {
    const cdp = await page.context().newCDPSession(page)
    const input = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const pose = () =>
      page.evaluate(() => {
        const { player } = window.sounding.game
        return [player.pos.z, player.yaw]
      })
    const [z, yaw] = await pose()
    await input('touchStart', [
      { x: 70, y: 648, id: 1 },
      { x: 269, y: 301, id: 2 },
    ])
    await input('touchMove', [
      { x: 70, y: 594, id: 1 },
      { x: 286, y: 303, id: 2 },
    ])
    await page.waitForFunction((z) => window.sounding.game.player.pos.z < z - 0.31, z, { timeout: 3500 })
    await input('touchEnd', [])
    assert(Math.abs((await pose())[1] - yaw) > 0.04)
    await turn(yaw)
  }
  await walk('grate')
  await check('pumps', 'grate')
  await walk('panel')
  await check('pumps', 'panel')
  await use()
  await mode('panel')
  const lever = (i) => (touch ? click('#levers button:nth-child(' + i + ')') : key(String(i)))
  await lever(2)
  await lever(1)
  assert.equal(await page.locator('#levers :disabled').count(), 0)
  for (const i of [2, 3, 1]) await lever(i)
  await mode('game')
  await turn(Math.PI)
  await move(2.4)
  await walk('jump')
  await check('dive', 'jump')
  await (touch ? click('#jump') : key('Space'))
  await move(3.35)
  await check('first')
  await shot('cave')
  await walk('strike')
  await check('first', 'strike')
  await use()
  await move(3.4)
  await shot('listener')
  // Leave the light burning. After capture, the checkpoint is at the bell.
  await move(13)
  await check('first', 'strike')
  assert.equal(await page.evaluate(() => window.sounding.options.torch), false)
  const lamp = () => (touch ? click('#flash') : key('f'))
  await lamp()
  await use()
  await lamp()
  await move(10)
  await check('second')
  await turn(-0.46)
  await move(1.05, ['KeyW'])
  await turn(-0.207)
  await walk('strike')
  await check('second', 'strike')
  await use()
  await move(3.5)
  assert(await page.evaluate(() => window.sounding.game.state.hunt.seen))
  await turn(Math.PI)
  await move(8)
  await check('gate')
  await turn(0.42)
  await move(1.05, ['KeyW'])
  await turn(0.04)
  for (let i = 0; i < 2; i++) {
    await walk('climb')
    await check('gate', 'climb')
    await use()
    await move(0.68)
  }
  await walk('cross')
  await check('gate', 'cross')
  await use()
  await move(5)
  await check('shore')
  await shot('shore')
  for (const ending of ['call', 'cut']) {
    await walk('choice')
    await check('shore', 'choice')
    await use()
    await mode('choice')
    await click('#' + ending)
    await move(7.25)
    await shot(ending)
    await move(2.2)
    await mode('end')
    assert.equal(
      await page.locator('#endTitle').textContent(),
      ending === 'call' ? 'The night shift' : 'An open line',
    )
    if (ending === 'call') await click('#rewind')
  }
  assert.equal(await page.evaluate(() => window.sounding.view.renderer.getContext().getError()), 0)
  assert.deepEqual(issues, [])
  console.log(
    touch ? 'Touch' : 'Desktop',
    'passed the grate, both encounters, capture, climb and both endings',
  )
  await page.close()
}
try {
  await play(false)
  await play(true)
} finally {
  await b.close()
  if (issues.length) console.error(issues)
}
