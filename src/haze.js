import * as T from 'three'
import { Pass } from 'postprocessing'
import { fieldShader } from './local-light.js'

const depth = `
  varying vec2 uv0;
  uniform highp sampler2D sceneDepth;
  uniform mat4 inverseLens;
  vec3 hit() {
    float z=texture2D(sceneDepth,uv0).r;
    vec4 p=inverseLens*vec4(uv0*2.-1.,z*2.-1.,1.);
    return p.xyz/p.w;
  }
`

// Integrate only the air between the viewer and the first visible surface.
// Stop at the boundary of the hall even when looking out through a window.
const march =
  depth +
  fieldShader +
  `
  uniform mat4 eyeWorld;
  uniform sampler2D turbulence;
  uniform float seconds;
  void main() {
    vec3 surface=hit();
    vec3 origin=eyeWorld[3].xyz;
    vec3 ray=mat3(eyeWorld)*normalize(surface);
    vec3 halfSize=fieldSize*.5;
    vec3 wall=(halfSize-(origin-vec3(0.,halfSize.y,0.))*sign(ray))/max(abs(ray),vec3(.0001));
    float reach=max(0.,min(length(surface),min(wall.x,min(wall.y,wall.z))));
    float stride=reach/float(STEPS);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 scatter=vec3(0.);
    for(int i=0;i<STEPS;i++){
      float t=(float(i)+jitter)*stride;
      vec3 p=origin+t*ray;
      vec3 light=tintLight(energyAt(p)*vec3(.51,.81,1.));
      vec2 st=p.xz*vec2(.061,.084)+p.y*vec2(.047,-.11);
      float eddy=textureLod(turbulence,st+vec2(.011,-.008)*seconds,2.).r;
      float mist=.67+.63*eddy+.17*sin(p.x*3.1-p.y*4.3+p.z*.6+seconds*.46+eddy*4.);
      scatter+=light/(1.+.19*light)*mist*exp(-.045*t);
    }
    gl_FragColor=vec4(scatter*stride*.0037,-surface.z);
  }
`

// Keep the low-resolution fog on the right side of rails and silhouettes.
const resolve =
  depth +
  `
  uniform highp sampler2D haze, frame;
  void main() {
    vec4 base=texture2D(frame,uv0);
    float z=-hit().z;
    vec2 size=vec2(textureSize(haze,0));
    vec2 st=uv0*size-.5;
    vec3 sum=vec3(0.);
    float weights=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 texel=floor(st+.5)+vec2(x,y);
      vec4 tap=texture2D(haze,(texel+.5)/size);
      float dz=(tap.a-z)/(.15+.056*z);
      vec2 d=texel-st;
      float weight=exp2(-.82*dot(d,d))/(1.+dz*dz);
      sum+=tap.rgb*weight;
      weights+=weight;
    }
    gl_FragColor=vec4(base.rgb+sum/max(weights,.024),base.a);
  }
`

export class HazePass extends Pass {
  constructor(eye, shared, lights, small) {
    super('Lantern haze')
    this.needsDepthTexture = true
    this.scale = small ? 0.32 : 0.44
    this.target = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthBuffer: false,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    })
    this.params = {
      sceneDepth: { value: null },
      frame: { value: null },
      haze: { value: this.target.texture },
      eyeWorld: { value: eye.matrixWorld },
      inverseLens: { value: eye.projectionMatrixInverse },
      lightField: lights.lightField,
      circuit: lights.circuit,
      seconds: shared.timer,
      turbulence: shared.grunge,
    }
    const material = (fragmentShader) =>
      new T.ShaderMaterial({
        uniforms: this.params,
        defines: { STEPS: small ? 28 : 48 },
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader,
      })
    this.march = material(march)
    this.resolve = material(resolve)
  }
  setDepthTexture(texture) {
    this.params.sceneDepth.value = texture
  }
  setSize(width, height) {
    this.target.setSize(Math.ceil(width * this.scale), Math.ceil(height * this.scale))
  }
  render(renderer, input, output) {
    this.fullscreenMaterial = this.march
    renderer.setRenderTarget(this.target)
    renderer.render(this.scene, this.camera)
    this.params.frame.value = input.texture
    this.fullscreenMaterial = this.resolve
    renderer.setRenderTarget(output)
    renderer.render(this.scene, this.camera)
  }
}
