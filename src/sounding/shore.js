import * as T from 'three'
import { rng } from '../building.js'

// A small, periodic field supplies both the billows in the sky and the sea.
function weather(rand) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < pixels.length; i++) pixels[i] = rand() * 256
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

const climate = `
  uniform float seconds, tide;
  uniform sampler2D weather;
  varying vec3 p;
  const vec3 sun = vec3(0.,.28735,-.95783);
  const vec3 ember = vec3(1.,.28,.059);
  float sat(float x){return clamp(x,0.,1.);}
  float noise(vec2 q){
    vec2 k=fract(q);
    return texture2D(weather,(floor(q)+k*k*(3.-2.*k)+.5)/256.).r;
  }
  float curl(vec2 q){
    float f=0.;
    float gain=.51;
    for(int i=0;i<6;i++) {
      f+=gain*noise(q);
      q=mat2(1.63,-1.26,1.26,1.63)*q+37.8;
      gain*=.505;
    }
    return f;
  }
  vec3 horizon(vec3 d){
    float a=max(0.,-d.z);
    vec3 cold=vec3(.023,.064,.073)+vec3(.05,.024,.002)*tide;
    vec3 dusk=vec3(.442,.156,.054)*(1.+tide*.35);
    return mix(cold,dusk,pow(a,12.));
  }
  vec3 mist(vec3 surface){
    vec3 d=p-cameraPosition;
    float dist=length(d);
    d/=max(dist,.001);
    float h=max(p.y,0.);
    float veil=exp(-h*.2);
    float wander=noise(p.xz*.19-vec2(.07,.024)*seconds);
    float w=(.006+.019*veil)*(.64+.72*wander);
    vec3 haze=horizon(d)*(.29+.71*veil);
    haze+=vec3(.021,.055,.061)*exp(-h*.7)*wander;
    float depth=1.-exp(-w*max(0.,dist-3.));
    // A second bank of low, wind-driven spray between viewer and ruins.
    vec2 wisps=p.xz*.17+p.y*vec2(.13,.21)-seconds*vec2(.043,.024);
    float spume=noise(wisps*1.76+1.6*noise(wisps));
    float spray=exp(-abs(p.y-.52)*1.12)*smoothstep(.31,.91,spume);
    return mix(surface,haze,depth)+haze*spray*smoothstep(4.,24.,dist)*.36;
  }
`

const eclipse =
  climate +
  `
  void main(){
    vec3 d=normalize(p);
    vec2 axis=vec2(d.x,d.y*(-sun.z)+d.z*sun.y);
    float r=distance(d,sun);
    float a=atan(axis.y,axis.x+.00001);
    float h=max(.0,d.y);
    float drift=seconds*.019;
    vec2 q=d.xz*4.65/(h+.16);
    q.x+=drift;
    float wind=curl(q*.41-drift*vec2(.09,.27));
    float layer=curl(q+wind*3.1+vec2(.3,1.)*drift);
    float storm=wind*.43+layer*.57;
    float gap=r-.153;
    float cloud=smoothstep(.35,.68,storm);
    vec3 sky=mix(horizon(d),vec3(.003,.012,.024),smoothstep(.0,.56,h));
    sky+=vec3(.036,.066,.071)*smoothstep(.18,.65,layer)*exp(-h*.9);
    sky*=1.-.84*cloud*smoothstep(.018,.19,h);
    // Folds of fire stretch away from the limb. Sample on a circle so
    // there's no seam at the back of the corona.
    vec2 spoke=vec2(cos(a),sin(a));
    float flame=curl(spoke*11.2+drift+gap*14.);
    float fibre=noise(spoke*97.+flame*13.+drift);
    float wisp=curl(q*2.+3.6*storm-drift);
    float light=exp(-max(.0,gap)*6.7);
    float airy=1.-.85*cloud*smoothstep(.0,.12,gap);
    sky+=light*airy*vec3(.61,.163,.028)*(.14+storm+1.6*pow(flame,3.));
    sky+=vec3(.78,.32,.073)*light*wisp*cloud*(1.-cloud)*2.1;
    float hot=exp(-abs(gap)*65./(.2+flame*1.6));
    float rim=exp(-abs(gap)*480.);
    sky+=vec3(1.,.44,.079)*hot*(.37+3.*flame*flame+fibre*.35);
    sky+=vec3(1.,.73,.36)*rim*5.7;
    vec3 night=vec3(.00045,.0011,.0019)+ember*hot*.039*(.8+fibre);
    night+=vec3(1.,.39,.12)*rim*1.9;
    // At the last call the occluding body begins to look back.
    float inside=1.-smoothstep(.101,.151,r);
    float slit=abs(axis.x)+pow(abs(axis.y)*7.3,2.)*.043;
    float iris=(.15+.85*flame)*(.27+.73*fibre);
    night+=ember*tide*inside*(.42*iris+2.7*exp(-abs(slit-.029*tide)*155.))*smoothstep(.015*tide,.03*tide+.0001,slit);
    vec3 col=mix(night,sky,smoothstep(-.0009,.0009,gap));
    // Wisps of cloud cross in front of the eclipsing disc.
    col=mix(col,horizon(d)*(.04+.42*light),smoothstep(.57,.74,.5*(wisp+layer))*.77);
    col=mix(horizon(d),col,smoothstep(.0,.046,h));
    gl_FragColor=vec4(col,1.);
  }`

