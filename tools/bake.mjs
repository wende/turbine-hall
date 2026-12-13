import { createServer } from 'vite'
import { chromium } from 'playwright'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const dev = await createServer({
  server: { hmr: false, host: '127.0.0.1', port: 55329 },
  logLevel: 'error',
  optimizeDeps: {
    noDiscovery: true,
    include: ['lightmap-baker', 'three', 'three/addons/utils/BufferGeometryUtils.js'],
  },
})
await dev.listen()
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-gpu', '--use-angle=metal', '--disable-background-timer-throttling'],
  })
  const page = await browser.newPage()
  page.on('console', (m) => console.log(m.text().slice(0, 600)))
  page.on('pageerror', console.error)
  await page.goto(dev.resolvedUrls.local[0] + 'tools/bake.html')
  const result = await page.evaluate(async (opts) => (await import('/tools/trace.js')).trace(opts), {
    resolution: Number(process.env.RES || 1024),
    samples: Number(process.env.SAMPLES || 96),
  })
  const { size, png, layout, stats } = result
  console.log(stats)
  await sharp(Buffer.from(png, 'base64')).webp({ lossless: true }).toFile('public/bounce.webp')
  await writeFile('public/layout.json', JSON.stringify({ size, layout, stats }))
} finally {
  await browser?.close()
  await dev.close()
}
