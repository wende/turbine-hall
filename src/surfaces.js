import * as T from 'three'
import { shadeMetal } from './metals.js'
import { sunDir } from './building.js'
import { cutSlab } from './chasm.js'

export async function surfaces(scene, small, progress) {
  const root = small && import.meta.env.PROD ? './phone/' : './surfaces/'
  const loader = new T.TextureLoader(),
    sets = {},
    pending = []
  let count = 0
  function load(path, color = false, repeat = true) {
    const t = loader.load(
      path,
      () => {
        count++
        progress(count / pending.length)
        done()
      },
      undefined,
      () => fail(new Error('Could not load ' + path)),
    )
    let done, fail
    pending.push(
      new Promise((ok, no) => {
        done = ok
        fail = no
      }),
    )
    if (color) t.colorSpace = T.SRGBColorSpace
    if (repeat) {
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
    }
    return t
  }
  for (const name of [
    'slabs',
    'brick',
    'plaster',
    'paint',
    'rust',
    'steel',
    'tread',
    'corrugated',
    'timber',
    'cement',
  ]) {
    sets[name] = ['c', 'n', 'r'].map((k) => load(root + name + '-' + k + '.webp', k === 'c'))
  }
  const bounce = load('./bounce.webp', false, false)
  const ground = load('./ground.webp', false, false)
  ground.anisotropy = 4
  bounce.channel = 2
  bounce.flipY = false
  bounce.generateMipmaps = false
  bounce.minFilter = T.LinearFilter
  const outside = load(root + 'outside.webp', true, false)
  outside.wrapS = T.RepeatWrapping
  const layout = await fetch('./layout.json').then((r) => r.json())
  await Promise.all(pending)
  const mirrorRT = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const shared = {
    night: { value: 0 },
    skyTint: { value: new T.Color(1, 1, 1) },
    gi: { value: 1 },
    ao: { value: 1 },
    groundMap: { value: ground },
    mirrorMap: { value: mirrorRT.texture },
    mirrorVP: { value: new T.Matrix4() },
    reflections: { value: 0 },
    metalReflections: { value: 1 },
    grunge: { value: sets.cement[2] },
    damage: { value: sets.slabs[0] },
    mineral: { value: sets.cement[0] },
    wave: { value: sets.cement[1] },
    rockDetail: { value: sets.rust[1] },
    rockColor: { value: sets.rust[0] },
    timer: { value: 0 },
  }
  // Filtering the same cached map sampled by three-good-godrays keeps the
  // projections of the window frames on the floor and in the fog aligned.
  const penumbra = T.ShaderChunk.shadowmap_pars_fragment.replace(
    'shadow = step( shadowCoord.z, depth );',
    `
    float angle=6.28318*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    vec2 delta=vec2(cos(angle),sin(angle));
    float soft=0.;
    for(int i=0;i<10;i++){
      vec2 s=delta*sqrt((float(i)+.33)*.1)*shadowRadius/shadowMapSize;
      soft+=step(shadowCoord.z,texture2D(shadowMap,shadowCoord.xy+s).r);
      delta=mat2(-.73737,.67549,-.67549,-.73737)*delta;
    }
    shadow=soft*.10;`,
  )
  const mats = {}
  function finish(id, set, col, scale, n, r, metal = 0, isWall = false) {
    const [map, normalMap, roughnessMap] = sets[set]
    const m = new T.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      color: col,
      roughness: r,
      metalness: metal,
      normalScale: new T.Vector2(n, n),
    })
    m.customProgramCacheKey = () => id
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared)
      shader.vertexShader =
        'varying vec3 worldP;\n' +
        shader.vertexShader
          .replace(
            '#include <begin_vertex>',
            `
        #include <begin_vertex>
        worldP=(modelMatrix*vec4(position,1.)).xyz;
      `,
          )
          .replace(
            '#include <uv_vertex>',
            `
        #include <uv_vertex>
        vMapUv*=${scale.toFixed(5)};vNormalMapUv=vMapUv;vRoughnessMapUv=vMapUv;
      `,
          )
      shader.fragmentShader =
        `varying vec3 worldP;
        uniform sampler2D grunge,damage,mineral,mirrorMap,wave,groundMap;
        uniform mat4 mirrorVP;
        uniform float timer,gi,reflections,ao;
        uniform vec3 skyTint;
        uniform float night;
        ` +
        shader.fragmentShader
          .replace('#include <shadowmap_pars_fragment>', penumbra)
          .replace(
            '#include <aomap_fragment>',
            `
            #include <aomap_fragment>
            // Roll off unresolved sun glints before the HDR bloom pyramid.
            vec3 spec = reflectedLight.directSpecular;
            float peak = max(spec.r,max(spec.g,spec.b));
            reflectedLight.directSpecular /= 1. + max(peak-6.,0.)/42.;
            ${id === 'slabs' ? 'reflectedLight.indirectDiffuse *= floorVisibility;' : ''}
          `,
          )
          .replace(
            '#include <lights_fragment_maps>',
            T.ShaderChunk.lights_fragment_maps.replace(
              'lightMapTexel.rgb * lightMapIntensity',
              '4.0 * lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity * gi * skyTint',
            ),
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.08,.18,1.);
          ${isWall ? wallDetail : ''}
          ${id === 'slabs' ? wetMask : ''}
        `,
          )
      shadeMetal(shader, id)
      if (id === 'slabs')
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          planar + '\n #include <opaque_fragment>',
        )
    }
    mats[id] = m
    return m
  }
  finish('slabs', 'slabs', 0xfffefc, 0.184, 1.52, 1.1)
  finish('tile', 'paint', 0x6aada3, 0.35, 0.91, 1, 0.04, true)
  finish('brick', 'brick', 0xeee1d4, 0.325, 0.85, 1.13, 0, true)
  finish('plaster', 'plaster', 0xdcd4c6, 0.2, 1.15, 1, 0, true)
  finish('deck', 'tread', 0x776b5e, 0.86, 0.75, 1, 0.28)
  finish('under', 'cement', 0x958777, 0.29, 0.88, 0.94)
  finish('roof', 'corrugated', 0xb69b87, 0.33, 0.9, 1.1, 0.19)
  finish('stone', 'cement', 0xc7bfb4, 0.42, 1.14, 1)
  finish('masonry', 'brick', 0xffeed9, 0.35, 1, 1)
  finish('patina', 'rust', 0xe8c5a9, 0.52, 0.64, 0.88, 0.86)
  finish('iron', 'steel', 0x665f58, 0.61, 0.46, 0.74, 0.85)
  finish('machined', 'steel', 0xffffff, 1.21, 0.24, 0.38, 0.96)
  finish('metal', 'steel', 0xf8f4eb, 0.68, 0.45, 0.47, 0.16)
  finish('enamel', 'paint', 0xfff9ec, 0.57, 0.49, 0.69, 0.08)
  finish('timber', 'timber', 0xb49571, 0.56, 0.6, 1)
  finish('grip', 'tread', 0xa99f8d, 0.76, 0.87, 0.87, 0.23)
  finish('tin', 'corrugated', 0xebdbc6, 0.48, 0.9, 0.95, 0.25)
  mats.glass = new T.MeshBasicMaterial({
    map: sets.cement[0],
    transparent: true,
    opacity: 0.36,
    side: T.DoubleSide,
    depthWrite: false,
    color: 0x9ca49a,
  })
  finish('yellow', 'steel', 0xffae38, 0.91, 0.5, 0.51, 0.1)
  mats.leaf = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.84 })
  mats.black = new T.MeshStandardMaterial({ color: 0x241e1b, roughness: 0.66 })
  mats.mark = new T.MeshStandardMaterial({ color: 0xf9dfae, roughness: 0.83 })
  mats.lit = new T.MeshBasicMaterial({ color: new T.Color(4, 1.33, 0.24) })
  let floor
  for (const [name, attrs] of Object.entries(layout.layout)) {
    const g = new T.BufferGeometry()
    for (const k of ['position', 'normal', 'uv', 'uv2'])
      g.setAttribute(k, new T.Float32BufferAttribute(attrs[k], k.startsWith('uv') ? 2 : 3))
    g.setIndex(attrs.index)
    if (name === 'slabs') cutSlab(g)
    const m = mats[name]
    m.lightMap = bounce
    m.lightMapIntensity = 3.1
    m.shadowSide = T.DoubleSide
    const mesh = new T.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = name
    scene.add(mesh)
    if (name === 'slabs') floor = mesh
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(88, 40, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { pano: { value: outside }, sunDir: { value: sunDir }, night: shared.night },
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
      fragmentShader: `
    varying vec3 dir; uniform sampler2D pano;uniform vec3 sunDir;uniform float night;
    void main(){
      vec3 d=normalize(dir);
      vec2 st=vec2(atan(d.z,d.x)*.15915494+.61,.512+asin(d.y)*.188);
      vec3 outside=texture2D(pano,st).rgb;
      float s=max(0.,dot(d,sunDir));
      vec3 sky=outside*(vec3(2.7,3.2,4.1)+pow(s,7.)*vec3(3.4,2.2,.9));
      sky+=vec3(.19,.245,.31)+vec3(1.,.72,.38)*(pow(s,158.)*1.6+pow(s,3000.)*4.+52.*smoothstep(.99989,.99998,s));
      if(night>.5){
        float horizon=exp(-3.4*max(0.,d.y));
        float cloud=dot(outside,vec3(.21,.72,.07));
        sky=vec3(.004,.012,.038)+vec3(.052,.126,.23)*(cloud+.09)*(.59+horizon);
        sky+=vec3(.25,.55,1.)*(.165*pow(s,15.)+.38*pow(s,155.)+.72*pow(s,1700.)+7.*smoothstep(.99984,.99987,s));
      }
      gl_FragColor=vec4(sky,1.);
    }`,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = 10
  scene.add(sky)
  return { mats, shared, mirrorRT, floor }
}

const wallDetail = `
  vec3 p=worldP;
  vec2 panelUV=vec2(abs(p.x)>7.98?p.z:p.x,p.y);
  vec3 salt=texture2D(damage,panelUV*vec2(.24,.09)).rgb;
  float runs=texture2D(grunge,panelUV*vec2(.45,.034)).r;
  float foot=min(p.y,abs(p.x-6.3)<1.76&&p.y>3.64?p.y-3.64:20.);
  float damp=(1.-smoothstep(.0,.54+salt.r*1.3,foot))*.61;
  float leaks=smoothstep(.5,.61,runs)*(.3+.48*(1.-smoothstep(0.,3.8,foot)));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.32,.33,.24),min(.96,damp+leaks))*(.86+salt*2.37);