const basalt =
  climate +
  `
  uniform sampler2D mineral,rockColor,rockDetail;
  varying vec3 n;
  varying float heat;
  void main(){
    if(cameraPosition.y<0. && p.y<-.02)discard;
    vec3 N=normalize(n);
    if(!gl_FrontFacing) N=-N;
    vec3 V=normalize(cameraPosition-p);
    vec2 uv=vec2(p.x+p.z,p.y+.13*(p.z-p.x));
    if(abs(N.y)>.75) uv=p.xz;
    float grit=texture2D(mineral,uv*.19).g;
    float copper=texture2D(rockColor,uv*.056).g;
    float fleck=texture2D(rockDetail,uv*.175).g-.5;
    float worn=sat(.22+grit*1.28+fleck*1.65+copper*.65);
    vec2 rock=texture2D(rockDetail,uv*.14).rg-.5;
    N=normalize(N+vec3(rock.x,rock.y,rock.x)*.69);
    float seam=fract((p.y+.04*fleck)*1.15);
    float groove=smoothstep(.005,.028,min(seam,1.-seam));
    float stain=noise(vec2(uv.x*3.47,uv.y*.37));
    float scale=noise(uv*vec2(12.,.82)+5.0*stain);
    worn*=.41+.36*stain+.58*scale;
    worn*=mix(.48+.52*groove,1.,smoothstep(.012,.08,fwidth(seam)));
    float towards=max(.0,dot(N,sun));
    float rim=pow(1.-sat(dot(V,N)),3.);
    vec3 base=vec3(.007,.012,.014)*(.61+N.y*.52)*worn;
    vec3 sheen=vec3(.019,.046,.054)*rim;
    base+=(horizon(-V)*towards*.41+sheen)*worn;
    base+=vec3(.11,.043,.012)*smoothstep(.165,.296,copper)*worn*stain;
    base+=vec3(.084,.046,.017)*sat(N.y)*worn*worn;
    float washed=exp(-abs(p.y-.084+fleck*.66)*5.8);
    base+=vec3(.011,.12,.136)*worn*washed*scale;
    if(heat>0.){
      float glow=.83+.17*sin(p.x*3.+p.z*1.3+seconds*1.8);
      base+=ember*heat*(1.+tide*1.5)*glow*(.28+1.18*worn);
    }
    gl_FragColor=vec4(mist(base),1.);
  }`

