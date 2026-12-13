import * as T from 'three'
import { EffectComposer, RenderPass, Pass, BloomEffect, BlendFunction } from 'postprocessing'
import { GodraysPass, GodraysUpsampleQuality } from 'three-good-godrays'
import { sunDir } from './building.js'
import { OcclusionPass } from './occlusion.js'
import { HazePass } from './haze.js'
import { surfaces } from './surfaces.js'
import { hallProbes } from './metals.js'
import { localLights, fieldShader } from './local-light.js'
import { lampDefaults } from './fixtures.js'
import { cavern } from './cavern.js'
import { waterLevel } from './chasm.js'

export const defaults = {
  night: false,
  ...lampDefaults,
  gi: true,
  ao: true,
  shafts: true,
  reflections: true,
  metalReflections: true,
  lens: true,
  exposure: 0,
  torch: false,
  quality: 1,
}
const u = (value) => ({ value })
export async function makeView(canvas, options, progress) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false,
  })
  if (
    !renderer.extensions.has('EXT_color_buffer_float') &&
    !renderer.extensions.has('EXT_color_buffer_half_float')
  )
    throw Error('This scene needs floating-point WebGL 2 color buffers.')
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(63, 1, 0.047, 104)
  const mirror = camera.clone()
  scene.add(camera)
  const small = matchMedia('(pointer:coarse)').matches
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.BasicShadowMap
  const sun = new T.DirectionalLight(new T.Color(1, 0.742, 0.448), 14)
  sun.target.position.set(0, 3.8, 0)
  sun.position.copy(sunDir).multiplyScalar(44).add(sun.target.position)
  scene.add(sun, sun.target)
  const res = Math.min(renderer.capabilities.maxTextureSize, small ? 2048 : 4096)
  sun.shadow.mapSize.set(res, res)
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 11.2, bottom: -11.2, near: 18, far: 69 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00014
  sun.shadow.normalBias = 0.012
  sun.shadow.radius = res / 1460
  sun.castShadow = true
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  const skyLight = new T.HemisphereLight(0xc0d9fc, 0xe5ac75, 0.5)
  scene.add(skyLight)
  scene.fog = new T.FogExp2(new T.Color(0.12, 0.148, 0.19), 0.0105)
  const torch = new T.SpotLight(0xe3f0ff, 0, 32, 0.34, 0.525, 1.72)
  camera.add(torch, torch.target)
  torch.position.set(0.13, -0.19, -0.12)
  torch.target.position.set(0, 0, -6.5)
  const { mats, shared, mirrorRT, floor } = await surfaces(scene, small, progress)
  // Large enough to keep subpixel mullions, with a lower ray count on phones.
  const composer = new EffectComposer(renderer, {
    frameBufferType: T.HalfFloatType,
    multisampling: small ? 0 : Math.min(4, renderer.capabilities.maxSamples),
  })
  composer.addPass(new RenderPass(scene, camera))
  const occlusion = new OcclusionPass(camera, options, small)
  composer.addPass(occlusion)
  const daylight = {
    color: new T.Color(1.46, 0.94, 0.46),
    density: 0.0086,
    maxDensity: 0.51,
    distanceAttenuation: 0.25,
    raymarchSteps: small ? 29 : 54,
    resolutionScale: small ? 0.33 : 0.5,
    upsampleQuality: GodraysUpsampleQuality.LOW,
    blur: true,
    gammaCorrection: false,
  }
  const shafts = new GodraysPass(sun, camera, daylight)
  composer.addPass(shafts)
  const film = new Film(camera, options, sun)
  composer.addPass(film)
  const direction = new T.Vector3(),
    up = new T.Vector3()
  const probe = hallProbes({ renderer, scene, mats, shared }, small)
  let lighting, skyMode, haze, cave
  function prepare() {
    lighting = localLights(renderer, scene, mats, small)
    haze = new HazePass(camera, shared, lighting.uniforms, small)
    composer.addPass(haze, composer.passes.indexOf(film))
    addDust(scene, shared, small, sun, lighting.uniforms)
    cave = cavern(scene, shared, small)
  }
  function changeSky(night) {
    shared.night.value = night ? 1 : 0
    shared.skyTint.value.setRGB(...(night ? [0.014, 0.038, 0.105] : [1, 1, 1]))
    sun.color.setRGB(...(night ? [0.21, 0.48, 1] : [1, 0.742, 0.448]))
    sun.intensity = night ? 0.48 : 14
    skyLight.color.setHex(night ? 0x699cfc : 0xc0d9fc)
    skyLight.groundColor.setHex(night ? 0x605674 : 0xe5ac75)
    skyLight.intensity = night ? 0.126 : 0.5
    scene.fog.color.setRGB(...(night ? [0.008, 0.015, 0.037] : [0.12, 0.148, 0.19]))
    scene.fog.density = night ? 0.021 : 0.0105
    mats.glass.color.setHex(night ? 0x375681 : 0x9ca49a)
    shafts.setParams(
      night ? { ...daylight, color: new T.Color(0.021, 0.065, 0.145), density: 0.011 } : daylight,
    )
    // Keep switchable sources out of the static sky capture. They light
    // the metal directly and remain editable even after the probe is cached.
    torch.intensity = 0
    shared.reflections.value = 0
    shared.gi.value = shared.ao.value = 1
    if (night) lighting.prepare()
    lighting.update(options, 0, false)
    probe(night)
    film.first = true
    skyMode = night
  }
  function resize() {
    const w = innerWidth,
      h = innerHeight
    camera.aspect = w / h
    camera.fov = w < h ? 74 : 61
    camera.updateProjectionMatrix()
    const maxPixels =
      options.quality === 0 ? 810000 : options.quality === 2 ? 3900000 : small ? 1150000 : 2200000
    const scale = Math.min(devicePixelRatio, Math.sqrt(maxPixels / (w * h)))
    const width = Math.round(w * scale),
      height = Math.round(h * scale)
    composer.setSize(width, height, false)
    const mirrorSize = options.quality === 0 ? 0.34 : 0.53
    mirrorRT.setSize(Math.round(width * mirrorSize), Math.round(height * mirrorSize))
    film.material.uniforms.px.value.set(1 / width, 1 / height)
  }
  function draw(time, dt) {
    if (skyMode !== options.night) changeSky(options.night)
    lighting.update(options, time, options.night)
    shared.gi.value = options.gi ? 1 : 0
    shared.ao.value = options.ao ? 1 : 0
    shared.timer.value = time
    shared.reflections.value = options.reflections ? 1 : 0
    shared.metalReflections.value = options.metalReflections ? 1 : 0
    occlusion.enabled = options.ao
    const below = camera.position.y < 0
    shafts.enabled = options.shafts && !below
    haze.enabled = options.night && options.shafts && !below
    skyLight.intensity = (options.gi ? 0.57 : 0.155) * (options.night ? 0.225 : 1)
    torch.intensity = options.torch ? (options.night ? 52 : 168) : 0
    camera.updateMatrixWorld(true)
    cave.update(camera, options)
    if (options.reflections) {
      // Reuse the reflection target across the two levels. Neither receiver
      // can be present in its own reflection, even through the open shaft.
      mirror.projectionMatrix.copy(camera.projectionMatrix)
      mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      mirror.position.copy(camera.position)
      mirror.position.y = 2 * (below ? waterLevel : 0) - camera.position.y
      camera.getWorldDirection(direction)
      direction.y *= -1
      up.set(0, 1, 0).applyQuaternion(camera.quaternion)
      up.y *= -1
      mirror.up.copy(up)
      mirror.lookAt(direction.add(mirror.position))
      mirror.updateMatrixWorld(true)
      shared.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      floor.visible = false
      cave.under.visible = below
      cave.lake.visible = false
      renderer.setRenderTarget(mirrorRT)
      // EffectComposer disables autoClear. Old depth would keep parts of
      // the last reflection pinned to the screen when the camera moves.
      renderer.clear(true, true, false)
      renderer.render(scene, mirror)
      renderer.setRenderTarget(null)
      floor.visible = true
      cave.under.visible = true
      cave.lake.visible = true
    }
    film.time = time
    composer.render(dt)
  }
  resize()
  addEventListener('resize', resize)
  return {
    renderer,
    scene,
    camera,
    draw,
    resize,
    mats,
    shared,
    prepare,
    splash: (p, impact) => cave.splash(p, impact),
  }
}

