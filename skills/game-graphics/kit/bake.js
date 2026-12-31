// Light for a height field, worked out once: soft sun, open sky (ambient occlusion) and light bounced off sunlit ground.
// Far cheaper than shadow maps for whole mountains, and it reaches as far as you can see.
// Run it in a loading screen, or offline and save the pixels as a picture.
import * as THREE from 'three';

// heights: Float32Array, n x n, row by row along z. size: world width. sun: direction towards the sun, as given to Look.
export function bakeHeightfield({ heights, n, size, sun, res = 256, softness = .035, bounce = .35 }) {
  const cell = size / (n - 1), dir = new THREE.Vector3(...sun).normalize(), flat = Math.hypot(dir.x, dir.z) || 1e-6, slope = dir.y / flat;
  const H = (x, z) => { x = Math.max(0, Math.min(n - 1.001, x / cell)); z = Math.max(0, Math.min(n - 1.001, z / cell)); const i = x | 0, j = z | 0, u = x - i, v = z - j, a = j * n + i; return (heights[a] * (1 - u) + heights[a + 1] * u) * (1 - v) + (heights[a + n] * (1 - u) + heights[a + n + 1] * u) * v; };
  const horizon = (x, z, h, dx, dz, grow) => { let top = 0, d = cell * .8; while (d < size) { const X = x + dx * d, Z = z + dz * d; if (X < 0 || Z < 0 || X > size || Z > size) break; top = Math.max(top, (H(X, Z) - h) / d); d *= grow; d += cell * .3; } return top; };
  const lit = new Float32Array(res * res), vis = new Float32Array(res * res), sky = new Float32Array(res * res), AZ = 12;
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = (i + .5) / res * size, z = (j + .5) / res * size, h = H(x, z) + .05, k = j * res + i;
    const angle = Math.atan(slope) - Math.atan(horizon(x, z, h, dir.x / flat, dir.z / flat, 1.04)), t = Math.max(0, Math.min(1, angle / softness * .5 + .5)); vis[k] = t * t * (3 - 2 * t);
    let open = 0; for (let a = 0; a < AZ; a++) { const s = horizon(x, z, h, Math.cos(a / AZ * 6.2832), Math.sin(a / AZ * 6.2832), 1.35); open += 1 / (1 + s * s); } sky[k] = open / AZ;
    const nx = H(x - cell, z) - H(x + cell, z), nz = H(x, z - cell) - H(x, z + cell), l = Math.hypot(nx, 2 * cell, nz); lit[k] = vis[k] * Math.max(0, (nx * dir.x + 2 * cell * dir.y + nz * dir.z) / l);
  }
  // sunlit ground lights the ground around it: three box blurs make a soft spread
  let a = lit; const R = Math.max(1, Math.round(res * .02)); for (let p = 0; p < 3; p++) for (const [dx, dz] of [[1, 0], [0, 1]]) { const b = new Float32Array(res * res); for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { let s = 0; for (let q = -R; q <= R; q++) s += a[Math.max(0, Math.min(res - 1, j + q * dz)) * res + Math.max(0, Math.min(res - 1, i + q * dx))]; b[j * res + i] = s / (2 * R + 1); } a = b; }
  const px = new Uint8Array(res * res * 4); for (let k = 0; k < res * res; k++) { px[k * 4] = vis[k] * 255; px[k * 4 + 1] = sky[k] * 255; px[k * 4 + 2] = Math.min(1, a[k] * (.25 + 1 - sky[k]) * bounce) * 255; px[k * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, res, res); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