const wet =
  climate +
  `
  uniform sampler2D wave,mirrorMap,rockDetail,mineral,rockColor,grunge;
  uniform mat4 mirrorVP;
  uniform float reflections;
  varying vec3 n;
  vec3 shine(vec3 V,vec2 warp,float blur){
    if(reflections<.5) return horizon(-V)*.44;
    vec4 projected=mirrorVP*vec4(p.x,0.,p.z,1.);
    vec2 st=.5+.5*projected.xy/max(.001,projected.w);
    vec2 uv=st+warp*vec2(.075,.134);
    vec2 edge=min(uv,1.-uv);
    float containment=smoothstep(-.038,.018,min(edge.x,edge.y));
    return mix(horizon(-V)*.13,textureLod(mirrorMap,clamp(uv,.001,.999),blur).rgb,containment);
  }
  void main(){
    vec2 st=p.xz;
    vec3 V=normalize(cameraPosition-p);
    float facing=sat(V.y);
    float fresnel=pow(1.-facing,3.);
    #ifdef SEA
      vec2 uv=st*vec2(.56,2.4);
      vec2 low=texture2D(weather,(uv*1.7+seconds*vec2(.31,-.82))/256.).rg-.5;
      vec2 mid=texture2D(weather,((uv+low*.37)*5.1+seconds*vec2(-.61,1.13))/256.).gb-.5;
      vec2 rip=texture2D(wave,st*vec2(.086,.24)+seconds*vec2(-.013,.028)).rg-.5;
      vec2 crossRip=texture2D(wave,st*vec2(.316,.58)+seconds*vec2(.026,.015)).rg-.5;
      vec2 bump=low*.46+mid*.37+rip*.98+crossRip*.63;
      float far=1.-smoothstep(5.,85.,distance(cameraPosition,p));
      bump*=vec2(.58,1.)*(.44+.56*far)*(1.+.62*tide);
      float crest=pow(sat(.25+bump.y*2.7),3.);
      vec3 color=shine(V,bump,.81+length(bump)*3.)*(.077+.52*fresnel);
      color+=vec3(.002,.013,.022)*(.55+crest);
      vec2 b=abs(st-vec2(0.,-2.))-vec2(2.48,14.23);
      float edge=length(max(b,0.))+min(max(b.x,b.y),0.);
      float surf=exp(-max(0.,edge)*1.48);
      float foam=smoothstep(.054,.46,low.y*.78+mid.x*.45+rip.y*1.6);
      color+=vec3(.029,.143,.17)*surf*foam*(1.4+crest);
      color+=vec3(.08,.27,.25)*pow(foam,3.)*pow(crest,2.)*.41;
      gl_FragColor=vec4(mist(color),1.);
    #else
      float bed=texture2D(mineral,st*.19).r;
      float rough=texture2D(grunge,st*.233).g;
      float oxidation=texture2D(rockColor,st*.31).g;
      vec2 chip=texture2D(rockDetail,st*.57).rg-.5;
      vec2 warp=texture2D(wave,st*.21).rg-.5;
      float gloss=1.-smoothstep(.4,.65,rough*.57+bed*.57+noise(st*1.67)*.32);
      vec3 shade=mix(vec3(.006,.013,.017),vec3(.053,.027,.014),smoothstep(.18,.37,oxidation))*(.55+bed);
      vec3 N=normalize(n+vec3(chip.x,0.,chip.y)*.87);
      float edge=sat(1.-N.y);
      vec2 offset=chip*(.92-.85*gloss)+warp*.51+n.xz*.74;
      vec3 glaze=shine(V,offset,.38+3.6*(1.-gloss)+.89*length(offset));
      shade+=glaze*(.034+.21*gloss+fresnel*.36)*(1.-edge*.8);
      shade+=vec3(.086,.045,.018)*max(dot(sun,N),0.)*(.28+bed);
      float x=abs(p.x);
      float groove=(1.-smoothstep(.005,.014,abs(x-1.947)))+.62*(1.-smoothstep(.006,.024,abs(x-1.88)));
      float numeral=1.-smoothstep(.005,.013,abs(fract(p.z*8.)-.5)*.12);
      groove+=step(1.98,x)*step(x,2.1)*mix(numeral,.14,smoothstep(.006,.014,fwidth(p.z)));
      // Concentric cuts like the dial of the telephone worn into the stone.
      vec2 center=st+vec2(0.,14.9);
      float dial=length(center);
      float theta=atan(center.y,center.x+.00001);
      float circles=abs(dial-1.153);
      float mark=abs(fract(theta*7.63944)-.5);
      float tick=step(mark,.073)*smoothstep(.88,.96,dial)*(1.-smoothstep(1.02,1.08,dial));
      groove+=tick+1.-smoothstep(.004,.012,abs(circles-.037));
      groove+=.84*(1.-smoothstep(.005,.019,abs(dial-.81)));
      shade*=smoothstep(.235,.568,dial);
      float wetness=smoothstep(.14,.46,bed*.75+chip.g*.57+noise(st*7.)*.28);
      shade+=ember*groove*(.043+.36*wetness)*(1.+tide*3.)*smoothstep(.5,.98,n.y);
      // The causeway lamps are spaced at equal intervals along both edges.
      vec2 lamp=vec2(x-2.31,mod(p.z+2.,4.)-2.);
      shade+=ember*(.026+.13*bed)*exp(-2.44*length(lamp));
      gl_FragColor=vec4(mist(shade),1.);
    #endif
  }`

