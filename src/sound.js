export function acoustics() {
  let ctx,
    volume,
    noise,
    verb,
    next = 0,
    on = false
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
  }
  function toggle() {
    if (!ctx) build()
    ctx.resume()
    on = !on
    volume.gain.setTargetAtTime(on ? 0.68 : 0, ctx.currentTime, 0.075)
    return on
  }
  function step() {
    if (!on) return
    const t = ctx.currentTime,
      gain = ctx.createGain(),
      src = ctx.createBufferSource(),
      eq = ctx.createBiquadFilter()
    src.buffer = noise
    eq.type = 'lowpass'
    eq.frequency.value = 460 + Math.random() * 320
    gain.gain.setValueAtTime(0.32, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.214)
    src.connect(eq).connect(gain)
    gain.connect(volume)
    gain.connect(verb)
    src.start(t, Math.random() * 6, 0.24)
  }
  function tick() {
    if (!on || ctx.currentTime < next) return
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
