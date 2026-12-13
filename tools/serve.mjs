import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../dist/', import.meta.url))
const types = {
  txt: 'text/plain; charset=utf-8',
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
  woff: 'font/woff',
  woff2: 'font/woff2',
  webp: 'image/webp',
  jpg: 'image/jpeg',
}
const port = Number(process.env.PORT || 18536)
createServer(async (req, res) => {
  let path
  try {
    path = new URL(req.url, 'http://127.0.0.1').pathname.slice(1) || 'index.html'
    if (path === 'sounding' || path === 'sounding/') path = 'sounding/index.html'
  } catch {}
  const kind = path?.split('.').pop()
  if (
    !['GET', 'HEAD'].includes(req.method) ||
    !Object.hasOwn(types, kind) ||
    !/^([\w-]+\/)*[\w.-]+$/.test(path)
  ) {
    res.writeHead(404).end()
    return
  }
  try {
    const file = await stat(root + path)
    if (!file.isFile()) throw Error()
    res.writeHead(200, {
      'Content-Type': types[kind],
      'Content-Length': file.size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': path.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Last-Modified': file.mtime.toUTCString(),
    })
    if (req.method === 'HEAD') res.end()
    else
      createReadStream(root + path)
        .on('error', () => res.destroy())
        .pipe(res)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => console.log('Turbine Hall listening on loopback port ' + port))