const vertex = `
  uniform float tide,seconds;
  attribute float fire;
  varying float heat;
  varying vec3 p,n;
  void main(){
    p=position;
    n=normal;
    heat=max(0.,fire);
    #ifdef STONE
      float tall=smoothstep(1.,9.,p.y);
      p.x+=tall*(.021+.042*tide)*sin(p.y*1.4+p.x*2.7+p.z*1.7);
      p.y+=tall*.072*sin(p.x*2.65+p.z*2.);
    #endif
    #ifdef WRECKAGE
      // Each fragment has its own buoyancy, shared across all its vertices.
      float weight=-fire;
      float wake=smoothstep(0.,1.,tide*(1.0+.41*weight));
      float beat=weight*82.;
      p.y+=wake*(3.52+weight*5.7)+sin(seconds*.71+beat)*.23;
      p.x+=sin(seconds*.58+beat)*wake*.37;
    #endif
    #ifdef SEA
      p.y+=.041*sin(p.x*1.54-p.z*1.38+seconds*1.16)+.054*sin(p.z*2.4+seconds*1.75+p.x*.18);
    #endif
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    #ifdef WET
      if(cameraPosition.y<0.)gl_Position=vec4(0.,0.,2.,1.);
    #endif
  }`

// Basalt grows in polygonal courses. Joining successive rings also gives
// the flagstones chipped bevels and the towers their sheared profiles.
function stonework() {
  const points = [],
    fire = [],
    indices = []
  function band(a, b, light = 0) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length,
        k = points.length / 3
      points.push(...a[i], ...b[i], ...b[j], ...a[j])
      fire.push(light, light, light, light)
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
    }
  }
  function cap(ring, light = 0) {
    const k = points.length / 3
    for (const pt of ring) {
      points.push(...pt)
      fire.push(light)
    }
    for (let i = 1; i < ring.length - 1; i++) indices.push(k, k + i + 1, k + i)
  }
  function poly(x, y, z, r, sides, twist) {
    return Array.from({ length: sides }, (_, i) => {
      const a = (i * Math.PI * 2) / sides + twist
      return [x + r * Math.cos(a), y, z + r * Math.sin(a)]
    })
  }
  function pillar(x, z, y, h, r, tip, dx = 0, dz = 0, light = 0, sides = 6, twist = 0) {
    const base = poly(x, y, z, r, sides, twist)
    const top = poly(x + dx, y + h, z + dz, tip, sides, twist)
    band(base, top, light)
    cap(top, light)
    cap(base.reverse(), light)
  }
  function cord(a, b, sag, radius, segments = 22) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2]
    const len = Math.hypot(dx, dz) || 1
    let last
    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const center = a.map((v, k) => v * (1 - t) + b[k] * t)
      center[1] -= 4 * t * (1 - t) * sag
      const ring = []
      const dy = b[1] - a[1] - 4 * sag * (1 - 2 * t)
      const m = Math.hypot(len, dy)
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 2
        const u = radius * Math.cos(a),
          v = radius * Math.sin(a)
        ring.push([
          center[0] + (u * dz) / len - (v * dy * dx) / (m * len),
          center[1] + (v * len) / m,
          center[2] - (u * dx) / len - (v * dy * dz) / (m * len),
        ])
      }
      if (last) band(last, ring)
      last = ring
    }
  }
  function assemble() {
    const geo = new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setAttribute('fire', new T.Float32BufferAttribute(fire, 1))
    geo.computeVertexNormals()
    return geo
  }
  return { band, cap, pillar, cord, assemble }
}

