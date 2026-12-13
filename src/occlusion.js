import * as T from 'three'
import { Pass } from 'postprocessing'

// Use the same resolved opaque depth as the light shafts. Recover positions
// at real pixel centres so small offsets stay on the plane of a flat slab.
const depth = `
  varying vec2 uv0;
  uniform highp sampler2D sceneDepth;
  uniform vec2 clip, viewScale, pixel;
  float metres(float depth) {
    return clip.x * clip.y / (clip.y - depth * (clip.y - clip.x));
  }
  vec3 point(vec2 st) {
    float z = metres(texture2D(sceneDepth,st).r);
    return vec3((st*2.-1.) * viewScale, -1.) * z;
  }
`

const horizons =
  depth +
  `
  // Choose the neighbour on the same side of each depth discontinuity.
  vec3 tangentAt(vec3 p, vec2 st, vec2 offset) {
    vec3 a = point(st + offset) - p;
    vec3 b = p - point(st - offset);
    return abs(a.z) < abs(b.z) ? a : b;
  }
  void main() {
    vec2 st = (floor(uv0/pixel) + .5)*pixel;
    vec3 p = point(st);
    float z = -p.z;
    if(z > 35.) { gl_FragColor = vec4(0.,z,0.,1.); return; }
    vec3 dx = tangentAt(p,st,vec2(pixel.x,0.));
    vec3 dy = tangentAt(p,st,vec2(0.,pixel.y));
    vec3 n = normalize(cross(dx,dy));
    // Interleaved angles stay fixed between frames. Quadratic spacing
    // concentrates the first steps on washers, cables and narrow flanges.
    float noise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float angle = noise * 6.283185 / float(DIRECTIONS);
    vec2 dir = vec2(cos(angle),sin(angle));
    const float stepAngle = 6.283185 / float(DIRECTIONS);
    const mat2 turn = mat2(cos(stepAngle),sin(stepAngle),-sin(stepAngle),cos(stepAngle));
    const float radius = .64;
    float span = min(112., radius / (2.*z*viewScale.y*pixel.y));
    float obscured = 0.;
    for(int ray=0; ray<DIRECTIONS; ray++) {
      float horizon = 0.;
      for(int i=0; i<STEPS; i++) {
        float s = (float(i)+.33+.67*noise)/float(STEPS);
        vec2 tap = st + round(dir*(1.+s*s*span))*pixel;
        if(any(lessThan(tap,vec2(0.))) || any(greaterThan(tap,vec2(1.)))) break;
        vec3 delta = point(tap) - p;
        float d2 = max(dot(delta,delta),.000001);
        float above = (dot(delta,n)-.0018)*inversesqrt(d2)-.044;
        float falloff = max(0.,1.-d2/(radius*radius));
        horizon = max(horizon,above*falloff*falloff);
      }
      dir = turn * dir;
      obscured += horizon;
    }
    gl_FragColor = vec4(obscured/float(DIRECTIONS),z,0.,1.);
  }
`

const resolve =
  depth +
  `
  uniform highp sampler2D visibility, frame;
  void main() {
    vec4 color = texture2D(frame,uv0);
    float z = metres(texture2D(sceneDepth,uv0).r);
    vec2 size = vec2(textureSize(visibility,0));
    vec2 at = uv0*size - .5;
    float occ = 0., weights = 0.;
    // Joint bilateral upsampling keeps foreground rails from leaving a
    // dark outline on bright windows. Handle grazing floors more gently.
    float tolerance = .009 + z*.006 + min(z*.025, fwidth(z));
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
      vec2 texel = floor(at+.5)+vec2(x,y);
      vec2 sampleAO = texture2D(visibility,(texel+.5)/size).rg;
      float dz = (sampleAO.g-z) / tolerance;
      vec2 offset = texel-at;
      float weight = exp2(-dot(offset,offset)*.85-dz*dz);
      occ += weight*sampleAO.r;
      weights += weight;
    }
    occ /= max(weights,.08);
    float light = dot(color.rgb,vec3(.2126,.7152,.0722));
    float ambient = (1.-.86*smoothstep(.15,1.3,light))*(1.-smoothstep(20.,34.,z));
    color.rgb *= mix(1.,exp2(-3.55*occ),ambient);
    gl_FragColor = color;
  }
`

export class OcclusionPass extends Pass {
  constructor(camera, options, small) {
    super('Ambient occlusion')
    this.needsDepthTexture = true
    this.eye = camera
    this.options = options
    this.small = small
    this.target = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      format: T.RGFormat,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      depthBuffer: false,
    })
    this.params = {
      sceneDepth: { value: null },
      frame: { value: null },
      visibility: { value: this.target.texture },
      clip: { value: new T.Vector2(camera.near, camera.far) },
      pixel: { value: new T.Vector2() },
      viewScale: { value: new T.Vector2() },
    }
    const material = (fragmentShader) =>
      new T.ShaderMaterial({
        uniforms: this.params,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader,
      })
    this.horizons = material(horizons)
    this.resolve = material(resolve)
  }
  setDepthTexture(texture) {
    this.params.sceneDepth.value = texture
  }
  setSize(width, height) {
    const level = this.options.quality
    const scale = level === 2 ? 0.8 : level === 1 && !this.small ? 0.625 : 0.5
    this.target.setSize(Math.ceil(width * scale), Math.ceil(height * scale))
    this.params.pixel.value.set(1 / width, 1 / height)
    const defs = this.horizons.defines
    const directions = [4, this.small ? 4 : 6, 8][level]
    if (defs.DIRECTIONS !== directions || defs.STEPS !== 3 + level) {
      defs.DIRECTIONS = directions
      defs.STEPS = 3 + level
      this.horizons.needsUpdate = true
    }
  }
  render(renderer, input, output) {
    const m = this.eye.projectionMatrix.elements
    this.params.clip.value.set(this.eye.near, this.eye.far)
    this.params.viewScale.value.set(1 / m[0], 1 / m[5])
    this.fullscreenMaterial = this.horizons
    renderer.setRenderTarget(this.target)
    renderer.render(this.scene, this.camera)
    this.params.frame.value = input.texture
    this.fullscreenMaterial = this.resolve
    renderer.setRenderTarget(output)
    renderer.render(this.scene, this.camera)
  }
}
