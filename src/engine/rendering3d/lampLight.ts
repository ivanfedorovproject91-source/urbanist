/** Свет фонарей на людях и машинах: 16 ближайших ламп, без настоящих источников света (дёшево). */
import * as THREE from 'three';
import { street } from '@/modules/traffic/shared';

const lamps = Array.from({ length: 16 }, () => new THREE.Vector4());
const night = { value: 0 };
let next = 0;

export function updateLampLight(focus: { x: number; y: number }, dark: boolean): void {
  night.value = dark ? 1 : 0;
  if (!dark || performance.now() < next) return;
  next = performance.now() + 700;
  const near = street.lamps.filter((l) => l.r > 3 && Math.abs(l.x - focus.x) < 160 && Math.abs(l.y - focus.y) < 160)
    .sort((a, b) => Math.hypot(a.x - focus.x, a.y - focus.y) - Math.hypot(b.x - focus.x, b.y - focus.y));
  lamps.forEach((v, i) => { const l = near[i]; if (l) v.set(l.x, l.y, l.z, l.r * 1.5); else v.set(0, 0, 0, 0); });
}

/** Материал без сезонной «побелки» города, но освещаемый фонарями. */
export function lampLit<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = { value: lamps };
    shader.uniforms.uDark = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLampPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 lw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lw = instanceMatrix * lw;
        #endif
        vLampPos = (modelMatrix * lw).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLampPos; uniform vec4 uLamps[16]; uniform float uDark;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uDark > 0.5) {
          float lit = 0.0;
          for (int i = 0; i < 16; i++) {
            if (uLamps[i].w <= 0.0) continue;
            float d = length(vLampPos.xy - uLamps[i].xy) / uLamps[i].w;
            lit += max(0.0, 1.0 - d * d);
          }
          gl_FragColor.rgb += diffuseColor.rgb * vec3(1.0, 0.82, 0.55) * min(lit, 1.1) * 0.75;
        }`);
  };
  material.customProgramCacheKey = () => 'urbanist-lamplit';
  return material;
}