function ruins(s, rand, small) {
  const carve = rng(282)
  function tower(x, z, h, r, dx, dz, detail) {
    // Preserve the silhouette of the eclipse across the entire walkway.
    if (z < 0 && h > 8) {
      const room = 0.202 * (11 - z + Math.max(0, -dz)) + 1.22 * r
      x = Math.sign(x) * Math.max(Math.abs(x), room + Math.max(-Math.sign(x) * dx, 0))
    }
    const twist = rand() * Math.PI
    function course(t, span, width, end = width, glow = 0) {
      s.pillar(
        x + t * dx,
        z + t * dz,
        h * t - 1,
        h * span,
        r * width,
        r * end,
        dx * span,
        dz * span,
        glow,
        8,
        twist,
      )
    }
    if (!detail) {
      const peak = 0.44 + carve() * 0.41
      course(0, 0.76, 1, peak)
      course(0.75, 0.31 + carve() * 0.48, peak, 0.019)
      return
    }
    course(0, 0.69, 1, 0.76)
    course(0.12, 0.07, 1.15, 1.09)
    course(0.67, 0.14, 0.95, 0.82)
    course(0.79, 0.21, 0.65, 0.09)
    course(0.123, 0.008, 1.196, 1.18, 0.05)
    course(0.151, 0.008, 1.165, 1.164)
    course(0.181, 0.017, 1.15, 1.15)
    course(0.63, 0.04, 0.84, 1.01)
    course(0.7, 0.003, 1.016, 1.012, 0.11)
    course(0.8, 0.03, 0.87)
    for (let i = 0; i < 8; i++) {
      const a = twist + i * Math.PI * 0.25
      const u = Math.cos(a) * r,
        v = Math.sin(a) * r
      const height = 0.57 + rand() * 0.54
      s.pillar(
        x + u,
        z + v,
        -1,
        h * height,
        r * 0.227,
        r * 0.06,
        dx * height - u * 0.37,
        dz * height - v * 0.37,
        0,
        5,
        a,
      )
      const length = 0.12 + rand() * 0.49
      // Corroded blades of basalt gather around the foot of each spire.
      for (let j = 0; j < 4; j++) {
        const angle = a + carve() * 0.71
        const reach = (1.03 + carve() * 0.23) * r,
          t = 0.12 + carve() ** 2 * 0.47
        const ox = reach * Math.cos(angle),
          oz = reach * Math.sin(angle)
        s.pillar(
          x + ox,
          z + oz,
          -0.74,
          h * t,
          r * (0.067 + carve() * 0.128),
          0.018,
          t * dx - ox * 0.22,
          t * dz - oz * 0.22,
          0,
          4,
        )
      }
      const t = 0.65 - length
      s.pillar(
        x + dx * t + u * (1 - 0.35 * t),
        z + dz * t + v * (1 - 0.35 * t),
        h * t - 1,
        h * length,
        r * 0.032,
        r * 0.024,
        dx * length - u * 0.35 * length,
        dz * length - v * 0.35 * length,
        i % 3 === 0 ? 0.51 : 0,
        4,
      )
    }
    for (let i = 0; i < 3; i++) {
      const extent = 0.13 + rand() * 0.19
      const u = 0.42 * r * Math.cos(twist + i * 2.09),
        v = 0.42 * r * Math.sin(twist + i * 2.09)
      s.pillar(
        x + dx * 0.79 + u,
        z + dz * 0.79 + v,
        h * 0.79 - 1,
        h * extent,
        r * 0.165,
        0.014,
        extent * dx - u * 0.4,
        extent * dz - v * 0.4,
      )
    }
    return (t) => [x + dx * t, h * t - 1, z + dz * t]
  }
  // Several broken, receding avenues leave an empty channel directly under the eclipse.
  for (let i = 0; i < (small ? 84 : 132); i++) {
    const a = rand() * Math.PI * 2,
      r = 41 + rand() * 117
    const x = r * Math.sin(a),
      z = -r * Math.cos(a)
    if (z < 0 && Math.abs(x) < 0.21 * r) continue
    const h = 6 + rand() ** 1.5 * 57
    tower(x, z, h, 1.24 + rand() * 5.4, (rand() - 0.5) * h * 0.77, (rand() - 0.5) * h * 0.75, r < 70)
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const z = -25 - rand() * 122
      const x = sign * (-z * (0.072 + 0.135 * rand()))
      const h = 1 + (-z - 13) * (0.015 + rand() * 0.115)
      tower(x, z, h, 0.33 + rand() * 1.41, sign * h * (rand() - 0.3) * 0.92, 0.21 * h, false)
    }
    for (let i = 0; i < 51; i++) {
      const x = sign * (4.4 + 24 * rand()),
        z = -39 + rand() * 68
      const h = rand() ** 3 * 6 + 1
      s.pillar(
        x,
        z,
        -1.05,
        h,
        0.3 + rand() * 1.29,
        0.21 + rand() * 0.43,
        h * (rand() - 0.5),
        h * (rand() - 0.5),
      )
    }
    const nearby = []
    for (let i = 0; i < 6; i++) {
      const x = sign * (10.3 + rand() * 5),
        z = 21 - i * 10 + rand() * 2
      const h = 8 + rand() * 15
      nearby.push(
        tower(
          x,
          z,
          h,
          1.24 + rand() * 1.46,
          sign * (rand() - 0.6) * h * 0.57,
          h * (rand() - 0.41) * 0.55,
          true,
        ),
      )
    }
    const x = sign * (14 + rand() * 4),
      z = -42 + rand() * 6
    nearby.push(tower(x, z, 38, 3.81, -sign * 3.6, 6, true))
    // Slack hawsers hanging between successive ranks of stone.
    for (let i = 1; i < nearby.length; i++) {
      const anchor = 0.52 + carve() * 0.32
      for (let j = 0; j < 4; j++) {
        const a = nearby[i - 1](anchor - carve() * 0.09),
          b = nearby[i](0.51 + carve() * 0.24)
        const sag = 0.32 * Math.min(a[1], b[1]) + carve() * 3.8
        s.cord(a, b, sag, 0.026 + 0.071 * carve())
      }
    }
  }
}

