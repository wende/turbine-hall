import * as T from 'three'
import { iris, mouth, waterLevel } from './chasm.js'

const vertex = `
  attribute vec3 ink;
  attribute float finish;
  varying vec3 p,n,base;
  varying float kind;
  void main(){
    p=position; n=normal; base=ink; kind=finish;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`

const pulse = `
  uniform float seconds;
  float blink(){
    float t=mod(seconds,16.9);
    return smoothstep(12.1,12.38,t)*(1.-smoothstep(12.61,13.47,t));
  }
  float beat(){
    return (.86+.11*sin(seconds*1.52)+.03*sin(seconds*3.04-1.6))*(1.-.86*blink());
  }
`

const air =
  pulse +
  `
  uniform float night, torch, shafts;
  uniform vec3 gaze, viewer, core, source;
  uniform sampler2D mineral,grain,wave;
  vec3 fog(vec3 col,vec3 p){
    vec3 dp=p-cameraPosition;
    float dist=length(dp);
    float underground=1.-smoothstep(-2.,.08,p.y);
    float low=exp(-.51*max(0.,p.y+14.4));
    float red=exp(-.005*dot(p-core,p-core));
    float density=(.036+.018*low)*max(0.,dist-1.);
    vec3 airTint=mix(vec3(.002,.012,.024),vec3(.055,.007,.006)*beat(),red);
    vec3 color=mix(col,airTint,(1.-exp(-density))*underground);
    // Integrate a finite shaft of light below the hole. Evaluate the ray
    // where it passes closest to the centre, stopping at solid surfaces.
    float h=clamp(dot(source.xz-cameraPosition.xz,dp.xz)/max(.0001,dot(dp.xz,dp.xz)),0.,1.);
    vec3 q=cameraPosition+dp*h;
    vec2 delta=q.xz-source.xz;
    float span=length(delta);
    float radial=exp(-.43*span*span);
    float ribbons=.68+.32*sin(q.x*4.+q.z*3.+sin(q.z*5.-seconds*.25));
    float amount=radial*ribbons*smoothstep(-.2,2.3,h*dist)*smoothstep(.2,2.2,-q.y)*exp(.105*q.y);
    // Wisps clinging to the surface of the water drift with the current.
    float path=clamp((-13.36-cameraPosition.y)/(abs(dp.y)<.001?.001:dp.y),.0,1.);
    vec3 fogPoint=cameraPosition+path*dp;
    float cloud=texture2D(mineral,fogPoint.xz*.08+vec2(.014,-.006)*seconds).g;
    float vapour=exp(-2.2*abs(fogPoint.y+13.36))*cloud*smoothstep(3.,16.,dist);
    color+=shafts*vapour*vec3(.02,.096,.134);
    return color+shafts*amount*mix(vec3(.088,.185,.21),vec3(.02,.102,.164),night);
  }
  vec3 beam(vec3 pos,vec3 norm){
    vec3 d=viewer-pos;
    vec3 l=normalize(d);
    float amount=smoothstep(.935,.989,dot(-l,gaze));
    return vec3(.87,.94,1.)*torch*amount*max(0.,dot(norm,l))*12./(.75+dot(d,d));
  }
`

