import * as T from 'three'
import { lamps, circuits } from './fixtures.js'

const spots = lamps.filter((lamp) => lamp.axis)
const grid = Math.ceil(Math.sqrt(spots.length))
const count = lamps.length
const u = (value) => ({ value })
const cos = (angle) => Math.cos(T.MathUtils.degToRad(angle))
const fieldSize = [17, 11, 36]
const lightGeometry = `
  const int lampCount = ${count};
  const vec3 bounds = vec3(${fieldSize.join(',')});
  uniform vec4 lampOrigins[lampCount];
  uniform vec4 lampAxes[lampCount];
  uniform vec4 lampParams[lampCount];
  uniform mat4 lampVP[${spots.length}];
  uniform highp sampler2D lampAtlas;

  float visibility(int i, vec3 point) {
    vec4 clip = lampVP[i]*vec4(point,1.);
    vec3 screen = .5+.5*clip.xyz/max(.0001,clip.w);
    if(clip.w<=0. || screen.z<0.) return 1.;
    const int gridSize = ${grid};
    vec2 cell = vec2(i%gridSize,i/gridSize);
    vec2 res = vec2(textureSize(lampAtlas,0));
    vec2 p = (cell+clamp(screen.xy,.004,.996))*res/float(gridSize)-.5;
    ivec2 at = ivec2(floor(p));
    vec2 k = fract(p);
    vec4 depths = vec4(texelFetch(lampAtlas,at,0).r,
                       texelFetch(lampAtlas,at+ivec2(1,0),0).r,
                       texelFetch(lampAtlas,at+ivec2(0,1),0).r,
                       texelFetch(lampAtlas,at+ivec2(1,1),0).r);
    vec4 lit = step(vec4(screen.z-.00036),depths);
    return mix(mix(lit.x,lit.y,k.x),mix(lit.z,lit.w,k.x),k.y);
  }

  // The lens shape sets the penumbra, and the finite bulb radius bounds
  // inverse square attenuation at the glass.
  float incident(int i,vec3 p,vec3 bias,out vec3 toLamp){
    vec3 delta = lampOrigins[i].xyz-p;
    float d2 = dot(delta,delta);
    float t = d2*lampOrigins[i].w;
    if(t>=1.) return 0.;
    toLamp = delta*inversesqrt(max(.000001,d2));
    float cone = 1.;
    if (i<${spots.length}) {
      float cosine = -dot(toLamp,lampAxes[i].xyz);
      if (cosine<=lampAxes[i].w) return 0.;
      cone = smoothstep(lampAxes[i].w,lampParams[i].z,cosine);
      cone *= visibility(i,p+bias);
    }
    float falloff = 1.-t*t;
    return lampParams[i].x*cone*falloff*falloff/(.19+d2);
  }
`

export const fieldShader = `
  const vec3 fieldSize=vec3(${fieldSize.join(',')});
  uniform highp sampler3D lightField;
  uniform vec3 circuit[3];
  vec3 energyAt(vec3 position) {
    vec3 coord = position / fieldSize + vec3(.5,0.,.5);
    vec3 field = textureLod(lightField,coord,0.).rgb;
    return field*field*12.;
  }
  vec3 tintLight(vec3 field) {
    return field.r*circuit[0]+field.g*circuit[1]+field.b*circuit[2];
  }
  vec3 localLight(vec3 position) { return tintLight(energyAt(position)); }
`

const direct = `
  #include <lights_fragment_begin>
  if(lampsOn) {
    vec3 lampPoint = (vec4(geometryPosition - viewMatrix[3].xyz,0.)*viewMatrix).xyz;
    vec3 faceNormal = transformNormalByInverseViewMatrix(nonPerturbedNormal,viewMatrix);
    vec3 ray = transformNormalByInverseViewMatrix(reflect(-geometryViewDir,geometryNormal),viewMatrix);
    for(int j=0;j<lampCount;j++) {
      vec3 L;
      float lux = incident(j,lampPoint,faceNormal*.031,L);
      if(lux<=0.) continue;
      directLight.direction=mat3(viewMatrix)*L;
      directLight.color=circuit[int(lampParams[j].y)]*lux;
      directLight.visible=true;
      float halfTube=lampParams[j].w;
      if(halfTube>0.){
        // The tubes run along world Z. Keep diffuse lighting centred but
        // aim the specular lobe at the point closest to the reflected ray.
        vec3 delta=lampOrigins[j].xyz-lampPoint;
        float t=max(0.,dot(delta.xy,ray.xy)/max(dot(ray.xy,ray.xy),.00001));
        float offset=clamp(t*ray.z-delta.z,-halfTube,halfTube);
        vec3 closest=delta+vec3(0.,0.,offset);
        vec3 specDir=mat3(viewMatrix)*closest*inversesqrt(max(dot(closest,closest),.000001));
        float width=halfTube*length(L.xy)/max(length(delta),.1);
        float alpha=material.roughness*material.roughness;
        float spread=alpha/(alpha+.24*width);
        float nl=saturate(dot(geometryNormal,directLight.direction));
        reflectedLight.directDiffuse+=directLight.color*nl*BRDF_Lambert(material.diffuseContribution);
        reflectedLight.directSpecular+=directLight.color*spread*saturate(dot(geometryNormal,specDir))
          *BRDF_GGX_Multiscatter(specDir,geometryViewDir,geometryNormal,material);
      }else{
        RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
      }
    }
    if(localBounce>0.) {
      vec3 spill=localLight(lampPoint+.46*faceNormal);
      irradiance+=localBounce*.074*spill/(1.+.26*spill);
    }
  }
`