function path(s, slabs, rand) {
  const cut = (x, y, z, w, d, c, u) => [
    [x - w + c + u, y, z - d + u],
    [x + w - c - u, y, z - d + u],
    [x + w - u, y, z - d + c + u],
    [x + w - u, y, z + d - c - u],
    [x + w - c - u, y, z + d - u],
    [x - w + c + u, y, z + d - u],
    [x - w + u, y, z + d - c - u],
    [x - w + u, y, z - d + c + u],
  ]
  for (let i = 0; i < 23; i++) {
    const z = -15.625 + i * 1.25
    const partitions = i % 2 === 0 ? [-2.5, -1.44, 1.44, 2.5] : [-2.5, -1.44, 0, 1.44, 2.5]
    for (let k = 1; k < partitions.length; k++) {
      const x = (partitions[k] + partitions[k - 1]) / 2
      const w = (partitions[k] - partitions[k - 1]) / 2 - 0.013
      const h = rand() * 0.024 - 0.02
      const c = 0.021 + rand() * 0.092
      const ring = (y, u) => cut(x, y, z, w, 0.609, c, u)
      slabs.band(ring(-0.69, 0.019), ring(h - 0.037, 0))
      slabs.band(ring(h - 0.037, 0), ring(h, 0.028))
      slabs.cap(ring(h, 0.028))
    }
  }
  for (const side of [-1, 1]) {
    for (let z = -16; z <= 12; z += 4) {
      const x = side * 2.31
      s.pillar(x, z, -0.11, 0.22, 0.211, 0.201, 0, 0, 0, 8)
      s.pillar(x, z, 0.11, 0.08, 0.129, 0.15, 0, 0, 3.2, 8)
      s.pillar(x, z, 0.19, 0.05, 0.192, 0.191, 0, 0, 0, 8)
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI * 0.5 + 0.2
        s.pillar(x + 0.16 * Math.cos(a), z + 0.16 * Math.sin(a), 0.04, 0.23, 0.023, 0.013)
      }
    }
    for (let i = 0; i < 84; i++) {
      const x = side * (2.61 + rand() * 0.41),
        z = rand() * 28.7 - 16.2
      s.pillar(
        x,
        z,
        -0.62,
        0.36 + rand() ** 2 * 0.53,
        0.13 + rand() * 0.29,
        0.09 + rand() * 0.16,
        side * 0.1,
        rand() * 0.19,
      )
    }
  }
}