const rock =
  air +
  `
  uniform sampler2D rockDetail,rockColor;
  varying vec3 p,n,base;
  varying float kind;
  vec3 pointLight(vec3 light,vec3 tint,vec3 N,vec3 V,vec3 albedo,float gloss){
    vec3 delta=light-p;
    vec3 L=normalize(delta);
    float d2=dot(delta,delta);
    float diffuse=max(dot(L,N),0.);
    float spec=pow(max(0.,dot(N,normalize(L+V))),gloss);
    float f=.12+.88*pow(1.-clamp(dot(N,V),0.,1.),4.);
    return tint*(albedo*(diffuse+.012)+spec*f*(.64+gloss*.011))/(1.+d2);
  }
  void main(){
    if(kind>1.5 && kind<2.5) {
      float pulse=.79+.21*sin(seconds*1.53+p.y*1.9+p.z*.51+sin(p.x*3.));
      gl_FragColor=vec4(fog(base*pulse,p),1.);
      return;
    }
    vec3 flatNormal=normalize(cross(dFdx(p),dFdy(p)));
    vec3 N=normalize(n);
    vec3 V=normalize(cameraPosition-p);
    if(dot(V,N)<0.) N=-N;
    if(kind<.5)N=normalize(mix(N,flatNormal,.42));
    vec3 w=pow(abs(N),vec3(5.));
    w/=max(.001,w.x+w.y+w.z);
    vec3 st=p*(kind>2.5?.24:.28);
    vec3 a=texture2D(mineral,st.zy).rgb*w.x+
           texture2D(mineral,st.xz).rgb*w.y+
           texture2D(mineral,st.xy).rgb*w.z;
    vec3 r=texture2D(wave,st.zy).zxy*w.x+
           texture2D(wave,st.xz).xzy*w.y+
           texture2D(wave,st.xy).xyz*w.z;
    vec2 vein=vec2(p.x+p.z*.67,p.y-.25*p.z+.21*sin(p.x*1.6+p.z*.54));
    vec3 grit=texture2D(rockDetail,vein*vec2(.34,.62)).rgb;
    float fissure=texture2D(rockColor,vein*vec2(.124,.26)+.24*a.rg).g;
    float striation=texture2D(grain,vec2(p.x+p.z,p.y+.065*sin(p.x*4.+p.z*2.))*vec2(.085,.61)).r;
    float stone=1.-step(.5,kind);
    float rough=stone*.79+.25;
    vec3 bumps=(r-w*.5-.5)+.65*(grit-vec3(.5,.5,1.));
    N=normalize(N+rough*3.1*(bumps-N*dot(bumps,N)));
    float facing=clamp(dot(N,V),0.,1.);
    vec3 albedo=base*(.17+2.1*a)*(.37+1.22*striation)*(.39+1.1*smoothstep(.011,.145,fissure));
    float gloss=mix(84.,35.,stone)+striation*24.;
    vec3 lit=albedo*(.035+.034*N.y)*vec3(.51,.76,1.);
    lit+=pointLight(core+vec3(0.,0.,3.7),vec3(112.,12.,4.)*beat(),N,V,albedo,gloss);
    lit+=pointLight(core+vec3(0.,-4.9,5.9),vec3(14.,1.35,.17)*beat(),N,V,albedo,gloss);
    lit+=pointLight(vec3(-6.9,-11.3,-8.7),vec3(.45,11.,12.),N,V,albedo,gloss);
    lit+=pointLight(vec3(5.5,-11.4,-5.7),vec3(.5,7.3,13.),N,V,albedo,gloss);
    lit+=pointLight(vec3(7.5,-8.8,-15.1),vec3(5.9,1.2,12.5),N,V,albedo,gloss);
    lit+=pointLight(vec3(-7.,-9.4,-16.),vec3(.75,5.3,12.),N,V,albedo,gloss);
    lit+=pointLight(vec3(-.2,-10.7,4.7),vec3(1.,7.6,12.5),N,V,albedo,gloss);
    lit+=pointLight(source+vec3(0.,-1.,0.),mix(vec3(3.5,8.,9.),vec3(.3,4.,5.),night),N,V,albedo,gloss);
    lit+=pointLight(source+vec3(0.,-9.,0.),vec3(.5,6.6,7.8),N,V,albedo,gloss);
    lit+=pointLight(source+vec3(-1.,-11.4,0.),vec3(3.,.91,.16),N,V,albedo,gloss);
    lit*=mix(.177,.81,smoothstep(-1.,0.,p.y));
    lit+=pointLight(vec3(-3.3,-12.97,-3.78),vec3(.019,.63,.79),N,V,albedo,gloss);
    lit+=pointLight(vec3(2.72,-12.53,-5.27),vec3(.013,.43,.76),N,V,albedo,gloss);
    lit+=pointLight(vec3(-3.59,-10.65,-11.33),vec3(.008,.44,.55),N,V,albedo,gloss);
    lit+=albedo*beam(p,N);
    // Light grazes the wet lips of the breach. Narrow bands of turquoise
    // mark the rock shelves that can be climbed.
    float wet=exp(-7.*abs(p.y+14.285));
    float edge=pow(1.-facing,3.);
    lit+=edge*(.005+.012*wet)*vec3(.29,.83,1.);
    if(p.y>-.6)lit+=albedo*mix(vec3(1.6,1.29,.98),vec3(.057,.12,.19),night)*max(.06,dot(N,normalize(vec3(-.74,.35,-.65))));
    if(kind>3.5)lit+=base*.13;
    gl_FragColor=vec4(fog(lit,p),1.);
  }
`

