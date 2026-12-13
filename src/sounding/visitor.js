import * as T from 'three'
import { rng } from '../building.js'
import { waterLevel } from '../chasm.js'

const { sin, cos, PI } = Math
const tau = PI * 2
const ink = [0.038, 0.051, 0.059]
const shell = [0.41, 0.335, 0.238]
const bronze = [0.23, 0.117, 0.048]
const nacre = [0.167, 0.204, 0.193]
const pitch = [0.003, 0.001, 0.002]
const ember = [1.48, 0.077, 0.004]
const pearl = [3.7, 0.58, 0.024]

// The same shader draws both the direct view and the broken image on the
// lake. Filaments anchor at their roots, with drag increasing down the strand.
function carapace() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { seconds: { value: 0 }, hunger: { value: 0 }, water: { value: waterLevel } },
    vertexShader: `
      uniform float seconds, hunger;
      attribute vec3 pigment;
      attribute vec2 drift;
      varying vec3 base, local, point, norm;
      void main(){
        vec3 p=position;
        float t=seconds+drift.y;
        float wave=sin(2.5*t+6.*p.y)+.4*sin(5.2*t+10.*p.y);
        p+=drift.x*vec3(wave,.42*sin(2.8*t+9.*p.y),cos(1.7*t+6.6*p.y))*(.74+.39*hunger);
        point=(modelMatrix*vec4(p,1.)).xyz;
        norm=mat3(modelMatrix)*normal;
        base=pigment;
        local=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader: `
      varying vec3 base, local, point, norm;
      uniform float seconds, hunger, water;
      float hash(vec3 p){
        p=fract(p*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float grain(vec3 p){
        vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        vec3 d=vec3(1.,0.,0.);
        return mix(mix(mix(hash(i),hash(i+d.xyy),f.x),mix(hash(i+d.yxy),hash(i+d.xxy),f.x),f.y),
                   mix(mix(hash(i+d.yyx),hash(i+d.xyx),f.x),mix(hash(i+d.yxx),hash(i+d.xxx),f.x),f.y),f.z);
      }
      void main(){
        // The camera below the lake must not reflect the submerged body.
        if (point.y < water) discard;
        vec3 V=cameraPosition-point;
        float distanceToEye=length(V);
        V/=max(.001,distanceToEye);
        vec3 N=norm*inversesqrt(max(dot(norm,norm),.00001));
        if(dot(N,V)<0.) N=-N;
        float tide=.87+.13*sin(3.2*seconds+local.y*4.);
        vec3 col;
        if(base.r>3.) {
          // A sealed pearl with a slit that contracts as the visitor lunges.
          vec2 uv=(local.xy-vec2(0.,.331))/vec2(.079,.111);
          float angle=atan(uv.y,uv.x+.00001);
          float r=length(uv);
          float cloud=grain(vec3(uv*8.,seconds*.3));
          float thread=sin(57.*angle+5.*r+sin(21.*angle+seconds)+5.*cloud);
          float width=.35-.188*hunger+.034*sin(seconds*2.7);
          float slit=abs(uv.x)/width+1.145*uv.y*uv.y;
          float rim=exp(-3.2*abs(slit-1.));
          col=base*(.46+.34*thread+.14*rim)*(.84+.16*hunger)*tide*(.1+cloud*cloud*2.4);
          col+=vec3(3.9,1.52,.23)*rim;
          col*=smoothstep(.85,1.,slit)*(1.-smoothstep(.62,1.06,r));
          col+=vec3(.69,.82,1.)*exp(-43.*length(uv-vec2(-.18,.43)));
        } else if(base.r>1.) {
          col=base*tide*(.54+.68*hunger);
        } else {
          // Grain follows the shell as the neck turns. Dark mineral seams
          // break up the oily grazing reflections on each fluted plate.
          float stain=grain(local*16.);
          float salt=grain(local*vec3(103.,56.,101.)+stain*2.);
          float cut=sin(local.x*318.+local.z*166.+stain*12.+salt*3.);
          N=normalize(N+vec3(salt-.5,.46-stain,.34*cut)*.22);
          float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
          vec3 a=normalize(vec3(-.69,.99,.38)), b=normalize(vec3(1.,.33,-.77));
          float diffuse=max(0.,dot(N,a));
          float wet=pow(max(0.,dot(N,normalize(a+V))),58.);
          float edge=pow(max(0.,dot(N,normalize(b+V))),34.);
          float normalLight=.25+.75*smoothstep(.03,.25,base.r);
          vec3 surface=base*(.11+1.53*stain*(.14+salt)+.09*cut);
          col=surface*(vec3(.022,.048,.075)*(.74+N.y*.26)+diffuse*vec3(.23,.31,.36));
          col+=surface*vec3(.67,.128,.03)*max(0.,dot(N,b));
          col+=normalLight*(vec3(.099,.24,.31)*(wet+.42*rim)+vec3(.71,.117,.037)*edge);
          if(base.r<.01) col*=.08;
          col*=.53+.47*smoothstep(water,water+.11,point.y);
        }
        col=mix(col,vec3(.005,.016,.024),1.-exp(-.034*max(0.,distanceToEye-3.)));
        gl_FragColor=vec4(col,1.);
      }`,
  })
}

// Build one indexed mesh per articulated segment. Tube radii can change
// along the path and around the cross-section, as on a fluted shell.
function part(parent, origin, material, small) {
  const pos = [],
    pigment = [],
    drag = [],
    indices = []
  function skin(rows, sides, point, paint, sway = 0, phase = 0) {
    const start = pos.length / 3
    for (let i = 0; i <= rows; i++) {
      const t = i / rows
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides
        pos.push(...point(t, a, i))
        pigment.push(...(typeof paint === 'function' ? paint(t, a) : paint))
        drag.push(sway * t * t, phase)
        if (i === rows) continue
        const u = start + i * sides + j
        const v = start + i * sides + ((j + 1) % sides)
        indices.push(u, v, u + sides, v, v + sides, u + sides)
      }
    }
  }
  function line(points, radius, paint, sway = 0, phase = 0, sides = 8, rows = 14) {
    if (small) {
      rows = Math.max(4, Math.ceil(rows * 0.69))
      sides = Math.max(4, Math.floor(sides * 0.75))
    }
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    path.arcLengthDivisions = rows * 2
    const frames = path.computeFrenetFrames(rows, false)
    const centers = path.getSpacedPoints(rows)
    skin(
      rows,
      sides,
      (t, a, i) => {
        const r = typeof radius === 'function' ? radius(t, a) : radius
        return centers[i]
          .clone()
          .addScaledVector(frames.normals[i], cos(a) * r)
          .addScaledVector(frames.binormals[i], sin(a) * r)
          .toArray()
      },
      paint,
      sway,
      phase,
    )
  }
  function bead([x, y, z], [w, h, d], paint, n = 10) {
    skin(
      Math.ceil(n * 0.68),
      n,
      (t, a) => [x + w * cos(a) * sin(PI * t), y - h * cos(PI * t), z + d * sin(a) * sin(t * PI)],
      paint,
    )
  }
  function finish() {
    const g = new T.BufferGeometry()
    for (const [k, data, size] of [
      ['position', pos, 3],
      ['pigment', pigment, 3],
      ['drift', drag, 2],
    ])
      g.setAttribute(k, new T.Float32BufferAttribute(data, size))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, material)
    mesh.position.set(...origin)
    parent.add(mesh)
    return mesh
  }
  return { skin, line, bead, finish }
}

// A split bell with a hollow throat. Its clapper hangs in the opening.
function crown(body, material, small, random) {
  const { line, bead, skin, finish } = part(body, [0, 0.86, 0.065], material, small)
  bead([0, 0.31, -0.045], [0.24, 0.445, 0.188], pitch, 20)
  for (const s of [-1, 1]) {
    // Between the outer ribs, grow thin nested shards of mother of pearl.
    for (let i = 0; i < 8; i++) {
      const q = i / 7
      line(
        [
          [s * (0.011 + 0.069 * q), 0.858 - 0.156 * q, -0.125 - 0.064 * q],
          [s * (0.138 + 0.078 * q), 0.666 - 0.155 * q, 0.074 - 0.296 * q],
          [s * (0.176 + 0.072 * q), 0.458 - 0.118 * q, 0.183 - 0.375 * q],
          [s * (0.23 + 0.065 * q), 0.216 - 0.045 * q, 0.183 - 0.36 * q],
          [s * (0.352 + 0.027 * q), 0.042 + 0.091 * q, 0.142 - 0.415 * q],
        ],
        (t, a) => (0.006 + 0.064 * Math.pow(sin(PI * t), 0.55)) * (1 + 0.1 * cos(4 * a + 5 * t)),
        i === 0 ? shell : i % 3 === 1 ? bronze : nacre,
        0,
        0,
        10,
        19,
      )
    }
    for (let j = 0; j < 13; j++) {
      const h = j / 12,
        y = 0.09 + 0.51 * h,
        x = 0.23 - 0.094 * h
      line(
        [
          [s * x, y, 0.178],
          [s * x * 0.86, y - 0.047, 0.205],
          [s * x * (0.55 + random() * 0.23), y - 0.092 - random() * 0.08, 0.185],
        ],
        (t) => 0.021 * (1 - t) + 0.001,
        j % 4 === 0 ? bronze : shell,
        0.009,
        j,
        6,
        6,
      )
    }
    // Downturned whiskers shiver independently of the hard cowl.
    for (let j = 0; j < 6; j++) {
      const u = j / 5
      line(
        [
          [s * (0.27 - 0.13 * u), 0.1, 0.118 - u * 0.075],
          [s * (0.32 - 0.1 * u), -0.13, 0.15 - u * 0.032],
          [s * (0.28 - 0.06 * u), -0.31, 0.203],
          [s * (0.25 + 0.095 * random()), -0.35 - 0.5 * random(), 0.23],
        ],
        (t) => 0.023 * (1 - t) + 0.002,
        j % 3 === 1 ? bronze : ink,
        0.084,
        j * 2.39,
        6,
        14,
      )
    }
    for (let i = 0; i < 5; i++) {
      const q = i / 4
      line(
        [
          [s * 0.055, 0.289, 0.218],
          [s * (0.077 + 0.064 * q), 0.136, 0.23],
          [s * (0.113 - 0.044 * q), -0.093, 0.316],
          [s * 0.07, -0.193 - 0.075 * q, 0.265],
          [s * (0.035 - 0.103 * q), -0.264 - 0.18 * random(), 0.278],
        ],
        (t) => 0.013 * (1 - t) + 0.001,
        i === 0 ? bronze : ink,
        0.053,
        i + 0.63 * s,
        5,
        11,
      )
    }
  }
  line(
    [
      [0, 0.75, -0.035],
      [0, 0.649, 0.142],
      [0, 0.524, 0.243],
      [0, 0.396, 0.263],
    ],
    (t) => 0.012 + 0.019 * (1 - t) + 0.003 * cos(9 * PI * t),
    bronze,
    0,
    0,
    7,
    5,
  )
  skin(
    20,
    small ? 24 : 40,
    (t, a) => {
      const r = 0.087 + 0.007 * cos(t * tau) + 0.007 * cos(12 * a + t * tau)
      const theta = t * tau
      return [
        (r + 0.012 * cos(theta)) * sin(a),
        0.331 + (r + 0.033 + 0.012 * cos(theta)) * cos(a),
        0.257 + 0.014 * sin(theta),
      ]
    },
    (t, a) => (cos(a * 9) > 0.42 && t > 0.18 && t < 0.29 ? shell : bronze),
  )
  bead([0, 0.331, 0.257], [0.079, 0.111, 0.061], pearl, 24)
  return finish()
}

function arm(body, material, small, s) {
  const upper = part(body, [s * 0.412, 0.79, -0.014], material, small)
  const elbow = [s * 0.37, -0.735, -0.257]
  upper.bead([0, 0, 0], [0.139, 0.126, 0.118], nacre, 13)
  upper.line(
    [[0, 0.04, 0], [s * 0.17, -0.141, -0.035], [s * 0.246, -0.42, -0.166], elbow],
    (t, a) => (0.069 + 0.044 * sin(t * PI * 1.52 + 0.62)) * (1 + 0.12 * cos(5 * a)),
    ink,
    0,
    0,
    12,
    16,
  )
  for (let i = 0; i < 4; i++) {
    const q = i / 3
    upper.line(
      [
        [s * 0.04, 0.067, 0.082 - q * 0.12],
        [s * 0.227, -0.128, 0.027 - q * 0.148],
        [s * 0.325, -0.455, -0.136 - q * 0.09],
        elbow,
        [s * (0.5 + 0.09 * q), -0.952, -0.42 - q * 0.09],
      ],
      (t) => 0.003 + 0.042 * (1 - t),
      i === 0 ? shell : q === 1 ? bronze : nacre,
    )
  }
  for (let i = 0; i < 5; i++) {
    const q = i / 4
    upper.line(
      [
        [s * 0.18, -0.21, 0.016],
        [s * (0.156 + 0.09 * q), -0.47, -0.02 - 0.07 * q],
        [s * (0.17 + 0.19 * q), -0.744, -0.06 - 0.18 * q],
        [s * (0.05 + 0.28 * q), -1.06 - 0.24 * cos(i), -0.318],
      ],
      (t) => 0.011 * (1 - t) + 0.003,
      i === 2 ? bronze : ink,
      0.07,
      i * 0.7 + s,
      5,
      10,
    )
  }
  const bone = upper.finish()
  const fore = part(bone, elbow, material, small)
  fore.bead([0, 0, 0], [0.068, 0.121, 0.078], ink)
  const wrist = [s * 0.029, -0.72, 0.444]
  for (let i = 0; i < 4; i++) {
    const q = i / 3
    fore.line(
      [
        [0, 0, 0],
        [s * (q - 0.42) * 0.141, -0.17, 0.105 - q * 0.056],
        [s * (q - 0.44) * 0.096, -0.42, 0.29 - q * 0.032],
        wrist,
      ],
      (t, a) => (0.018 + 0.032 * sin(PI * t)) * (1 + 0.23 * cos(a * 3 + 4 * t)),
      i === 0 ? nacre : ink,
    )
  }
  fore.line(
    [
      [0, -0.045, 0.04],
      [s * 0.061, -0.224, 0.024],
      [s * 0.098, -0.73, 0.262],
      [s * 0.248, -1.03, 0.185],
    ],
    (t) => 0.033 * (1 - t) + 0.002,
    ink,
    0.09,
    s,
    6,
  )
  fore.bead([s * 0.033, -0.782, 0.488], [0.08, 0.14, 0.064], nacre)
  for (let i = 0; i < 5; i++) {
    const q = i - 2
    const end = -1.24 + 0.043 * q * q
    fore.line(
      [
        [s * 0.03, -0.74, 0.47],
        [s * (0.04 + q * 0.029), -0.855, 0.519],
        [s * (0.075 + q * 0.058), -0.925, 0.56],
        [s * (0.061 + q * 0.094), end + 0.08, 0.635],
        [s * (-0.054 + q * 0.105), end, 0.737],
        [s * (-0.118 + q * 0.111), end + 0.02, 0.74],
      ],
      (t) => 0.027 * (1 - t) + 0.006 + 0.004 * cos(6 * PI * t),
      i === 0 ? bronze : shell,
      0.025,
      q * 0.7,
      7,
      12,
    )
  }
  return { bone, forearm: fore.finish(), s }
}

export function visitor(small = false) {
  const material = carapace()
  const root = new T.Group()
  const rand = rng(621)
  const { line, bead, finish } = part(root, [0, 1.56, 0], material, small)

  // A thin sternum with paired gill arches. The gaps show the ember inside.
  line(
    [
      [0, -0.32, -0.05],
      [0, 0.12, -0.07],
      [0, 0.59, -0.04],
      [0, 0.819, 0.015],
      [0, 0.941, 0.03],
    ],
    (t, a) => (0.097 + 0.119 * t * t + 0.029 * sin(PI * 3 * t)) * (1 + 0.091 * cos(6 * a)),
    ink,
    0,
    0,
    16,
    24,
  )
  for (const s of [-1, 1]) {
    line(
      [
        [0, 0.11, -0.03],
        [0.15 * s, 0.53, -0.01],
        [0.4 * s, 0.785, -0.01],
        [0.53 * s, 0.86, -0.086],
      ],
      (t) => 0.033 + 0.115 * sin(PI * t),
      ink,
    )
    for (let i = 0; i < 9; i++) {
      const q = i / 8,
        x = 0.157 + 0.228 * q + 0.012 * rand(),
        y = 0.081 + 0.625 * q + 0.017 * rand()
      line(
        [
          [s * 0.015, y, -0.132],
          [s * x, y + 0.049, -0.031],
          [s * x * 0.85, y, 0.115],
          [s * 0.071, y - 0.115, 0.181],
          [s * (0.01 + 0.021 * rand()), y - 0.079, 0.192],
        ],
        (t, a) => (0.011 + 0.022 * sin(PI * t)) * (1 + 0.15 * cos(3 * a)),
        i % 3 === 0 ? bronze : nacre,
        0,
        0,
        8,
        15,
      )
      bead([s * 0.036, y - 0.079, 0.165], [0.011, 0.031 * rand() + 0.015, 0.012], ember, 6)
    }
    // Comb of fine streaming fins, like the outer rays of a lionfish.
    for (let i = 0; i < 9; i++) {
      const q = i / 8
      line(
        [
          [s * (0.17 + 0.28 * q), 0.725 - 0.173 * q, -0.073],
          [s * (0.367 + 0.224 * q), 0.898 - 0.24 * q, -0.147],
          [s * (0.428 + 0.386 * q), 1.134 - 0.52 * q, -0.296],
          [s * (0.354 + 0.683 * q), 1.478 - 0.972 * q, -0.52 - 0.274 * q],
        ],
        (t) => 0.002 + 0.046 * (1 - t) ** 1.37,
        i % 3 === 1 ? shell : nacre,
        0.06,
        i * 0.6 + s,
        7,
        13,
      )
    }
  }
  // Trailing limbs peel away from the heavy central mantle into the water.
  const count = small ? 20 : 32
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963,
      x = cos(a),
      z = sin(a)
    const r = 0.33 + 0.35 * rand(),
      length = i % 3 === 0 ? 1.72 : 0.9 + 0.67 * rand()
    const radius = 0.035 + 0.076 * rand()
    line(
      [
        [x * 0.12, 0.207, z * 0.09],
        [x * 0.16, -0.034, z * 0.147],
        [x * 0.206, -0.32, z * 0.202 - 0.049],
        [x * 0.35, -0.67 * length, z * 0.23 - 0.173],
        [x * r, -length * 0.91, z * 0.44 - 0.349],
        [x * (r + 0.18), -length, z * 0.56 - 0.719],
      ],
      (t, b) => 0.002 + radius * (1 - t * t) * (1 + 0.11 * sin(5 * b + 9 * t)),
      i % 7 === 1 ? bronze : i % 4 === 2 ? nacre : ink,
      0.159,
      i,
      8,
      19,
    )
  }
  const body = finish()
  const head = crown(body, material, small, rand)
  const arms = [-1, 1].map((s) => arm(body, material, small, s))
  function update(time, intensity) {
    const t = time,
      f = intensity
    material.uniforms.seconds.value = t
    material.uniforms.hunger.value = f
    const heave = sin(2 * t + 0.45 * sin(3 * t))
    const turn = Math.tanh(5 * sin(1.42 * t + 0.73 * sin(t * 1.91)))
    body.position.set(
      0.054 * sin(1.64 * t),
      1.56 + 0.04 * heave - 0.18 * f - 0.242 * f * f * f,
      0.044 * sin(t),
    )
    body.rotation.set(0.049 * heave + 0.31 * f, 0.097 * sin(1.64 * t), 0.046 * sin(1.84 * t))
    head.rotation.set(
      0.119 + 0.064 * sin(2.2 * t) + 0.18 * f,
      0.193 * turn - 0.12 * sin(1.64 * t),
      0.276 * turn + 0.081 * cos(2 * t),
    )
    for (const { bone, forearm, s } of arms) {
      const swing = s * sin(2.51 * t + 0.28 * heave)
      bone.rotation.set(0.13 * swing - 0.6 * f, 0.19 * swing, s * (0.064 + 0.082 * heave + 0.22 * f))
      forearm.rotation.set(
        -0.174 - 0.201 * swing - 0.484 * f,
        -s * (0.11 + 0.47 * f),
        s * (0.17 * swing - 0.26 * f),
      )
    }
  }
  update(0, 0)
  return { root, update, water: material.uniforms.water }
}