// The local wind is inverted. Specks of salt climb out of the tide and
// the heavier fragments of the drowned city follow as the pupil widens.
function updraft(small, uniforms, rand) {
  const pos = []
  for (let i = 0; i < (small ? 860 : 1720); i++) pos.push(rand() * 24 - 12, rand() * 8, rand() * 48 - 28)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float seconds,tide;
      varying vec3 color;
      varying float opacity;
      void main(){
        float id=float(gl_VertexID);
        vec3 p=position;
        p.y=mod(p.y+seconds*(.27+.14*sin(id))+tide*3.1,8.);
        p.x+=.52*sin(seconds*.65+id)+.48*cos(p.y*.91+id);
        p.z+=.51*cos(seconds*.42+id+position.x);
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((14.+6.*cos(id*81.3))/max(-mv.z,.12),1.,7.);
        color=mix(vec3(.002,.003,.004),vec3(1.,.51,.19),step(.43,cos(id*3.7)));
        opacity=(.31+.3*tide)*(.73+.27*cos(id+seconds*2.14))*
          smoothstep(.5,2.,-mv.z)*(1.-smoothstep(8.,18.,-mv.z))*
          smoothstep(.05,.52,p.y)*(1.-smoothstep(6.7,8.,p.y));
      }`,
    fragmentShader: `varying vec3 color;
      varying float opacity;
      void main(){
        float dotSize=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(color,opacity*(1.-smoothstep(.04,.5,dotSize)));
      }`,
  })
  return new T.Points(geo, mat)
}

export function shore(small, shared) {
  const root = new T.Group()
  const rand = rng(21991)
  const uniforms = {
    seconds: { value: 0 },
    tide: { value: 0 },
    weather: { value: weather(rand) },
    mineral: shared.mineral,
    grunge: shared.grunge,
    wave: shared.wave,
    rockColor: shared.rockColor,
    rockDetail: shared.rockDetail,
    mirrorMap: { value: null },
    mirrorVP: shared.mirrorVP,
    reflections: shared.reflections,
  }
  function mesh(geo, fragmentShader, defines = {}, opts = {}) {
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader,
      defines,
      side: T.DoubleSide,
      ...opts,
    })
    const part = new T.Mesh(geo, mat)
    root.add(part)
    return part
  }
  const sky = mesh(
    new T.BoxGeometry(2, 2, 2),
    eclipse,
    {},
    {
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 p;
    void main(){
      p=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*p,1.)).xyww;
    }`,
    },
  )
  sky.frustumCulled = false
  sky.renderOrder = 10
  const city = stonework(),
    slabs = stonework()
  ruins(city, rand, small)
  path(city, slabs, rand)
  mesh(city.assemble(), basalt, { STONE: 1 })
  root.add(updraft(small, uniforms, rand))
  const debris = stonework()
  for (let i = 0; i < 162; i++) {
    const x = (i % 2 ? 1 : -1) * (3.1 + rand() * 8.8)
    const z = rand() * 50 - 37
    const radius = 0.035 + rand() ** 3 * 0.25
    const height = radius * (2 + rand() ** 3 * 12)
    debris.pillar(
      x,
      z,
      -1.03 - height - rand() * 2.2,
      height,
      radius,
      radius * 0.14,
      radius * 0.91,
      -radius * 0.35,
      -rand(),
      4,
    )
  }
  mesh(debris.assemble(), basalt, { WRECKAGE: 1 }).frustumCulled = false
  const stones = mesh(slabs.assemble(), wet, { WET: 1 })
  const grid = small ? 96 : 160
  const water = new T.PlaneGeometry(1, 1, grid, grid).rotateX(-Math.PI / 2)
  const pos = water.attributes.position
  const grow = (x) => x * 42 + x ** 3 * 1710
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, grow(pos.getX(i)), -0.134, grow(pos.getZ(i)))
  const sea = mesh(water, wet, { SEA: 1, WET: 1 })
  // Both surfaces share the hall's reflected-camera pass. Never bind its
  // color texture while that same framebuffer is being rendered.
  stones.onBeforeRender = sea.onBeforeRender = (_renderer, _scene, camera) => {
    uniforms.mirrorMap.value = camera.position.y < 0 ? null : shared.mirrorMap.value
  }
  return {
    root,
    update(time, intensity) {
      uniforms.seconds.value = time
      uniforms.tide.value = intensity
    },
  }
}