`
const wetMask = `
  vec2 p=worldP.xz;
  vec3 aged=texture2D(mineral,p*.187).rgb;
  float rough=texture2D(grunge,p*.094).r;
  vec3 det=texture2D(damage,p*.52).rgb;
  vec3 b=texture2D(mineral,p*.075+.28).rgb;
  diffuseColor.rgb=mix(diffuseColor.rgb,aged,.36)*vec3(1.46,1.66,1.96);
  float lane=abs(abs(p.x+.44)-2.31);
  float oldPaint=(1.-smoothstep(.028,.046,lane))*smoothstep(.075,.187,det.g*.7+aged.g*.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.32,.043),oldPaint*.87);
  vec2 cut=abs(fract(p/vec2(3.38,4.2)+.18+det.rb*.0013)-.5);
  float joint=smoothstep(.496-fwidth(cut.x)*.35,.5,max(cut.x,cut.y));
  diffuseColor.rgb*=(.74+1.28*b)*(.96+det*.81)*(1.-.56*joint);
  float height=.43*texture2D(grunge,p*.175+.72).r+.46*rough+det.r*.30+.12*aged.b+.26*(b.g-.172);
  // Water collects in shallow depressions along the drains. Modulate
  // the shore with two scales of aggregate instead of a uniform gloss.
  vec2 low=p+1.95*(b.rg-.17)+.54*(det.rg-.07);
  float pools=min(length((low-vec2(-.35,6.45))*vec2(.51,.68)),
                  length((low-vec2(-2.87,-3.6))*vec2(.38,.33)));
  pools=min(pools,length((low-vec2(-.37,-11.5))*vec2(.53,.65)));
  pools=min(pools,length((low-vec2(-1.3,12.55))*vec2(.68,.4)));
  if(night>.5) pools=min(pools,length((low-vec2(-.52,9.21))*vec2(.87,1.14)));
  height-=.094*(1.-smoothstep(.41,1.42,pools));
  float water=1.-smoothstep(.478,.507,height-.012*night);
  float wet=1.-smoothstep(.468,.574,height);
  float blocked=texture2D(groundMap,p/vec2(16.,35.)+.5).r;
  float floorVisibility=pow(1.-.94*blocked*ao,1.65);
  diffuseColor.rgb*=1.-wet*.57;
  roughnessFactor=mix(roughnessFactor,.115,water);
