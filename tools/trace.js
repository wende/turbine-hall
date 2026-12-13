import * as T from 'three'
import { LightmapBaker } from 'lightmap-baker'
import { receivers, occluders, sunDir } from '../src/building.js'

export async function trace({ resolution, samples }) {
  const renderer = new T.WebGLRenderer({ antialias: false })
  const scene = new T.Scene()
  const color = {
    brick: 0x9b8067,
    plaster: 0xb39c84,
    tile: 0x537071,
    slabs: 0x837c73,
    deck: 0x888076,
    under: 0x585651,
    roof: 0x654a3e,
  }
  const objects = Object.entries(receivers()).map(([k, geo]) => {
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color: color[k] }))
    mesh.name = k
    scene.add(mesh)
    return mesh
  })
  const blockers = new T.Mesh(occluders(), new T.MeshStandardMaterial({ color: 0x51483e }))
  blockers.geometry.setAttribute('uv2', blockers.geometry.attributes.uv.clone())
  const sun = new T.DirectionalLight(new T.Color(1, 0.7, 0.38), 9)
  sun.position.copy(sunDir).multiplyScalar(44)
  // The baker consumes local -Z for the direction of a directional light.
  sun.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), sunDir.clone().negate())
  scene.add(sun, sun.target, blockers)
  scene.updateMatrixWorld(true)
  const baker = new LightmapBaker(renderer, {
    resolution,
    samples,
    castsPerFrame: 4,
    bounces: 3,
    ao: { enabled: false, samples: 0 },
    denoise: false,
    gi: { enabled: true, intensity: 1, skyColor: new T.Color(0.69, 0.828, 1), skyIntensity: 1.75 },
    perMesh: { [blockers.uuid]: { exclude: true } },
    timeoutProtection: { initialTileSize: 256, maxFrameMs: 36, autoAdapt: false },
  })
  let phase = ''
  const result = await baker.bake(scene, {
    onProgress: (step, p) => {
      if (step === 'geometry' && p === 0)
        for (const [k, v] of Object.entries(blockers.geometry.attributes))
          v.normalized = objects[0].geometry.attributes[k]?.normalized ?? false
      const label = step + ' ' + Math.floor(10 * p) * 10 + '%'
      if (label !== phase) console.log((phase = label))
    },
  })
  const layout = {}
  for (const mesh of objects) {
    const g = mesh.geometry
    const arr = (k) => Array.from(g.getAttribute(k).array, (n) => Math.round(n * 1e6) / 1e6)
    layout[mesh.name] = {
      position: arr('position'),
      normal: arr('normal'),
      uv: arr('uv'),
      uv2: arr('uv2'),
      index: Array.from(g.index.array),
    }
  }
  const { indirect, position, normal } = result.groups[0].textures
  // Bilateral filtering in world space. Dilate each chart by three texels, pack
  // the RGB irradiance with a square-root curve to retain precision in shadow.
  const out = new T.WebGLRenderTarget(resolution, resolution)
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { energy: { value: indirect }, point: { value: position }, surface: { value: normal } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
    uniform sampler2D energy,point,surface;
    void main(){
      ivec2 c=ivec2(gl_FragCoord.xy),at=c;
      float best=100.;
      for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){
        ivec2 q=c+ivec2(x,y);
        vec3 n=texelFetch(surface,q,0).xyz;
        if(dot(n,n)>.2&&float(x*x+y*y)<best){at=q;best=float(x*x+y*y);}
      }
      if(best>90.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
      vec3 p=texelFetch(point,at,0).rgb,n=texelFetch(surface,at,0).xyz;
      vec3 s=vec3(0.); float w=0.;
      for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){
        ivec2 q=at+ivec2(x,y);
        vec3 m=texelFetch(surface,q,0).xyz;
        vec3 delta=p-texelFetch(point,q,0).xyz;
        float weight=step(.93,dot(n,m))*exp(-.108*float(x*x+y*y)-dot(delta,delta)*6.);
        s+=weight*texelFetch(energy,q,0).rgb; w+=weight;
      }
      gl_FragColor=vec4(sqrt(clamp(s/max(w,.00001)*.25,0.,1.)),1.);
    }`,
    }),
  )
  quad.frustumCulled = false
  renderer.setRenderTarget(out)
  renderer.render(quad, new T.Camera())
  const pixels = new Uint8Array(resolution * resolution * 4)
  renderer.readRenderTargetPixels(out, 0, 0, resolution, resolution, pixels)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = resolution
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), resolution), 0, 0)
  result.dispose()
  return {
    layout,
    png: canvas.toDataURL().split(',')[1],
    size: resolution,
    stats: { samples, castsPerFrame: 4, bounces: 3 },
  }
}
