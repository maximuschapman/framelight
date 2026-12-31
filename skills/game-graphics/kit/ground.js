// Ground that holds up at your feet: stones pressed into the soil, grain close up, loose pebbles and grass. No picture files.
//   richGround(look, terrain, { water: 0 });                                        // in place of look.apply(terrain); keeps the colour the game gave it
//   pebbles(look, { heightAt, x: 0, z: 0, width: 26, depth: 11 }); grass(look, { heightAt, x: 0, z: 0, width: 26, depth: 11 });
import * as THREE from 'three';
import { makeSurface, vary, noise2 } from './noise.js';

export const SMALL = 30; // the layer for things too small to be missed in a mirror; glassWater() leaves it out
const random = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), (s ^ s >>> 14) >>> 0) / 2 ** 32);

// mesh: any ground that is mostly level. colors: low, middle, high; left out, they come from the mesh's own colour. tile: metres before the surface repeats. stones: 0 for a lawn or sand, 1500 for a shore or a path.
// water: height of the water, to darken the wet edge. That works per corner of the mesh, so it needs a mesh with steps of about half a metre there.
export function richGround(look, mesh, { colors, tile = 2.86, stones = 1500, water = null, wet = .33, seed = 3, size = 7, rough = [.98, .72] } = {}) {
  const old = [mesh.material].flat()[0], g = mesh.geometry, p = g.attributes.position, uv = new Float32Array(p.count * 2), v = new THREE.Vector3(); mesh.updateWorldMatrix(true, false);
  if (!colors) { const c = old?.color ?? new THREE.Color('#6b6248'); colors = [.35, .85, 1.35].map(k => '#' + new THREE.Color(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)).getHexString()); }
  const dark = water === null ? null : new Float32Array(p.count * 3), was = old?.vertexColors ? g.attributes.color : null; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); uv[i * 2] = v.x / tile; uv[i * 2 + 1] = v.z / tile; if (dark) { const k = .42 + .58 * Math.min(1, Math.max(0, (v.y - water - .05) / Math.max(.01, wet - .05))); for (let j = 0; j < 3; j++) dark[i * 3 + j] = k * (was ? was.getComponent(i, j) : 1); } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (dark) g.setAttribute('color', new THREE.BufferAttribute(dark, 3));
  const s = makeSurface({ size: 1024, seed, scale: 9, layers: 8, strength: .022, colors, rough, stones, stoneSize: .02 }); for (const t of [s.map, s.normalMap, s.roughnessMap]) t.anisotropy = 4;
  mesh.material = vary(new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, vertexColors: !!(dark || was) }), { size, colour: .45, detail: 5 }); mesh.receiveShadow = true; look.apply(mesh); return mesh.material;
}

// Copies of one small thing over a rectangle, in one draw call. heightAt(x, z): the ground there. likely(x, z, y): 0-1, how welcome it is at that spot; use it to keep paths, floors and water clear.
function scatter(look, geometry, material, { heightAt = () => 0, x = 0, z = 0, width = 20, depth = 20, count, seed = 12, likely = () => 1 }, put) {
  const o = new THREE.InstancedMesh(geometry, material, count), at = new THREE.Object3D(), tint = new THREE.Color(), rnd = random(seed); let k = 0;
  for (let tries = 0; k < count && tries < count * 30; tries++) { const X = x + (rnd() - .5) * width, Z = z + (rnd() - .5) * depth, Y = heightAt(X, Z); if (rnd() >= likely(X, Z, Y)) continue; put(at, tint, X, Y, Z, rnd); at.updateMatrix(); o.setMatrixAt(k, at.matrix); o.setColorAt(k++, tint); }
  o.count = k; o.computeBoundingSphere(); o.castShadow = o.receiveShadow = true; o.layers.set(SMALL); look.camera.layers.enable(SMALL); look.scene.add(o); return o;
}

export function pebbles(look, { count = 780, size = .13, material, color = '#6e675c', ...o } = {}) {
  const m = material ?? new THREE.MeshStandardMaterial({ color, roughness: .8 }), out = [];
  for (let s = 0; s < 3; s++) { const g = new THREE.SphereGeometry(1, 9, 6), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(.7 + .6 * noise2(v.x * 1.4 + v.y * .9 + 9, v.z * 1.4 - v.y * .7 + 9, s * 5 + 60)); p.setXYZ(i, v.x, v.y * .72, v.z); } g.computeVertexNormals();
    out.push(scatter(look, g, m, { ...o, count: Math.round(count / 3), seed: (o.seed ?? 12) + s }, (at, tint, X, Y, Z, r) => { const k = size * (.16 + .84 * r() ** 4); at.position.set(X, Y + k * .15, Z); at.rotation.set(r() * .5, r() * 6.283, r() * .5); at.scale.set(k * (1 + r() * .6), k * .8, k); tint.setScalar(1.3 + r() * 1.6); })); }
  look.apply(out[0]); return out;
}

export function grass(look, { count = 1500, height = .3, color = '#8f8450', fresh = '#b9c57a', ...o } = {}) {
  const p = [], n = [], c = [], r = random(4); // a tuft of thin blades, dark at the root
  for (let b = 0; b < 11; b++) { const a = r() * 6.283, d = r() * .05, h = height * (.37 + r() * .63), lean = height * (.1 + r() * .43), w = .0035 + r() * .0025, C = Math.cos(a), S = Math.sin(a), q = t => [C * (d + lean * t * t), h * t, S * (d + lean * t * t)], e = (t, s) => { const [x, y, z] = q(t), k = w * (1 - t * .55) * s; return [x - S * k, y, z + C * k]; };
    for (const [t, s] of [[0, -1], [0, 1], [.55, 1], [0, -1], [.55, 1], [.55, -1], [.55, -1], [.55, 1], [1, 0]]) { p.push(...(t === 1 ? q(1) : e(t, s))); n.push(C * .35, 1, S * .35); const k = .3 + .7 * t; c.push(k, k, k); } }
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  const likely = o.likely ?? (() => 1), m = scatter(look, g, new THREE.MeshStandardMaterial({ color, roughness: .8, vertexColors: true, side: THREE.DoubleSide }), { ...o, count, likely: (x, z, y) => Math.min(1, Math.max(0, noise2(x / 1.7, z / 1.7, 15) * 2.9 - .95)) * likely(x, z, y) }, (at, tint, X, Y, Z, r) => { at.position.set(X, Y - .01, Z); at.rotation.set(0, r() * 6.283, 0); at.scale.setScalar(.6 + r() * .9); tint.set(r() < .4 ? fresh : '#ffffff').multiplyScalar(.7 + r() * .5); });
  look.apply(m, { scatter: [.30, .32, .10] }); return m;
}
