import * as T from 'three'
import { receivers } from '../src/building.js'
import { workshop } from '../src/fabrication.js'
import { structure } from '../src/architecture.js'
import { dressing } from '../src/patina.js'
import { equipment } from '../src/machines.js'
import { fixtures, circuits } from '../src/fixtures.js'
import { fracture } from '../src/cavern.js'

// For a planar receiver the first hit along a direction is an orthographic
// depth test. Shear the geometry down onto Y=0 along a cosine-weighted ray.
export function ground() {
  const width = 1024,
    height = 2048,
    samples = 256
  const renderer = new T.WebGLRenderer()
  renderer.autoClear = false
  renderer.setSize(width, height)
  const camera = new T.Camera()
  const scene = new T.Scene()
  const ray = new T.Vector3()
  const material = new T.ShaderMaterial({
    uniforms: { ray: { value: ray } },
    side: T.DoubleSide,
    vertexShader: `
      uniform vec3 ray;
      varying float distanceToFloor;
      void main() {
        float t = position.y / ray.y;
        vec2 floorPoint = position.xz - t * ray.xz;
        distanceToFloor = t / 1.25;
        gl_Position = vec4(floorPoint / vec2(8.,17.5), 2.*distanceToFloor-1., 1.);
      }`,
    fragmentShader: `
      varying float distanceToFloor;
      void main() {
        float blocked = 1.-smoothstep(.03,1.,distanceToFloor);
        gl_FragColor = vec4(vec3(blocked),1.);
      }`,
  })
  function add(key, geometry) {
    if (['slabs', 'glass', 'lit'].includes(key) || circuits.some((c) => c.key === key)) return
    const mesh = new T.Mesh(geometry, material)
    mesh.frustumCulled = false
    scene.add(mesh)
  }
  for (const [key, geometry] of Object.entries(receivers())) add(key, geometry)
  const w = workshop()
  structure(w)
  equipment(w)
  dressing(w)
  fixtures(w)
  w.assemble(add)
  add('breach', fracture().top)

  const firstHit = new T.WebGLRenderTarget(width, height)
  const total = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, depthBuffer: false })
  const copy = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      uniforms: { source: { value: firstHit.texture }, weight: { value: 1 / samples } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'varying vec2 v;uniform sampler2D source;uniform float weight;void main(){gl_FragColor=vec4(texture2D(source,v).rrr*weight,1.);}',
    }),
  )
  copy.frustumCulled = false
  renderer.setRenderTarget(total)
  renderer.clear()
  for (let i = 0; i < samples; i++) {
    const a = i * 2.39996323
    const r = Math.sqrt((i + 0.5) / samples)
    ray.set(r * Math.cos(a), Math.sqrt(1 - r * r), r * Math.sin(a))
    renderer.setRenderTarget(firstHit)
    renderer.clear()
    renderer.render(scene, camera)
    renderer.setRenderTarget(total)
    renderer.render(copy, camera)
  }
  copy.material.uniforms.source.value = total.texture
  copy.material.uniforms.weight.value = 1
  renderer.setRenderTarget(null)
  renderer.clear()
  renderer.render(copy, camera)
  const gl = renderer.getContext()
  if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('Ground occlusion bake failed')
  return renderer.domElement.toDataURL().split(',')[1]
}
