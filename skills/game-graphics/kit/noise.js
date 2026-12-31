// Procedural noise: patterns made by maths instead of picture files. Use it to break up repeats and to make surfaces without textures.
//   const bark = makeSurface({ colors: ['#2b2019', '#6d5540'], stretch: [4, 1], ridged: true });
//   const m = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughnessMap: bark.roughnessMap });
//   vary(m); look.apply(mesh);          // vary() goes before look.apply()
import * as THREE from 'three';

// For your own shaders: value noise 0-1, layered noise 0-1, and cells (distance to the nearest point), all in 3D so they work on any shape.
export const NOISE = /* glsl */`
float flHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float flNoise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
  return mix(mix(mix(flHash(i), flHash(i + e.yxx), f.x), mix(flHash(i + e.xyx), flHash(i + e.yyx), f.x), f.y), mix(mix(flHash(i + e.xxy), flHash(i + e.yxy), f.x), mix(flHash(i + e.xyy), flHash(i + 1.), f.x), f.y), f.z); }
float flLayers(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * flNoise(p); p = p.yzx * 2.03 + 17.; a *= .5; } return s / .9375; }
float flCells(vec3 p) { vec3 i = floor(p), f = p - i; float d = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), q = i + o, r = o + vec3(flHash(q), flHash(q + 19.7), flHash(q + 41.3)) - f; d = min(d, dot(r, r)); } return sqrt(d); }`;

// The same idea on the processor, for land shapes and textures. period: repeats after this many steps, so a texture tiles without a seam.
export function noise2(x, y, seed = 0, periodX = 0, periodY = periodX) {
  const wrap = (v, p) => p ? ((v % p) + p) % p : v, h = (a, b) => { let n = Math.imul(wrap(a, periodX), 374761393) + Math.imul(wrap(b, periodY), 668265263) + Math.imul(seed, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1103515245); n = Math.imul(n ^ n >>> 16, 1597334677); return ((n ^ n >>> 15) >>> 0) / 4294967296; };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t;
}

const texture = (data, size, colour) => { const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };

// A normal map from heights (size x size numbers, row 0 at v = 0). strength: height of a 0-1 step, as a share of the tile's width. Green points up, as three.js expects.
export function normalFromHeight(H, size, strength = .02) {
  const out = new Uint8Array(size * size * 4), k = strength * size / 2;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const at = (a, b) => H[((b + size) % size) * size + (a + size) % size], x = (at(i - 1, j) - at(i + 1, j)) * k, y = (at(i, j - 1) - at(i, j + 1)) * k, l = Math.hypot(x, y, 1), o = (j * size + i) * 4;
    out[o] = (x / l * .5 + .5) * 255 + .5; out[o + 1] = (y / l * .5 + .5) * 255 + .5; out[o + 2] = (1 / l * .5 + .5) * 255 + .5; out[o + 3] = 255;
  }
  return texture(out, size);
}

