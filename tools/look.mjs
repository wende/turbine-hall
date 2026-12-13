import { chromium } from 'playwright'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal'],
})
try {
  const p = await b.newPage({
    viewport: { width: Number(process.env.W || 1376), height: Number(process.env.H || 816) },
    hasTouch: !!process.env.TOUCH,
  })
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(-1600))
  })
  p.on('pageerror', (m) => console.log(m.message, m.stack))
  await p.goto(process.env.URL || 'http://127.0.0.1:53276/', { waitUntil: 'domcontentloaded' })
  await p.waitForSelector('body[data-ready=true]', { timeout: 20000 })
  const js = process.env.EXPR
  if (js) await p.evaluate(js)
  for (const view of process.argv.slice(2).length ? process.argv.slice(2) : ['0']) {
    if (view !== 'x') await p.evaluate((i) => window.demo.set(i), +view)
    await p.waitForTimeout(1100)
    await p.screenshot({ path: '/tmp/thal-' + view + '.jpg', quality: 94 })
  }
  console.log(
    await p.evaluate(() => ({
      tris: window.demo?.scene.children.reduce((s, o) => s + (o.geometry?.index?.count ?? 0) / 3, 0),
      gl: window.demo?.renderer.getContext().getError(),
      frames: window.demo?.renderer.info.render.frame,
    })),
  )
} finally {
  await b.close()
}
