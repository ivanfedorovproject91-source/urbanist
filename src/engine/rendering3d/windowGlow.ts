/** Свечение окон 3D-моделей ночью: маска окон из текстуры, часть окон горит — как у остальных домов. */
import type * as THREE from 'three';
import { LIT, NIGHT } from './Atmosphere';

export function windowGlow(material: THREE.MeshLambertMaterial, floor: number, base: number): void {
  material.customProgramCacheKey = () => 'model-windows';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uNight: NIGHT, uLit: LIT, uFloor: { value: floor }, uBase: { value: base } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vO = modelMatrix[3].xyz; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vO; uniform float uNight; uniform float uLit; uniform float uFloor; uniform float uBase;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 wn = normalize(cross(dFdx(vW), dFdy(vW)));
      float along = abs(wn.x) > abs(wn.y) ? vW.y : vW.x;
      vec2 cell = vec2(floor(along / 3.0), floor((vW.z - vO.z - uBase) / uFloor)) + floor(vO.xy * 0.13);
      float rnd = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      totalEmissiveRadiance *= step(1.0 - uLit, rnd) * uNight * 1.4;`);
  };
}