// A convex membrane set into the far wall. Distort radial fibres in the
// iris, then let its pupil contract as the viewer approaches the far bank.
const membrane =
  air +
  `
  uniform float opening;
  varying vec2 uv0;
  varying vec3 pos;
  void main(){
    vec2 st=uv0;
    float rim=length(st);
    float near=1.-smoothstep(3.,16.,distance(viewer,core));
    st-=(vec2(.044*sin(seconds*.65)+.015*cos(seconds*1.9),.026*cos(seconds*.45))+
      clamp((viewer.xy-core.xy)*.024,vec2(-.21,-.08),vec2(.21,.08)))*(1.-rim);
    float a=atan(st.y,st.x+.00001);
    float r=length(st);
    vec2 t=vec2(a*.15915494,r);
    float grain1=texture2D(mineral,t*vec2(2.,.14)+vec2(.0,.018*seconds)).r*2.1;
    float grain2=texture2D(mineral,t*vec2(1.,.51)+vec2(.0,-.028*seconds)).g*2.1;
    float fibre=.5+.5*sin(a*184.+r*7.+grain1*24.+3.*sin(25.*a+2.*r+seconds*.4));
    float flame=smoothstep(.11,.79,grain1*grain2*1.47+fibre*.29);
    float width=.17+.022*sin(seconds*1.52)-near*.126+.58*opening;
    float slit=abs(st.x)/width+pow(abs(st.y)*1.22,2.15);
    float pulse=beat();
    float halo=exp(-abs(slit-1.)*2.6);
    vec3 color=mix(vec3(.085,.001,.002),vec3(3.9,.384,.016),flame*flame);
    color+=halo*vec3(2.7,.61,.09)+vec3(.55,.041,.002)*exp(-23.*abs(rim-.86));
    color*=smoothstep(.96,1.09,slit)*pulse*(1.-smoothstep(.66,1.04,rim));
    color+=vec3(.002,.0005,.001);
    vec2 grid=st*77.;
    float stars=step(.987,fract(52.982*fract(dot(floor(grid),vec2(.06711056,.00583715)))));
    float sparkles=stars*exp(-16.*dot(fract(grid)-.5,fract(grid)-.5));
    color+=opening*(1.-smoothstep(.85,1.,slit))*(vec3(.025,.055,.067)*halo*8.+sparkles*vec3(.48,.75,.9));
    float spark=length((uv0-vec2(-.21,.38))*vec2(.62,1.));
    color+=vec3(.19,.28,.41)*exp(-47.*spark);
    gl_FragColor=vec4(mix(color,fog(color,pos),.45),1.);
  }
`