// A tiling surface with no files: colour, normal and roughness that belong together, because all three come from one height.
// scale: large shapes across one tile. stretch: [2, 1] squeezes it sideways, for bark or brushed metal. ridged: sharp creases, for rock and bark.
// stones: how many are pressed into the surface, for gravel, a shore or a forest path. stoneSize: the largest, as a share of the tile's width.
// colors: from the low parts to the high parts. rough: roughness of the low parts and of the high parts.
export function makeSurface({ size = 512, seed = 1, scale = 5, stretch = [1, 1], layers = 7, ridged = false, strength = .035, colors = ['#4b4640', '#9a9184'], rough = [.95, .6], stones = 0, stoneSize = .03 } = {}) {
  const H = new Float32Array(size * size); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let s = 0, a = 1, f = scale; for (let o = 0; o < layers; o++) { const px = Math.max(1, Math.round(f * stretch[0])), py = Math.max(1, Math.round(f * stretch[1])); if (Math.max(px, py) > size / 2) break; let n = noise2(i / size * px, j / size * py, seed + o * 31, px, py); if (ridged) n = 1 - Math.abs(n * 2 - 1); s += n * a; a *= .52; f *= 2; }
    H[j * size + i] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
  }
  const tone = new Float32Array(H.length).fill(1), span = hi - lo || 1; hi = lo + span * (stones ? 1.35 : 1);
  for (let s = 0; s < stones; s++) { // each one a flattened, slightly crooked dome that sits on the ground under it
    const pick = k => { const n = Math.sin(s * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); }, R = size * stoneSize * (.22 + .78 * pick(3) ** 3), cx = Math.floor(pick(1) * size), cy = Math.floor(pick(2) * size), turn = pick(4) * 6.283, long = .65 + pick(5) * .35, C = Math.cos(turn), S = Math.sin(turn), shade = .55 + pick(6) * .6, bent = pick(7) * 6.283, w = Math.ceil(R) + 1, base = H[cy * size + cx], high = span * .35 * Math.min(1, R / (size * stoneSize) + .35);
    for (let j = -w; j <= w; j++) for (let i = -w; i <= w; i++) { const x = (i * C + j * S) / R, y = (j * C - i * S) / (R * long); let d = Math.hypot(x, y) ; if (d >= 1.2) continue; const a = Math.atan2(y, x); d *= 1 + .09 * Math.sin(a * 2 + bent) + .07 * Math.sin(a * 3 + bent * 2); if (d >= 1) continue; const o = ((cy + j + size) % size) * size + (cx + i + size) % size, h = base + high * Math.sqrt(1 - d * d); if (h > H[o]) { H[o] = h; tone[o] = shade * (.75 + .25 * Math.sqrt(1 - d * d)); } }
  }
  const c = colors.map(v => new THREE.Color(v).convertLinearToSRGB()), map = new Uint8Array(size * size * 4), orm = new Uint8Array(size * size * 4);
  for (let i = 0; i < H.length; i++) { const h = H[i] = Math.min(1, Math.max(0, (H[i] - lo) / (hi - lo || 1))), g = h * (c.length - 1), a = c[Math.floor(g)], b = c[Math.ceil(g)], k = g % 1, o = i * 4, m = 255 * tone[i], put = v => Math.min(255, v * m); map[o] = put(a.r + (b.r - a.r) * k); map[o + 1] = put(a.g + (b.g - a.g) * k); map[o + 2] = put(a.b + (b.b - a.b) * k); orm[o] = (.55 + .45 * Math.min(1, h * 2)) * 255; orm[o + 1] = (rough[0] + (rough[1] - rough[0]) * h) * 255; map[o + 3] = orm[o + 3] = 255; }
  const roughnessMap = texture(orm, size); return { map: texture(map, size, true), normalMap: normalFromHeight(H, size, strength), roughnessMap, aoMap: roughnessMap, height: H }; // red holds occlusion and green roughness, so one picture does both jobs
}

// Layered noise worked out once and shared, 8 steps across. Reading it costs a small part of what working it out for every pixel does.
let patches; const patchTexture = () => { if (patches) return patches; const n = 256, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let o = 0, a = .5, f = 8; o < 4; o++, a *= .5, f *= 2) s += a * noise2(i / n * f, j / n * f, 91 + o, f); d.fill(s / .9375 * 255, (j * n + i) * 4, (j * n + i) * 4 + 4); } return patches = texture(d, n); };

// Hides tiling: large and small patches of lighter, darker, rougher and smoother ground, fixed in the world. size: metres across the large patches.
// detail: draws the material's own maps again this many times smaller, near the camera only, so ground stays sharp at your feet. Try 5 to 9.
export function vary(material, { size = 6, colour = .35, rough = .25, detail = 0 } = {}) {
  if (material.userData.look) throw new Error('vary() must come before look.apply()');
  const before = material.onBeforeCompile, was = before ? before.toString() : ''; material.userData.key = (material.userData.key || '') + 'vary' + !!detail + was;
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r); sh.uniforms.uVary = { value: new THREE.Vector4(1 / size, colour, rough, detail) }; sh.uniforms.tVary = { value: patchTexture() };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uVary; uniform sampler2D tVary;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 flAt = (vLook.xz + vLook.y * vec2(.73, .41)) * uVary.x / 8.; float flPatch = texture2D(tVary, flAt).r * .65 + texture2D(tVary, flAt * 5.3 + .4).r * .35 - .5; diffuseColor.rgb *= max(0., 1. + flPatch * 2.6 * uVary.y);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + flPatch * 2.6 * uVary.z, .04, 1.);');
    if (detail) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float flNear = smoothstep(14., 3., length(vLook - cameraPosition));
      #ifdef USE_MAP
        vec2 flX = dFdx(vMapUv) * uVary.w, flY = dFdy(vMapUv) * uVary.w; if (flNear > 0.) { vec3 flFine = textureGrad(map, vMapUv * uVary.w + .37, flX, flY).rgb, flMean = textureLod(map, vMapUv, 12.).rgb; diffuseColor.rgb *= mix(vec3(1.), clamp(flFine / max(flMean, vec3(.004)), .35, 2.2), flNear * .75); }
      #endif`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec2 flNX = dFdx(vNormalMapUv) * uVary.w, flNY = dFdy(vNormalMapUv) * uVary.w; if (flNear > 0.) normal = normalize(normal + tbn * vec3((textureGrad(normalMap, vNormalMapUv * uVary.w + .37, flNX, flNY).xy * 2. - 1.) * flNear * .8, 0.));
      #endif`);
  };
  return material;
}
