// Fixed size limits keep decoded texture memory down on touch devices.
import { mkdir, readdir } from 'node:fs/promises'
import sharp from 'sharp'
await mkdir('dist/phone', { recursive: true })
for (const name of await readdir('dist/surfaces')) {
  if (!name.endsWith('.webp')) continue
  const side = name === 'outside.webp' ? 2048 : /^(slabs|brick|plaster|cement)-[cn]/.test(name) ? 1024 : 512
  await sharp('dist/surfaces/' + name)
    .resize({ width: side, withoutEnlargement: true })
    .webp({ quality: name.endsWith('-r.webp') ? 74 : 86 })
    .toFile('dist/phone/' + name)
}