`
const planar = `
  if(reflections>.0&&wet>.012){
    vec4 reflected=mirrorVP*vec4(worldP,1.);
    vec2 base=reflected.xy/reflected.w*.5+.5;
    vec2 a=texture2D(wave,p*.33+vec2(.0,timer*.004)).rg-.5;
    vec2 waveB=texture2D(wave,p*.72-vec2(timer*.002,.0)).rg-.5;
    vec2 warp=(a*.046+waveB*.014)*(1.12-.82*water);
    vec2 st=clamp(base+warp,.002,.998);
    // Occasional condensate drops displace the reflected view.
    vec2 ripple=vec2(0.);
    for(int i=0;i<3;i++){
      float sec=mod(timer+float(i)*1.92,5.76);
      vec2 center=i==0?vec2(-1.09,6.66):i==1?vec2(-3.71,-4.21):vec2(.15,-11.51);
      vec2 delta=p-center;
      float radius=length(delta);
      float waveFront=radius-.56*sec;
      float ring=exp(-58.*waveFront*waveFront)*smoothstep(.0,.13,sec)*(1.-smoothstep(.16,2.4,sec));
      ripple+=delta/max(.012,radius)*sin(waveFront*56.)*ring;
    }
    st+=.0068*ripple*water;
    float F=.06+.91*pow(1.-clamp(normalize(cameraPosition-worldP).y,0.,1.),4.6-1.6*night);
    vec3 shine=textureLod(mirrorMap,st,mix(4.2,.11,water)+.36*joint).rgb;
    float amount=wet*mix(.19,.96,water)*F*mix(floorVisibility,1.,.75*water);
    outgoingLight=mix(outgoingLight,shine,amount*reflections);
  }
  // Cold light escapes between the cracks at the lip of the shaft.
  float rimDistance=length((worldP.xz-vec2(-.68,-.32))*vec2(.95,1.));
  float leak=exp(-2.2*max(0.,rimDistance-1.94))*(.85+.15*sin(timer*1.6));
  outgoingLight+=vec3(.008,.23,.265)*leak*(.58+.42*water);
`
