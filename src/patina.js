import * as T from 'three'
import { rng, bays, machines } from './building.js'
import { merge } from './building.js'

export function dressing(w, scene) {
  const { box, bar, pipe, wire, hoop, part, block, rand } = w
  const PI = Math.PI,
    turn = PI * 2
  const shades = []
  const shade = (x, z, rx, rz, a = 0, y = 0.007) => {
    const g = new T.PlaneGeometry(rx * 2, rz * 2)
      .rotateX(-PI / 2)
      .rotateY(a)
      .translate(x, y, z)
    shades.push(g)
  }
  function barrel(x, z, c, y = 0) {
    pipe('metal', [x, y + 0.027, z], [x, y + 0.896, z], 0.314, c, 24)
    for (const dy of [0.033, 0.279, 0.62, 0.9])
      hoop('patina', [x, dy + y, z], 0.316, 0.015, 'y', 0xb9a897, 24)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1
      pipe('iron', [x + s * 0.2, y + 0.886, z], [x + s * 0.2, y + 0.922, z], i ? 0.033 : 0.056)
    }
    pipe('metal', [x, y + 0.33, z], [x, y + 0.51, z], 0.317, 0xe3ceae, 24)
    if (!y) {
      block(x, z, 0.65, 0.65)
      shade(x, z, 0.62, 0.6)
    }
  }
  function pallet(x, z, y, a) {
    const place = (dx, dy, dz, w, h, d) =>
      box(
        'timber',
        x + Math.cos(a) * dx + Math.sin(a) * dz,
        y + dy,
        z - Math.sin(a) * dx + Math.cos(a) * dz,
        w,
        h,
        d,
        rand() > 0.5 ? 0xffead8 : 0xc2b7ac,
        [0, a, 0],
      )
    for (let j = 0; j < 7; j++) place(j * 0.203 - 0.61, 0.148, 0, 0.159, 0.05, 1.17)
    for (const j of [-0.479, 0, 0.479]) place(0, 0.068, j, 1.38, 0.118, 0.089)
    if (!y) {
      shade(x, z, 1.34, 0.99, a)
      block(x, z, 1.26, 1)
    }
  }
  function reel(x, z, r) {
    const h = r * 1.38
    for (const dy of [0.056, h - 0.056]) {
      pipe('timber', [x, dy - 0.052, z], [x, dy + 0.052, z], r, 0xe4ddca, 34)
      hoop('iron', [x, dy, z], r, 0.015, 'y')
    }
    pipe('iron', [x, 0.08, z], [x, h, z], 0.59 * r)
    pipe('black', [x, h, z], [x, h + 0.01, z], 0.134)
    for (let j = 0; j < 10; j++) {
      const a = (j * turn) / 10
      pipe(
        'iron',
        [x + r * 0.39 * Math.cos(a), h - 0.015, z + r * 0.39 * Math.sin(a)],
        [x + r * 0.39 * Math.cos(a), h + 0.024, z + r * 0.39 * Math.sin(a)],
        0.022,
        0xd4ccbf,
        6,
      )
    }
    for (let i = 0; i < 16; i++)
      hoop('black', [x, h * 0.16 + i * 0.045 * h, z], (0.778 + 0.008 * rand()) * r, 0.025, 'y', undefined, 24)
    block(x, z, 1.77 * r, 1.77 * r)
    shade(x, z, r * 1.5, r * 1.65)
  }
  for (const z of machines) shade(3.12, z, 2.77, 3.54)
  for (const z of bays) {
    shade(-7.12, z, 1.95, 4)
    for (const x of [-7.36, 4.78]) shade(x, z + 2.42, 1.35, 1.4)
  }
  const red = 0xb63e2d,
    turq = 0x488579,
    light = 0xb5b5a5
  for (const [x, z, c] of [
    [-5.67, 9.23, red],
    [-4.87, 9.47, light],
    [-6.06, 8.52, turq],
    [-6.51, -3.16, red],
    [-5.58, -3.34, red],
    [-6.36, -4.13, light],
    [-2.32, -15.6, red],
    [-3.13, -15.15, turq],
    [1.84, -14.53, red],
    [5.53, -5.24, turq],
    [5.6, -4.25, red],
    [-5.9, 14.4, red],
    [-1.23, 16.54, turq],
  ])
    barrel(x, z, c)
  // Fallen steel drum and two long discarded ducts.
  pipe('metal', [-4.93, 0.336, 8.69], [-4.4, 0.336, 7.94], 0.318, red, 28)
  for (const t of [0, 0.28, 0.66, 1])
    pipe(
      'iron',
      [-4.93 + 0.53 * t, 0.336, 8.69 - 0.75 * t],
      [-4.93 + 0.53 * t + 0.013, 0.336, 8.69 - 0.75 * t - 0.02],
      0.335,
      0xeaad7e,
      28,
    )
  shade(-4.65, 8.32, 0.68, 0.984)
  block(-4.65, 8.32, 0.84, 1)
  reel(-3.71, 7.16, 0.65)
  reel(-5.3, -9.6, 0.815)
  reel(1.38, 15.46, 0.569)
  for (const [x, z, a, count] of [
    [-6.2, 6.17, 0.23, 2],
    [-5.5, 0.87, -0.57, 3],
    [2.43, -15.73, 0.11, 3],
    [-1.63, -16.39, 0.24, 2],
    [5.86, 5.67, 0.02, 3],
    [-4.62, 15.37, 0.68, 2],
  ]) {
    for (let i = 0; i < count; i++) pallet(x, z, i * 0.172, a + i * 0.12)
  }
  barrel(-5.56, 1.14, light, 0.516)
  for (let i = 0; i < 2; i++) {
    const d = i * 0.117
    wire(
      i ? 'patina' : 'black',
      [
        [-3.75, 0.48, 7.65],
        [-3.08, 0.089, 7.28],
        [-2.68, 0.037, 6.34 - d],
        [-1.56, 0.04, 5.56 - d],
        [-1.11 + d, 0.037, 5.99],
        [-1.8, 0.037, 6.95 + d],
        [-2.44, 0.037, 8.14 + d],
        [-1.34, 0.042, 8.73 + d],
        [0.1, 0.041, 8.04 + d],
        [0.64 + d, 0.037, 5.41],
        [1.6, 0.039, 4 + d],
        [3, 0.042, 2.67 + d],
        [4, 0.34, 1.46],
      ],
      i ? 0.023 : 0.031,
      undefined,
      130,
      7,
    )
  }
  wire(
    'black',
    [
      [-7, 0.04, -6],
      [-4.72, 0.05, -7.41],
      [-3.93, 0.054, -8.6],
      [-2.35, 0.032, -8.59],
      [-1.45, 0.04, -6.11],
      [0.89, 0.04, -4.59],
      [1.8, 0.04, -0.35],
    ],
    0.028,
    undefined,
    78,
  )
  for (let i = 0; i < 8; i++)
    hoop('black', [-4.17, 0.035 + i * 0.023, 5.04], 0.411 + rand() * 0.195, 0.018, 'y', undefined, 34)
  for (const z of [-5.62, 3.55, 11.49]) {
    for (let j = 0; j < 11; j++) {
      const a = rand() * 2.9
      box(
        'timber',
        -6 + rand() * 1.75,
        0.038 + j * 0.015,
        z + rand() - 0.5,
        0.103 + rand() * 0.14,
        0.032,
        0.8 + rand() * 1.41,
        0xbda991,
        [rand() * 0.06, a, rand() * 0.06],
      )
    }
  }
  // Scattered masonry, fragments of glass, scraps of old paperwork.
  const chunks = new T.DodecahedronGeometry(1, 0)
  for (let i = 0; i < 1280; i++) {
    const x = i < 830 ? (rand() > 0.34 ? -1 : 1) * (3.45 + rand() * 3.96) : rand() * 13 - 6.5
    const z = rand() * 33.5 - 16.75
    const s = 0.014 + Math.pow(rand(), 3) * (i < 830 ? 0.182 : 0.084)
    const h = s * (0.25 + 0.45 * rand())
    if (i % 11 === 0)
      box('masonry', x, h * 0.48, z, s * 1.9, h, s * 1.05, 0xbb7d57, [0.04, rand() * 3, 0.013])
    else if (i % 29 === 0) box('mark', x, 0.009, z, 0.13, 0.004, 0.197, 0xa48d76, [0, rand() * 3, 0])
    else
      part(
        i % 9 ? 'stone' : 'iron',
        chunks
          .clone()
          .scale(s, h, s * 0.65)
          .rotateY(rand() * 6)
          .translate(x, 0.01, z),
        [0xd7d5c6, 0x64594e, 0x8c7c78, 0xc38963][i % 4],
        s * 0.93,
      )
    if (s > 0.066) shade(x, z, s * 1.75, s * 1.33)
  }
  // Windblown ivy. Individual bent, tapered leaves catch the light edge-on.
  function leaf(x, y, z, s, a, tilt, col) {
    const g = new T.BufferGeometry()
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0, 0, 0, -0.43, 0.38, 0, 0, 0.49, 0.162, 0.44, 0.36, 0, 0, 1.15, 0.019],
        3,
      ),
    )
    g.setAttribute('uv', new T.Float32BufferAttribute([0.5, 0, 0, 0.36, 0.5, 0.5, 1, 0.36, 0.5, 1], 2))
    g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4])
    g.computeVertexNormals()
    g.scale(s, s, s).rotateX(tilt).rotateY(a).translate(x, y, z)
    part('leaf', g, col)
  }
  const greens = [0x627024, 0x899137, 0x456331, 0x616d36, 0x394510, 0x536620, 0xa19742]
  for (const z of [-15, -10, -5, 0, 5, 10, 15]) {
    for (let j = 0; j < 11; j++) {
      const start = z + (j % 2 ? 1 : -1) * (1.78 - rand() ** 2 * 1.65)
      let x = -7.65 + rand() * 0.21,
        y = 6.9 + rand() * 1.6,
        zz = start
      const len = 8 + Math.floor(rand() * 45)
      const points = [[x, y, zz]]
      for (let l = 0; l < len; l++) {
        zz += (rand() - 0.5) * 0.165 + 0.048 * Math.sin(j + z + l * 0.17)
        y -= 0.084
        x += 0.023 * Math.cos(l * 0.15 + j)
        if (l % 5 === 0) points.push([x, y, zz])
        leaf(
          x,
          y,
          zz,
          0.07 + rand() * 0.133,
          (l % 2 ? 0 : PI) + rand() * 1.8 - 0.9,
          1.55 + rand() * 1.1,
          greens[(rand() * 7) | 0],
        )
      }
      points.push([x, y, zz])
      wire('iron', points, 0.008, 0x7d8240, 12, 4)
    }
    for (let j = 0; j < 8; j++) {
      let x = -6.66 + rand() * 0.6,
        zz = z + rand() * 4 - 2
      for (let i = 0; i < 19; i++)
        leaf(
          x + rand() * 0.32,
          0.01,
          zz + rand() * 0.33,
          0.068 + rand() * 0.32,
          rand() * turn,
          rand() * 1.22,
          greens[i % 7],
        )
    }
  }
  for (let i = 0; i < 865; i++)
    leaf(
      rand() * 12 - 7,
      0.012,
      rand() * 33 - 16,
      0.027 + rand() * 0.08,
      rand() * turn,
      PI * 0.49,
      [0x896031, 0x80622a, 0xd9a343, 0x5e3a16][i % 4],
    )
  // Far trees in the courtyard break up the glazing and cast leaf shadows.
  for (let j = 0; j < 13; j++) {
    const x = -10.7 - rand() * 5.4,
      z = -23 + rand() * 38,
      h = 3 + rand() * 6.4
    bar('timber', [x, -1, z], [x + 0.33, h, z], 0.18, 0.18, 0x5a4a39)
    for (let b = 0; b < 7; b++) {
      const X = x + rand() * 3.2 - 1.6,
        Y = h * 0.58 + rand() * h * 0.62,
        Z = z + rand() * 5 - 2.5
      bar('timber', [x + 0.16, h * 0.44, z], [X, Y, Z], 0.07, 0.062, 0x514330)
      for (let l = 0; l < 34; l++) {
        leaf(
          X + rand() * 2 - 1,
          Y + rand() * 1.4 - 0.7,
          Z + rand() * 2.4 - 1.2,
          0.17 + rand() * 0.34,
          rand() * turn,
          rand() * PI,
          greens[l % 7],
        )
      }
    }
  }
  const g = merge(shades)
  const contact = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;void main(){float a=1.-smoothstep(.07,.5,length(v-.5));gl_FragColor=vec4(.001,.001,.001,a*a*.79);}',
    }),
  )
  scene.add(contact)
  stencils(scene)
}