function addDust(scene, shared, small, sun, lights) {
  const pos = []
  for (let i = 0; i < (small ? 4500 : 9400); i++)
    pos.push(-7.93 + Math.random() * 15.6, 0.02 + Math.random() * 7.8, Math.random() * 34 - 17)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const m = new T.ShaderMaterial({
    uniforms: {
      time: shared.timer,
      projector: u(sun.shadow.matrix),
      shadowTex: u(null),
      night: shared.night,
      lightField: lights.lightField,
      circuit: lights.circuit,
    },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
    ${fieldShader}
    uniform float time,night;uniform mat4 projector; uniform highp sampler2D shadowTex;
    varying vec3 tint;
    varying float alpha;
    void main(){
      vec3 p=position;
      float id=float(gl_VertexID);
      p+=.112*vec3(sin(time*.45+id),cos(time*.57+id*.43),sin(time*.61+id*8.));
      vec3 q=(projector*vec4(p,1.)).xyz;
      float light=step(q.z,textureLod(shadowTex,q.xy,0.).x);
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(14./-view.z,1.,6.);
      alpha=light*smoothstep(.3,1.85,-view.z)*(1.-smoothstep(4.,14.,-view.z))*(.12+.09*sin(id*81.3+time));
      tint=vec3(1.,.79,.44);
      if(night>.5){
        tint=vec3(.04,.11,.24)*light+min(localLight(p)*.37,vec3(1.));
        alpha=smoothstep(.35,1.8,-view.z)*(1.-smoothstep(5.,15.,-view.z))*(.082+.06*sin(id*81.3+time));
      }
    }`,
    fragmentShader: `varying vec3 tint; varying float alpha;void main(){gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.07,.5,distance(gl_PointCoord,vec2(.5)))));}`,
  })
  const dust = new T.Points(g, m)
  dust.frustumCulled = false
  dust.onBeforeRender = () => {
    m.uniforms.shadowTex.value = sun.shadow.map?.depthTexture
  }
  scene.add(dust)
}

const vertexShader = 'varying vec2 v;void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}'
class Film extends Pass {
  constructor(camera, options, sun) {
    super('Film')
    this.eye = camera
    this.opts = options
    this.sun = sun
    this.bloom = new BloomEffect({
      blendFunction: BlendFunction.ADD,
      mipmapBlur: true,
      levels: 6,
      radius: 0.73,
      luminanceThreshold: 0.92,
      luminanceSmoothing: 0.63,
    })
    this.meter = new T.WebGLRenderTarget(64, 64, {
      type: T.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    this.adapt = [0, 1].map(
      () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: T.HalfFloatType }),
    )
    this.first = true
    this.meterMat = new T.ShaderMaterial({
      uniforms: { source: u(null) },
      vertexShader,
      fragmentShader: `
      varying vec2 v;uniform sampler2D source;
      void main(){vec3 c=texture2D(source,v*.8+.1).rgb;gl_FragColor=vec4(log2(.012+dot(c,vec3(.21,.72,.07))));}`,
    })
    this.adaptMat = new T.ShaderMaterial({
      uniforms: { meter: u(this.meter.texture), previous: u(null), delta: u(1) },
      vertexShader,
      fragmentShader: `
      varying vec2 v;uniform sampler2D meter,previous;uniform float delta;
      void main(){float l=exp2(textureLod(meter,vec2(.5),6.).r);float expTarget=clamp(.19/pow(l,.75),.7,2.52);
      gl_FragColor=vec4(mix(texture2D(previous,v).r,expTarget,delta));}`,
    })
    const finalVertex = `
    uniform vec3 lightCoord;
    uniform highp sampler2D solarDepth;
    varying float transmission;
    varying vec2 v;
    void main(){
      v=uv;
      transmission=0.;
      for(int i=0;i<24;i++){
        float a=float(i)*2.399963;
        vec2 st=lightCoord.xy+vec2(cos(a),sin(a))*vec2(.00142,.00242)*sqrt((float(i)+.5)/24.);
        transmission+=step(lightCoord.z,textureLod(solarDepth,st,0.).x)/24.;
      }
      gl_Position=vec4(position.xy,0.,1.);
    }`
    this.material = new T.ShaderMaterial({
      uniforms: {
        solarDepth: u(null),
        lightCoord: u(new T.Vector3()),
        solar: u(new T.Vector3()),
        frame: u(null),
        halo: u(null),
        bloomGain: u(0),
        reading: u(null),
        time: u(0),
        lens: u(1),
        ev: u(0),
        px: u(new T.Vector2()),
      },
      vertexShader: finalVertex,
      fragmentShader: `
      varying float transmission;
      uniform vec3 solar;
      uniform sampler2D frame,halo,reading;
      uniform float time,lens,ev,bloomGain;uniform vec2 px;varying vec2 v;
      vec3 shoulder(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){
        vec2 d=v-.5;
        float r=dot(d,d)*2.;
        vec2 st=.5+d*(1.-lens*.143*(1.-r));
        vec2 off=d*min(px.x,.00125)*2.*r*lens;
        vec3 raw=texture2D(frame,st).rgb;
        if(lens>.01){raw.r=texture2D(frame,st+off).r;raw.b=texture2D(frame,st-off).b;}
        vec3 glow=texture2D(halo,st).rgb;
        float e=texture2D(reading,vec2(.5)).r*exp2(ev);
        vec3 l=(raw+bloomGain*glow)*e*mix(1.,1.-.52*pow(r,1.42),lens);
        if(lens>.01&&transmission>.0&&solar.z>0.){
          vec2 offset=(st-solar.xy)*vec2(px.y/px.x,1.);
          float distance2=dot(offset,offset);
          float theta=atan(offset.y,offset.x);
          float diffraction=pow(abs(cos(theta*5.+.19)),32.)/(1.+1750.*distance2);
          float veil=.0014/(.00054+distance2)+.052*exp(-7.*sqrt(distance2));
          float mask=max(abs(solar.x-.5),abs(solar.y-.5));
          float energy=transmission*(1.-smoothstep(.48,.63,mask));
          l+=vec3(1.,.645,.25)*energy*(veil+2.42*diffraction);
        }
        vec3 c=shoulder(max(l-.0043,vec3(.0)));
        float Y=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(Y),c,1.06);
        c+=vec3(.002,.007,.012)*(1.-Y)*(1.-Y);
        c=pow(max(c,vec3(0.)),vec3(.4545));
        float n=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+fract(time*2.7)));
        c+=(n-.5)*.032*lens*(1.-.66*Y);
        gl_FragColor=vec4(c,1.);
      }`,
    })
    this.screen = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
    this.screen.frustumCulled = false
    this.ortho = new T.Camera()
  }
  initialize(renderer, alpha, type) {
    this.bloom.initialize(renderer, alpha, type)
  }
  setSize(w, h) {
    this.bloom.setSize(Math.ceil(w * 0.62), Math.ceil(h * 0.62))
  }
  render(renderer, input, output, dt) {
    const show = (m, t) => {
      this.screen.material = m
      renderer.setRenderTarget(t)
      renderer.render(this.screen, this.ortho)
    }
    this.bloom.update(renderer, input, dt)
    this.meterMat.uniforms.source.value = input.texture
    show(this.meterMat, this.meter)
    this.adaptMat.uniforms.previous.value = this.adapt[0].texture
    this.adaptMat.uniforms.delta.value = this.first ? 1 : 1 - Math.exp(-dt * 2.2)
    show(this.adaptMat, this.adapt[1])
    this.adapt.reverse()
    this.first = false
    const p = this.material.uniforms
    p.solarDepth.value = this.sun.shadow.map.depthTexture
    p.lightCoord.value.copy(this.eye.position).applyMatrix4(this.sun.shadow.matrix)
    const sun = p.solar.value.copy(sunDir).transformDirection(this.eye.matrixWorldInverse)
    const visible = !this.opts.night && this.eye.position.y >= 0 && sun.z < -0.01
    if (visible) sun.applyMatrix4(this.eye.projectionMatrix).multiplyScalar(0.5).addScalar(0.5)
    sun.z = visible ? 1 : 0
    p.frame.value = input.texture
    p.halo.value = this.bloom.texture
    p.bloomGain.value = this.eye.position.y < 0 ? 0.21 : this.opts.night ? 0.165 : 0.078
    p.reading.value = this.adapt[0].texture
    p.ev.value = this.opts.exposure
    p.time.value = this.time
    p.lens.value = this.opts.lens ? 1 : 0
    show(this.material, this.renderToScreen ? null : output)
  }
}
