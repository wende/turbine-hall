import { lamps } from './fixtures.js'
import { iris } from './chasm.js'

// Each pair of tubes has a quiet ballast. The camera's right axis sets
// the stereo position as you pass underneath or turn towards the gallery.
const strips = lamps.filter((lamp) => lamp.tubeHalfLength)
export function acoustics() {
  let ctx,
    volume,
    noise,
    verb,
    below,
    next = 0,
    nextPan = 0,
    on = false
  const ballasts = []
  function build() {
    ctx = new AudioContext()
    volume = ctx.createGain()
    volume.gain.value = 0
    volume.connect(ctx.destination)
    function buffer(len, decay) {
      const b = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate)
      const data = b.getChannelData(0)
      for (let j = 0; j < data.length; j++)
        data[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / data.length, decay)
      return b
    }
    noise = buffer(7, 0)
    verb = ctx.createConvolver()
    verb.buffer = buffer(3.6, 3.15)
    verb.connect(volume)
    below = ctx.createGain()
    below.gain.value = 0
    below.connect(volume)
    below.connect(verb)
    // Two close pitches beat against each other as the chamber opens up.
    for (const frequency of [47.1, 47.36, 94.45, 141.4]) {
      const tone = ctx.createOscillator()
      tone.frequency.value = frequency
      tone.connect(below)
      tone.start()
    }
    const air = ctx.createBufferSource()
    air.buffer = noise
    air.loop = true
    const eq = ctx.createBiquadFilter()
    eq.type = 'lowpass'
    eq.frequency.value = 270
    const wind = ctx.createGain()
    wind.gain.value = 0.29
    air.connect(eq).connect(wind).connect(volume)
    air.start()
    for (const f of [49.3, 74, 99.1, 151.8]) {
      const sine = ctx.createOscillator(),
        gain = ctx.createGain()
      sine.frequency.value = f
      gain.gain.value = 0.009
      sine.connect(gain).connect(verb)
      sine.start()
    }
    for (const [i, { position }] of strips.entries()) {
      const tone = ctx.createOscillator()
      tone.type = 'triangle'
      tone.frequency.value = 99.7 + 0.23 * i
      const level = ctx.createGain(),
        stereo = ctx.createStereoPanner()
      level.gain.value = 0
      tone.connect(level).connect(stereo).connect(volume)
      tone.start()
      ballasts.push({ position, level, stereo })
    }
  }
  function toggle() {
    if (!ctx) build()
    ctx.resume()
    on = !on
    volume.gain.setTargetAtTime(on ? 0.68 : 0, ctx.currentTime, 0.075)
    return on
  }
  function step(kind) {
    if (!on) return
    const t = ctx.currentTime,
      gain = ctx.createGain(),
      src = ctx.createBufferSource(),
      eq = ctx.createBiquadFilter()
    src.buffer = noise
    eq.type = 'lowpass'
    const splash = kind === 'splash'
    const decay = splash ? 1.18 : kind === 'land' ? 0.36 : 0.214
    eq.frequency.setValueAtTime(splash ? 2550 : 460 + Math.random() * 320, t)
    if (splash) eq.frequency.exponentialRampToValueAtTime(175, t + decay)
    gain.gain.setValueAtTime(splash ? 0.49 : 0.32, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay)
    src.connect(eq).connect(gain)
    gain.connect(volume)
    gain.connect(verb)
    src.start(t, Math.random() * 5, decay + 0.03)
  }
  function tick(camera, options) {
    if (!on) return
    if (ctx.currentTime >= nextPan) {
      const { x, y, z } = camera.position
      const right = camera.matrixWorld.elements
      const depth = Math.max(0, Math.min(1, -y * 0.15))
      const gain = options.night ? 0.022 * options.work * (1 - depth) : 0
      const near = Math.max(0, 1 - Math.hypot(x - iris.x, z - iris.z) / 24)
      below.gain.setTargetAtTime(depth * (0.006 + 0.012 * near), ctx.currentTime, 0.25)
      for (const { position, level, stereo } of ballasts) {
        const dx = position[0] - x,
          dy = position[1] - y,
          dz = position[2] - z
        const d2 = dx * dx + dy * dy + dz * dz
        const pan = (dx * right[0] + dy * right[1] + dz * right[2]) / Math.sqrt(1 + d2)
        level.gain.setTargetAtTime(gain / (1 + 0.24 * d2), ctx.currentTime, 0.075)
        stereo.pan.setTargetAtTime(pan, ctx.currentTime, 0.045)
      }
      nextPan = ctx.currentTime + 0.05
    }
    if (ctx.currentTime < next) return
    const t = ctx.currentTime,
      osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.frequency.setValueAtTime(615 + Math.random() * 310, t)
    osc.frequency.exponentialRampToValueAtTime(1590, t + 0.061)
    gain.gain.setValueAtTime(0.023, t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.138)
    osc.connect(gain).connect(verb)
    osc.start(t)
    osc.stop(t + 0.14)
    next = t + 2 + Math.random() * 7
  }
  return { toggle, step, tick }
}