function stencils(scene) {
  const rand = rng(3115)
  function label(x, y, z, width, height, words, ink = '#e7d8b8', angle = 0, style = 'text') {
    const c = document.createElement('canvas')
    c.width = 768
    c.height = Math.max(52, Math.round((768 * height) / width))
    const g = c.getContext('2d')
    const W = c.width,
      H = c.height
    g.fillStyle = ink
    if (style === 'stripe') {
      for (let i = -1; i < 7; i++) {
        g.beginPath()
        g.moveTo(i * 158 - 96, H)
        g.lineTo(i * 158 + 5, 0)
        g.lineTo(i * 158 + 83, 0)
        g.lineTo(i * 158 - 18, H)
        g.fill()
      }
    } else {
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '900 ' + Math.floor(H * 1.07) + 'px Helvetica Neue, Arial, sans-serif'
      g.fillText(words, W / 2, H * 0.531, W * 0.96)
      if (style === 'number') g.clearRect(0, H * 0.5, W, H * 0.018)
    }
    g.globalCompositeOperation = 'destination-out'
    for (let j = 0; j < 6000; j++) {
      const s = 1 + rand() ** 5 * 8
      g.globalAlpha = rand()
      g.fillRect(rand() * W, rand() * H, s, s * rand() * 1.8)
    }
    const tex = new T.CanvasTexture(c)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 4
    const mesh = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshStandardMaterial({
        map: tex,
        transparent: true,
        opacity: 0.83,
        depthWrite: false,
        roughness: 0.92,
      }),
    )
    mesh.position.set(x, y, z)
    mesh.rotation.y = angle
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  for (const x of [-4.33, 4.33]) label(x, 8.244, -4.515, 2.28, 0.813, '', '#231b18', 0, 'stripe')
  label(0, 8.22, -4.477, 2.45, 0.65, 'UDŹWIG 10 T', '#242223')
  label(0, 5.94, 17.482, 5.73, 1.05, 'TURBINOWNIA', '#eee1d0', Math.PI)
  label(0, 2.87, 17.27, 3.12, 2.18, '06', '#e6d5aa', Math.PI, 'number')
  for (const z of [-15, -10, -5, 0, 5, 10, 15]) {
    label(7.977, 5.653, z, 1.76, 1.21, '0' + (4 + z / 5), '#d9b866', -Math.PI / 2, 'number')
    label(-7.332, 2.08, z + 2.233, 0.316, 0.291, String(4 + z / 5), '#eee0d5', Math.PI)
  }
  for (const [i, z] of machines.entries())
    label(3.34, 0.303, z + 1.977, 1.711, 0.355, 'TG – 0' + (i + 1), '#222322')
  for (const x of [-2.4, 2.4]) label(x, 0.947, -17.458, 2.333, 0.447, 'ZAKAZ WSTĘPU', '#f8eadd')
}
