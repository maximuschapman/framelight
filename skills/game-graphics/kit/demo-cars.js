// The demo's cars. Corners are 16-bit numbers; uv holds roughness (below zero: painted) and mirror strength. The front faces +z.
import * as THREE from 'three';
export async function loadCars(url) {
  const raw = await (await fetch(url)).arrayBuffer(), hl = new Uint32Array(raw, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hl)));
  return head.map(h => {
    const q = new Int16Array(raw, 4 + hl + h.v, h.vertices * 11), part = (o, s, k) => { const a = new Float32Array(h.vertices * s); for (let i = 0; i < h.vertices; i++) for (let e = 0; e < s; e++) a[i * s + e] = q[i * 11 + o + e] / k; return new THREE.BufferAttribute(a, s); };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', part(0, 3, 4000)); g.setAttribute('normal', part(3, 3, 32767)); g.setAttribute('color', part(6, 3, 32767)); g.setAttribute('uv', part(9, 2, 32767)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, 4 + hl + h.i, h.indices), 1)); g.computeBoundingBox(); return g;
  });
}
export function carPaint(color) {
  const c = new THREE.Color(color), m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 0, clearcoat: 1, clearcoatRoughness: .04 }); m.defines.USE_UV = ''; m.userData.key = 'car';
  m.onBeforeCompile = sh => { sh.uniforms.uPaint = { value: c }; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPaint;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vUv.x < 0.) diffuseColor.rgb *= uPaint;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(.05, abs(vUv.x)) * (vUv.x < 0. ? 1.5 : 1.);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = vUv.x < 0. ? 1. : 0.;'); };
  return m;
}
