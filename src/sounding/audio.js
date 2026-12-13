// Under the electrical hum, the room, the bell and the voices beyond the water
// share a low A. Slight differences in pitch let the room beat against itself.
const rand = (a, b) => a + (b - a) * Math.random()

export function soundscape() {
  let ctx, output, internal, room, wet, world, noise, ring, receiver, throat, motor, surf
  let muted = false,
    paused = false,
    freeze,
    zone,
    left = false,
    power = true
  let nextRing = 0,
    nextRoom = 0,
    nextBeat = 0,
    nextBreath = 0,
    nextCall = 0,
    nextMix = 0
  let running = false,
    inWater = false,
    nextWake = 0

  function gain(dest, level) {
    const node = ctx.createGain()
    node.gain.value = level
    node.connect(dest)
    return node
  }
  function filter(dest, type, hz, q = 0.65) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(dest)
    return node
  }
  function pan(dest, p) {
    const node = ctx.createStereoPanner()
    node.pan.value = p
    node.connect(dest)
    return node
  }
  function buffer(seconds, channels = 1) {
    return ctx.createBuffer(channels, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate)
  }
  function sample(dest, data, at, loop = false) {
    const src = ctx.createBufferSource()
    src.buffer = data
    src.loop = loop
    src.connect(dest)
    src.start(at, loop ? rand(0, data.duration) : 0)
    return src
  }
  function sweep(param, start, end, t, length) {
    param.setValueAtTime(start, t)
    if (start !== end) param.exponentialRampToValueAtTime(end, t + length)
  }
  function envelope(dest, t, level, attack, decay) {
    const v = gain(dest, 0)
    v.gain.setValueAtTime(0, t)
    v.gain.linearRampToValueAtTime(level, t + attack)
    v.gain.exponentialRampToValueAtTime(level * 0.003, t + attack + decay)
    return v
  }
  function tone(dest, t, a, b, level, decay, attack = 0.004, wave = 'sine') {
    const osc = ctx.createOscillator()
    osc.type = wave
    sweep(osc.frequency, a, b, t, attack + decay * 0.56)
    osc.connect(envelope(dest, t, level, attack, decay))
    osc.start(t)
    osc.stop(t + attack + decay)
    return osc
  }
  function air(dest, t, a, b, level, decay, attack = 0.008, q = 0.72) {
    const band = filter(envelope(dest, t, level, attack, decay), 'bandpass', a, q)
    sweep(band.frequency, a, b, t, attack + decay * 0.48)
    sample(band, noise, t, true).stop(t + attack + decay)
  }

  // Model both gongs and the clapper as a single short sample. Reusing the
  // strike train keeps its rhythm exact on phones with uneven frame times.
  function telephone() {
    const b = buffer(1.64),
      data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++) {
      const t = i / b.sampleRate
      let x = 0
      for (const gong of [0, 1]) {
        const f = gong ? 814 : 692
        const elapsed = t - gong * 0.051
        if (elapsed < 0) continue
        const age = elapsed - Math.min(11, Math.floor(elapsed / 0.102)) * 0.102
        const phase = 2 * Math.PI * age * f
        const bell = Math.sin(phase) + 0.41 * Math.sin(phase * 2.71) + 0.21 * Math.sin(phase * 4.12)
        x += Math.min(1, age * 500) * Math.exp(-age * 21) * bell + rand(-1, 1) * 0.34 * Math.exp(-age * 380)
      }
      data[i] = x * 0.074
    }
    return b
  }

  function build() {
    output = gain(ctx.destination, 0)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 10
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.18
    limiter.connect(output)
    internal = limiter
    room = filter(limiter, 'lowpass', 16500)
    world = gain(room, 1)

    // Independent early reflections in each ear, then a long diffuse tail.
    noise = buffer(4)
    const n = noise.getChannelData(0)
    for (let i = 0; i < n.length; i++) n[i] = rand(-1, 1)
    const impulse = buffer(3.35, 2)
    for (let ear = 0; ear < 2; ear++) {
      const data = impulse.getChannelData(ear)
      for (let i = 0; i < data.length; i++) {
        const t = i / impulse.sampleRate
        if (t > 0.032) data[i] = rand(-1, 1) * Math.exp(-2.04 * t)
      }
      for (const t of [0.018, 0.042, 0.087]) data[Math.floor((t + rand(0, 0.007)) * impulse.sampleRate)] = 9
    }
    const verb = ctx.createConvolver()
    verb.buffer = impulse
    wet = gain(room, 0.38)
    verb.connect(wet)
    world.connect(filter(verb, 'lowpass', 3900))

    ring = telephone()
    receiver = emitter()
    throat = emitter()
    motor = gain(world, 0)
    surf = gain(world, 0)
    for (const [dest, hz, volume] of [
      [world, 54.91, 0.022],
      [world, 55.22, 0.017],
      [motor, 100, 0.021],
      [motor, 150.16, 0.014],
      [motor, 299.8, 0.004],
      [surf, 82.3, 0.022],
      [surf, 110.6, 0.009],
      [surf, 155.5, 0.009],
    ]) {
      const osc = ctx.createOscillator()
      osc.frequency.value = hz
      osc.connect(gain(dest, volume))
      osc.start()
    }
    for (const side of [-0.85, 0.85]) {
      sample(filter(gain(pan(world, side), 0.18), 'lowpass', 265), noise, 0, true)
      sample(filter(gain(pan(surf, side), 0.067), 'bandpass', 625, 0.52), noise, 0, true)
    }
  }

  function mix() {
    if (!ctx) return
    clearTimeout(freeze)
    if (!paused && ctx.state !== 'running') ctx.resume().catch(() => {})
    output.gain.setTargetAtTime(muted || paused ? 0 : 0.92, ctx.currentTime, 0.015)
    if (paused) freeze = setTimeout(() => ctx.suspend().catch(() => {}), 100)
  }
  function start() {
    if (!ctx) {
      // The game remains playable on devices where audio is unavailable.
      try {
        ctx = new AudioContext()
        build()
      } catch {
        ctx?.close().catch(() => {})
        ctx = null
        return
      }
    }
    mix()
  }
  function setMuted(value) {
    muted = value
    mix()
  }
  function pause(value) {
    paused = value
    mix()
  }

  function step(kind) {
    if (!ctx || paused) return
    const t = ctx.currentTime
    left = !left
    const boot = pan(world, left ? -0.18 : 0.18)
    const weight = kind === 'walk' ? (running ? 1.15 : 0.8) : 1.55
    const splash = kind === 'splash'
    tone(boot, t, rand(95, 119), 38, 0.083 * weight, 0.18)
    air(boot, t, rand(400, 680), 130, 0.49 * weight, 0.21)
    air(boot, t + 0.055, 1800, 450, 0.09 * weight, 0.15)
    if (splash || inWater) {
      air(boot, t + 0.02, 2700, 320, splash ? 0.53 : 0.135, splash ? 1.75 : 0.49, 0.038)
      for (let i = 0; i < (splash ? 18 : 3); i++) {
        const f = rand(180, 810)
        tone(boot, t + rand(0.03, splash ? 0.82 : 0.21), f, f * 2.1, 0.017, rand(0.05, 0.14))
      }
    }
  }

  // Move a pitched source through two formants. The beating harmonics give
  // the distant choir and the hunter a common, almost human vowel sound.
  function voice(dest, t, hz, ratio, level, length, soft) {
    const attack = soft ? length * 0.38 : 0.09
    const mouth = filter(dest, 'bandpass', soft ? 460 : 310, 2.5)
    sweep(mouth.frequency, soft ? 460 : 310, soft ? 275 : 690, t, length * 0.62)
    const vowel = gain(mouth, 1)
    vowel.connect(filter(gain(dest, 0.29), 'bandpass', soft ? 880 : 1250, 4))
    const fold = tone(vowel, t, hz, hz * ratio, level, length - attack, attack, 'sawtooth')
    const tremor = ctx.createOscillator()
    sweep(tremor.frequency, soft ? 4.7 : 28, soft ? 3.2 : 11, t, length)
    tremor.connect(gain(fold.detune, soft ? 17 : 130))
    tremor.connect(gain(vowel.gain, soft ? 0.06 : 0.36))
    tremor.start(t)
    tremor.stop(t + length)
    air(dest, t, 640, 210, level * 0.48, length - attack, attack, 2)
  }

  function cue(name, bellIndex = 0) {
    if (!ctx) return
    const t = ctx.currentTime
    if (name === 'torch' || name === 'switch' || name === 'phone') {
      const heavy = name !== 'torch'
      air(world, t, 4150, 920, heavy ? 0.3 : 0.17, 0.057, 0.001)
      air(world, t + (heavy ? 0.095 : 0.036), 1300, 205, heavy ? 0.48 : 0.21, 0.125, 0.002)
      tone(world, t + 0.02, heavy ? 220 : 660, 122, 0.059, 0.083)
      if (name === 'phone') {
        receiver.input.gain.setTargetAtTime(0, t, 0.019)
        air(world, t + 0.13, 1700, 540, 0.095, 3.2)
        for (const hz of [376, 421]) tone(world, t + 0.19, hz, hz * 0.68, 0.027, 1.95, 0.09)
      }
    } else if (name === 'trip') {
      power = false
      motor.gain.setTargetAtTime(0, t, 0.035)
      air(world, t, 1300, 82, 0.63, 0.64)
      tone(world, t, 113, 24, 0.17, 2.13, 0.006, 'triangle')
      tone(world, t + 0.17, 362, 73, 0.043, 2.3)
    } else if (name === 'bell') {
      // A tritone separates the pair. The upper bell is already audible
      // as a faint harmonic in the cave water.
      const pitch = bellIndex === 1 ? Math.SQRT2 : 1
      air(world, t, 1870, 111, 0.54, 0.56)
      for (const [hz, level, length] of [
        [110, 0.102, 10],
        [220.2, 0.093, 8],
        [222.1, 0.047, 6],
        [262, 0.075, 7],
        [327.4, 0.049, 5],
        [440.6, 0.055, 6],
        [648.3, 0.036, 3],
        [887, 0.02, 2],
        [1139, 0.027, 1.15],
      ])
        tone(world, t, hz * pitch, hz * pitch, level, length, rand(0.003, 0.022))
    } else if (name === 'wake' || name === 'catch') {
      const close = name === 'catch',
        dest = close ? world : throat.input
      nextCall = t + 2.3
      tone(world, t, 89, 29, 0.21, 2.25)
      voice(dest, t, close ? 104 : 69, 0.48, 0.53, 2.8, false)
      voice(dest, t + 0.12, 46, 1.36, 0.37, 2.45, false)
      air(dest, t, close ? 3100 : 1300, 150, 0.47, 1.3, 0.07)
    } else if (name === 'hide') {
      air(world, t, 930, 290, 0.27, 0.71, 0.12)
      tone(world, t + 0.21, 134, 54, 0.135, 0.37)
    } else if (name === 'knock') {
      // Three impacts with a long, bending tail in the sky.
      for (const dt of [0, 0.82, 2.25]) {
        tone(world, t + dt, 142, 32, 0.24, 1.56, 0.014, 'triangle')
        tone(world, t + dt, 67, 48, 0.21, 1.83, 0.012)
        air(world, t + dt, 720, 94, 0.42, 0.58, 0.012)
      }
    } else if (name === 'gate') {
      air(world, t, 190, 590, 0.43, 4.8, 0.33)
      tone(world, t, 61, 43, 0.16, 5.2, 0.58, 'triangle')
      for (let i = 0; i < 13; i++) {
        const at = t + 0.04 * i + 0.011 * i * i
        air(world, at, 1250, 370, 0.24, 0.24)
        tone(world, at, rand(230, 370), 142, 0.046, 0.48)
      }
    } else if (name === 'cross' || name === 'end') {
      air(world, t, 175, 2700, 0.18, 3.4, 0.84)
      for (const hz of [55, 82.41, 110.5, 164.81, 233]) {
        tone(world, t, hz * (name === 'end' ? 1 : 0.78), hz, 0.058, 7.8, 0.99)
      }
    }
  }

  function emitter() {
    const stereo = pan(world, 0)
    const lowpass = filter(stereo, 'lowpass', 5500)
    const input = gain(lowpass, 0.58)
    function track(camera, point, t, audible) {
      if (!audible || !point) {
        input.gain.setTargetAtTime(0, t, 0.035)
        return
      }
      const dx = point.x - camera.position.x
      const dy = point.y - camera.position.y
      const dz = point.z - camera.position.z
      const d = Math.hypot(dx, dy, dz, 0.5)
      const m = camera.matrixWorld.elements
      const side = (m[0] * dx + m[1] * dy + m[2] * dz) / d
      const behind = Math.max(0, (m[8] * dx + m[9] * dy + m[10] * dz) / d)
      stereo.pan.setTargetAtTime(side * 0.94, t, 0.04)
      lowpass.frequency.setTargetAtTime(7800 / (1 + 0.078 * d + 2.8 * behind), t, 0.065)
      input.gain.setTargetAtTime(1 / (1 + 0.11 * d), t, 0.046)
    }
    return { input, track }
  }

  function ambience(t) {
    const side = pan(world, rand(-0.88, 0.88))
    if (zone === 'hall') {
      // A pipe contracting high over the catwalk.
      const hz = rand(198, 278)
      for (const delay of [0, rand(0.13, 0.36)]) {
        air(side, t + delay, 1120, 360, 0.13, 0.24)
        tone(side, t + delay, hz, hz * 0.94, 0.036, 1.4)
        tone(side, t + delay, hz * 2.61, hz * 2.58, 0.012, 0.62)
      }
      nextRoom = t + rand(5, 11)
    } else if (zone === 'cave') {
      const hz = rand(370, 820)
      tone(side, t, hz, hz * 2.12, 0.037, 0.153)
      air(side, t, 1700, 470, 0.067, 0.23)
      if (Math.random() < 0.26) voice(side, t + 0.37, 83, 0.64, 0.095, 3.8, true)
      nextRoom = t + rand(1.6, 4.8)
    } else {
      const hz = [110, 146.83, 164.81, 207.65][Math.floor(Math.random() * 4)]
      voice(side, t, hz, 0.973, 0.135, 9.1, true)
      voice(pan(world, -side.pan.value), t + 0.53, hz * 1.493, 1.02, 0.072, 8.3, true)
      tone(side, t + 0.94, hz * 2.7, hz * 1.87, 0.025, 4.1, 1.66)
      air(side, t, 210, 1080, 0.092, 4.6, 1.46)
      nextRoom = t + rand(3.35, 5.4)
    }
  }

  function tick(_dt, camera, state) {
    if (!ctx || paused) return
    const t = ctx.currentTime
    running = state.running
    inWater = state.zone === 'cave' && camera.position.y < -12.35
    if (zone !== state.zone) {
      zone = state.zone
      nextRoom = t + (zone === 'shore' ? 0.12 : 1.3)
      wet.gain.setTargetAtTime(zone === 'cave' ? 0.78 : 0.4, t, 0.5)
      motor.gain.setTargetAtTime(zone === 'hall' && power ? 1 : 0, t, 0.32)
      surf.gain.setTargetAtTime(zone === 'hall' ? 0 : zone === 'shore' ? 1 : 0.66, t, 0.44)
    }
    const stress = Math.min(1, Math.max(state.tension || 0, running ? 0.37 : 0))
    if (t >= nextMix) {
      nextMix = t + 0.048
      receiver.track(camera, state.phonePosition, t, state.phone)
      throat.track(camera, state.hunter, t, !!state.hunter)
      room.frequency.setTargetAtTime(state.hidden ? 805 : 16500 - stress * 6200, t, 0.092)
      world.gain.setTargetAtTime(state.hidden ? 0.59 : 1, t, 0.11)
    }
    if (state.phone && t >= nextRing) {
      sample(receiver.input, ring, t)
      nextRing = t + 3.59
    }
    if (t >= nextRoom) ambience(t)
    if (state.hunter && t >= nextWake) {
      // The trailing fins sweep the surface between calls. This stays
      // audible while hiding so a player can place the visitor by ear.
      air(throat.input, t, 435, 1820, 0.16, 0.54, 0.16)
      air(throat.input, t + 0.2, 2420, 830, 0.13, 0.49, 0.03)
      tone(throat.input, t + 0.14, 147, 53, 0.064, 0.39)
      nextWake = t + rand(0.82, 1.18) - stress * 0.34
    }
    if (state.hunter && t >= nextCall) {
      voice(throat.input, t, rand(48, 69), 0.65, 0.32, 1.85, false)
      air(throat.input, t + 0.45, 1550, 330, 0.19, 1.32, 0.23)
      nextCall = t + rand(2.5, 4.2) - stress
    }
    if (stress > 0.13 && t >= nextBeat) {
      tone(internal, t, 102, 43, 0.145 * stress, 0.245, 0.013)
      tone(internal, t + 0.154, 127, 55, 0.093 * stress, 0.209, 0.016)
      nextBeat = t + 1.02 - 0.61 * stress
    }
    if (stress > 0.18 && t >= nextBreath) {
      air(internal, t, 680, 1530, 0.156 * stress, 0.68, 0.17, 1.63)
      air(internal, t + 0.52, 1190, 370, 0.22 * stress, 0.89, 0.14, 1.28)
      nextBreath = t + rand(2.67, 3.35) - 1.42 * stress
    }
  }

  return { start, setMuted, pause, step, cue, tick }
}