const water =
  air +
  `
  varying vec3 surface;
  uniform sampler2D mirrorMap;
  uniform mat4 mirrorVP;
  uniform float reflections,below;
  uniform vec3 rippleOrigin;
  void main(){
    vec2 st=surface.xz;
    vec2 a=texture2D(wave,st*.102+seconds*vec2(.0031,-.006)).rg-.5;
    vec2 b=texture2D(wave,st*.282-seconds*vec2(.008,-.0046)).rg-.5;
    vec2 ripple=a*.47+b*.28;
    for(int i=0;i<5;i++){
      float k=float(i);
      vec2 center=vec2(cos(7.9*k)*4.3,-3.3-k*3.3);
      float age=mod(seconds+1.79*k,4.2);
      if(i==4){center=rippleOrigin.xy;age=seconds-rippleOrigin.z;}
      vec2 d=st-center;
      float radius=length(d);
      float ring=radius-age*(i==4?2.45:.73);
      ripple+=d/max(.01,radius)*sin(32.*ring)*exp(-8.*ring*ring)*max(.0,1.-age*.54)*.27;
    }
    vec3 normal=normalize(vec3(ripple.x,1.,ripple.y));
    vec3 V=normalize(cameraPosition-surface);
    float fresnel=.14+.74*pow(1.-clamp(dot(V,normal),0.,1.),3.);
    vec3 shine=vec3(.004,.045,.066)+vec3(.047,.003,0.)*exp(-.12*abs(surface.x+.68));
    if(reflections*below>.5){
      vec4 q=mirrorVP*vec4(surface,1.);
      vec2 uv=q.xy/q.w*.5+.5+ripple*vec2(.066,.14);
      shine=textureLod(mirrorMap,clamp(uv,.002,.998),.45+length(ripple)*3.).rgb;
    }
    vec3 col=vec3(.004,.016,.024)*(.44+.9*a.x);
    col=mix(col,shine,fresnel);
    col+=.066*beam(surface,normal);
    col+=vec3(.012,.13,.155)*exp(-.34*length(surface.xz-source.xz))*max(.08,.38+ripple.x*2.);
    gl_FragColor=vec4(col,1.);
  }
`

export function caveMaterials(shared) {
  const u = (value) => ({ value })
  const params = {
    opening: shared.opening ?? u(0),
    seconds: shared.timer,
    night: shared.night,
    torch: u(0),
    shafts: u(1),
    gaze: u(new T.Vector3()),
    viewer: u(new T.Vector3()),
    core: u(new T.Vector3(iris.x, iris.y, iris.z)),
    source: u(new T.Vector3(mouth.x, 0, mouth.z)),
    wave: shared.wave,
    grain: shared.grunge,
    mineral: shared.mineral,
    rockDetail: shared.rockDetail,
    rockColor: shared.rockColor,
    mirrorMap: shared.mirrorMap,
    mirrorVP: shared.mirrorVP,
    reflections: shared.reflections,
    below: u(0),
    rippleOrigin: u(new T.Vector3(0, 0, -10)),
  }
  const material = (vertexShader, fragmentShader) =>
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: params, side: T.DoubleSide })
  const shell = material(vertex, rock)
  // Two corrugated lids slide over the curved membrane and occlude the
  // light. The same geometry closes in the reflection at the same instant.
  const lids = new T.Group()
  for (const sign of [-1, 1]) {
    const skin = material(
      pulse +
        `
      uniform vec3 core;
      varying vec3 p,n,base;
      varying float kind;
      void main(){
        float u=uv.x*2.-1., t=uv.y;
        float aperture=(.91+.034*sin(seconds*1.52+u*1.3))*(1.-blink());
        float v=${sign.toFixed(1)}*sqrt(max(0.,1.-u*u))*mix(aperture,1.08,t);
        float fold=.5+.5*sin(t*34.+2.7*sin(u*8.));
        float h=.87*(1.-u*u-v*v)+.048+.036*fold+.105*sin(t*3.14159);
        p=core+vec3(u*3.34,v*2.36*(.73+.27*abs(v)),h);
        n=normalize(vec3(u*.48,v*.77,1.));
        kind=1.;
        base=vec3(.23,.095,.081)*(.31+fold)+.22*exp(-52.*t);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      rock,
    )
    const lid = new T.Mesh(new T.PlaneGeometry(1, 1, 88, 26), skin)
    lid.frustumCulled = false
    lids.add(lid)
  }
  const eye = material(
    `
    varying vec2 uv0;
    varying vec3 pos;
    void main(){
      pos=position;uv0=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    membrane,
  )
  const lake = new T.Mesh(
    new T.PlaneGeometry(34, 46).rotateX(-Math.PI / 2).translate(mouth.x, waterLevel, -9.6),
    material(
      `
    varying vec3 surface;
    void main(){
      surface=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
      water,
    ),
  )
  return { params, shell, eye, lake, lids }
}
