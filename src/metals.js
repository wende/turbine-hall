import * as T from 'three'

// One static HDR capture per sky, filtered into specular lobes.
// The probe is in the open aisle, away from the pipes and the gallery.
const center = new T.Vector3(0, 2.85, 0)
export function hallProbes({ scene, renderer, mats, shared }, small) {
  const maps = new Map()
  const materials = Object.keys(finishes).map((key) => mats[key])
  shared.probeCenter = { value: center }
  function apply(texture) {
    for (const m of materials) {
      m.envMap = texture
      m.needsUpdate = true
    }
  }
  return (night) => {
    if (!maps.has(night)) {
      apply(null)
      const generator = new T.PMREMGenerator(renderer)
      const reflection = generator.fromScene(scene, 0, 0.05, 105, {
        position: center,
        size: small ? 128 : 256,
      })
      generator.dispose()
      maps.set(night, reflection.texture)
    }
    apply(maps.get(night))
  }
}

// Intersect the reflected world-space ray with the room. Sample from the
// probe toward that hit, so window highlights line up along long pipe runs.
const hallIBL =
  `
  uniform vec3 probeCenter;
  uniform float metalReflections;
  vec3 hallDirection(vec3 ray) {
    vec3 extent = vec3(8., 5.35, 17.5);
    vec3 p = clamp(worldP - vec3(0., 5.35, 0.), -extent+.01, extent-.01);
    vec3 distances = (extent - sign(ray)*p) / max(abs(ray), vec3(.00001));
    float t = min(distances.x, min(distances.y, distances.z));
    return worldP + t*ray - probeCenter;
  }
` +
  T.ShaderChunk.envmap_physical_pars_fragment
    .replace('envMapRotation * reflectVec', 'envMapRotation * hallDirection(reflectVec)')
    // Existing lightmaps and the sky light supply most of the diffuse fill.
    .replace('PI * envMapColor.rgb * envMapIntensity', '0.14 * PI * envMapColor.rgb * envMapIntensity')
    .replace(
      'return envMapColor.rgb * envMapIntensity;',
      'return envMapColor.rgb * envMapIntensity * metalReflections;',
    )

// Texture values are linear here. Oxide patches scatter light and lose the
// sharp glints of clean metal. Only exposed steel gets a high conductor F0.
const steel = `
  float oxide = smoothstep(.436,.57,texelRoughness.g);
  float grain = sampledDiffuseColor.g;
`
const painted =
  steel +
  `
  vec3 paint = diffuse * vColor.rgb * (.46 + .74*grain);
  diffuseColor.rgb = mix(paint, vec3(.135,.049,.016), oxide*.84);
  roughnessFactor = mix(roughnessFactor + .14*(.27-grain), .7, oxide);
  metalnessFactor *= 1.-oxide;
`
const finishes = {
  metal: painted,
  yellow: painted,
  machined:
    steel +
    `
    vec3 alloy = vec3(.58,.61,.64)*vColor.rgb*(.78+.73*grain);
    diffuseColor.rgb = mix(alloy,vec3(.132,.058,.022),oxide*.8);
    roughnessFactor = mix(.175+.19*(.49-grain),.65,oxide);
    metalnessFactor *= 1.-oxide*.91;
  `,
  iron:
    steel +
    `
    vec3 gunmetal = vec3(.19,.21,.23)*(.66+grain)*sqrt(saturate(vColor.rgb));
    diffuseColor.rgb = mix(gunmetal,vec3(.075,.034,.014),oxide);
    roughnessFactor = mix(.31+.19*(.38-grain),.74,oxide);
    metalnessFactor *= 1.-oxide;
  `,
  patina: `
    float intact = 1.-smoothstep(.48,.79,texelRoughness.g);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.36,.34,.31),intact*.74);
    roughnessFactor = mix(.77,.27,intact);
    metalnessFactor *= intact;
  `,
  enamel: `
    roughnessFactor = .29 + .32 * (.46 - sampledDiffuseColor.g);
  `,
  grip: '',
  deck: '',
  tin: '',
}

export function shadeMetal(shader, key) {
  if (!Object.hasOwn(finishes, key)) return
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <envmap_physical_pars_fragment>', hallIBL)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + finishes[key])
}
