import sharp from 'sharp'
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
const get = async (url) =>
  (
    await promisify(execFile)(
      'curl',
      ['-fsSL', '--retry', '3', '--max-time', '60', '-A', 'TurbineHall-Demo/1.0', url],
      { encoding: 'buffer', maxBuffer: 48e6 },
    )
  ).stdout
const assets = {
  slabs: 'concrete_floor_damaged_01',
  brick: 'worn_brick_wall',
  cement: 'concrete_floor_02',
  plaster: 'rough_plaster_brick_04',
  rust: 'rusty_metal_04',
  steel: 'rusty_metal_02',
  corrugated: 'rusty_corrugated_iron',
  timber: 'wooden_rough_planks',
  paint: 'blue_plaster_weathered',
  tread: 'metal_grate_rusty',
  outside: 'autumn_meadow',
}
const queue = Object.entries(assets)
async function worker() {
  while (queue.length) {
    const [key, id] = queue.shift()
    const files = JSON.parse(await get('https://api.polyhaven.com/files/' + id))
    const high = ['slabs', 'brick', 'plaster', 'cement'].includes(key)
    const width = high ? 2048 : 1024
    if (key === 'outside') {
      await sharp(await get(files.tonemapped.url))
        .resize(4096, 2048)
        .webp({ quality: 89 })
        .toFile('public/surfaces/outside.webp')
    } else {
      for (const [k, ch] of [
        ['Diffuse', 'c'],
        ['nor_gl', 'n'],
        ['Rough', 'r'],
      ]) {
        const asset = files[k]?.[high ? '2k' : '1k']?.jpg ?? files[k]?.['1k']?.jpg
        if (!asset) {
          console.error('No ' + k, id, Object.keys(files))
          continue
        }
        const encoded = await sharp(await get(asset.url))
          .resize(ch === 'r' ? 1024 : width)
          .webp({ quality: ch === 'c' ? 86 : ch === 'n' ? 85 : 74 })
          .toBuffer()
        await writeFile('public/surfaces/' + key + '-' + ch + '.webp', encoded)
      }
    }
    console.log(key)
  }
}
await Promise.all([worker(), worker(), worker()])