// Share the hall's physical BRDF, including on small props, the decals and
// the second rendering of the room in the wet floor.
function linkMaterials(scene, uniforms) {
  const materials = new Set()
  scene.traverse((o) => {
    if (o.material?.isMeshStandardMaterial) materials.add(o.material)
  })
  for (const mat of materials) {
    const build = mat.onBeforeCompile
    mat.onBeforeCompile = function (shader, renderer) {
      build.call(this, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader =
        lightGeometry +
        fieldShader +
        'uniform bool lampsOn; uniform float localBounce;\n' +
        shader.fragmentShader.replace('#include <lights_fragment_begin>', direct)
    }
  }
}

// A fixed cone gets one tile in a shared depth texture. The light sources
// never move, so neither the shadows nor the volume need per-frame updates.
function renderShadows(renderer, scene, cameras, small) {
  const tile = small ? 256 : 512
  const side = tile * grid
  const target = new T.WebGLRenderTarget(side, side, {
    depthTexture: new T.DepthTexture(side, side),
    format: T.RedFormat,
  })
  const blockers = new T.Scene()
  const depth = new T.MeshDepthMaterial({ side: T.DoubleSide, colorWrite: false })
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return
    const mesh = new T.Mesh(o.geometry, depth)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(o.matrixWorld)
    blockers.add(mesh)
  })
  renderer.setRenderTarget(target)
  renderer.clear()
  cameras.forEach((camera, i) => {
    target.viewport.set((i % grid) * tile, Math.floor(i / grid) * tile, tile, tile)
    renderer.setRenderTarget(target)
    renderer.render(blockers, camera)
  })
  renderer.setRenderTarget(null)
  depth.dispose()
  return target
}

// Store one scalar per circuit in an RGB volume. Dimmers and swatches can
// then recolour the whole fog field immediately, without redoing the bake.
function renderField(renderer, uniforms, small) {
  const [width, height, layers] = small ? [64, 44, 136] : [104, 68, 220]
  const target = new T.WebGL3DRenderTarget(width, height, layers, {
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
  })
  const slice = u(0)
  const plane = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { ...uniforms, slice },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        lightGeometry +
        `
      uniform float slice;
      varying vec2 v;
      void main(){
        vec3 p=(vec3(v,slice)-vec3(.5,0.,.5))*bounds;
        vec3 energy=vec3(0.);
        for(int i=0;i<lampCount;i++){
          vec3 L;
          float amount=incident(i,p,vec3(0.),L);
          energy[int(lampParams[i].y)]+=amount;
        }
        gl_FragColor=vec4(sqrt(energy/12.),1.);
      }
    `,
    }),
  )
  plane.frustumCulled = false
  const camera = new T.Camera()
  for (let i = 0; i < layers; i++) {
    slice.value = (i + 0.5) / layers
    renderer.setRenderTarget(target, i)
    renderer.render(plane, camera)
  }
  renderer.setRenderTarget(null)
  plane.geometry.dispose()
  plane.material.dispose()
  return target
}

export function localLights(renderer, scene, mats, small) {
  const cameras = spots.map(({ position, axis, angle, range }) => {
    const camera = new T.PerspectiveCamera(angle * 2 + 2, 1, 0.25, range)
    camera.position.fromArray(position)
    if (axis[1] === -1) camera.up.set(0, 0, -1)
    camera.lookAt(new T.Vector3(...axis).add(camera.position))
    camera.updateMatrixWorld()
    return camera
  })
  const uniforms = {
    lampsOn: u(false),
    localBounce: u(1),
    lampAtlas: u(null),
    lightField: u(null),
    circuit: u(circuits.map(() => new T.Color(0))),
    lampOrigins: u(lamps.map((l) => new T.Vector4(...l.position, 1 / (l.range * l.range)))),
    lampAxes: u(
      lamps.map((l) => {
        const dir = new T.Vector3(...(l.axis ?? [0, -1, 0])).normalize()
        return new T.Vector4(dir.x, dir.y, dir.z, l.axis ? cos(l.angle) : -2)
      }),
    ),
    lampParams: u(
      lamps.map(
        (l) =>
          new T.Vector4(
            l.power,
            l.channel,
            l.axis ? cos(l.angle * (1 - l.softness)) : 0,
            l.tubeHalfLength ?? 0,
          ),
      ),
    ),
    lampVP: u(cameras.map((c) => new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse))),
  }
  linkMaterials(scene, uniforms)
  function prepare() {
    if (uniforms.lampAtlas.value) return
    uniforms.lampAtlas.value = renderShadows(renderer, scene, cameras, small).depthTexture
    uniforms.lightField.value = renderField(renderer, uniforms, small).texture
  }
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
  function update(options, time, lit) {
    uniforms.lampsOn.value = lit
    uniforms.localBounce.value = options.gi ? 1 : 0
    circuits.forEach(({ key }, i) => {
      const strength = lit ? options[key] : 0
      const color = uniforms.circuit.value[i].set(options[key + 'Color'])
      const breathing = motion && i === 2 ? 0.87 + 0.13 * Math.cos(time * 2.7) : 1
      color.multiplyScalar(strength * breathing)
      mats[key].color
        .copy(color)
        .multiplyScalar([22, 13, 16][i])
        .addScalar(options.night ? 0.012 : 0.087)
      if (key === 'signal') {
        if (options.night) mats.lit.color.copy(color).multiplyScalar(6).addScalar(0.012)
        else mats.lit.color.setRGB(4, 1.33, 0.24)
      }
    })
  }
  return { uniforms, prepare, update }
}
