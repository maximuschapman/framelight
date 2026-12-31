// Keeping it smooth: resolution that follows the frame time, and crowds of copies that only draw what can be seen.
import * as THREE from 'three';

// Call tick(dt) once a frame. Drops sharpness a little when frames run late, gives it back when there is room, and only then drops a quality tier.
// slack: how late frames may run before it acts. 1.29 lets 60 fps sink to 46; 1.05 holds it at 60 and gives up sharpness sooner.
export class Governor {
  constructor(look, { fps = 60, min = .82, every = 45, slack = 1.29 } = {}) { Object.assign(this, { slack, cap: 9, rest: 0, look, want: 1 / fps, min, every, slow: 1 / fps, frames: 0, before: 0, stuck: 0, hold: 0, late: false }); }
  tick(dt) {
    if (++this.frames < 40) return;                                  // loading and shader compiles say nothing about the game
    if (dt > .045 && !this.late) { this.late = true; return; } this.late = false; // one long frame is a hiccup, two are a trend
    this.slow += (dt - this.slow) * .04; if (this.frames % this.every) return; const L = this.look;
    if (this.rest > 0 && !--this.rest) this.cap = 9; // try the higher sharpness again after a while
    if (this.slow > this.want * this.slack) {
      if (this.before && this.slow > this.before * .93) { if (++this.stuck > 1) { this.stuck = 0; this.before = 0; if (L.tier && this.slow > this.want * 1.8) { L.setTier(L.tier - 1); return; } L.setScale(Math.max(L.scale, .9)); this.hold = 40; return; } } else this.stuck = 0; // fewer pixels did not help: the limit is elsewhere, so give the sharpness back, or on a very slow device drop a tier
      if (this.hold > 0) this.hold--; else if (L.scale > this.min + .001) { this.before = this.slow; this.cap = L.scale - .02; this.rest = 80; L.setScale(Math.max(this.min, L.scale - .06)); } else if (L.tier && this.slow > this.want * 1.8) { L.setTier(L.tier - 1); L.setScale(.9); this.before = 0; }
    } else if (this.slow < this.want * Math.min(1.07, this.slack - .01) && L.scale < 1 && L.scale + .05 < this.cap) { L.setScale(Math.min(1, L.scale + .05)); this.before = this.stuck = 0; }
  }
}

// Many copies of one thing. levels: [{ geometry, material, to }] from nearest to furthest; past the last `to` nothing is drawn.
// Copies outside the view are skipped, except close ones, whose shadows may still fall into it.
export class Crowd {
  constructor(scene, matrices, levels, { keep = 25, cast = true } = {}) {
    this.n = matrices.length; this.all = new Float32Array(this.n * 16); matrices.forEach((m, i) => m.toArray(this.all, i * 16)); this.keep = keep; this.sphere = new THREE.Sphere(); this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4();
    this.levels = levels.map(l => { const o = new THREE.InstancedMesh(l.geometry, l.material, this.n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; o.count = 0; o.matrixAutoUpdate = false; scene.add(o); l.geometry.computeBoundingSphere(); return { o, to: l.to, b: l.geometry.boundingSphere, sig: -1 }; });
  }
  update(camera, reach = 1) { // reach < 1 brings every distance in, for a lower quality tier
    camera.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const A = this.all, c = camera.position, pick = this.levels.map(() => []);
    for (let i = 0; i < this.n; i++) {
      const k = i * 16, d = Math.hypot(A[k + 12] - c.x, A[k + 13] - c.y, A[k + 14] - c.z), l = this.levels.findIndex(l => d < l.to * reach); if (l < 0) continue;
      if (d > this.keep) { const b = this.levels[l].b, s = Math.max(Math.hypot(A[k], A[k + 1], A[k + 2]), Math.hypot(A[k + 4], A[k + 5], A[k + 6])); this.sphere.center.set(A[k + 12] + b.center.x * s, A[k + 13] + b.center.y * s, A[k + 14] + b.center.z * s); this.sphere.radius = (b.radius + Math.hypot(b.center.x, b.center.z)) * s; if (!this.frustum.intersectsSphere(this.sphere)) continue; }
      pick[l].push(i);
    }
    this.levels.forEach((l, j) => { let sig = pick[j].length; for (const i of pick[j]) sig = (sig * 31 + i) | 0; if (sig === l.sig) return; l.sig = sig; const M = l.o.instanceMatrix; pick[j].forEach((i, k) => M.array.set(A.subarray(i * 16, i * 16 + 16), k * 16)); l.o.count = pick[j].length; l.o.visible = l.o.count > 0; M.clearUpdateRanges(); M.addUpdateRange(0, l.o.count * 16); M.needsUpdate = true; }); // unchanged picks upload nothing
  }
}

// Hundreds of lamps for the price of a few: a small pool of real lights moves to the lamps that matter most to the camera.
//   const lamps = new Lamps(scene, [{ position, color, power, reach }], 8);  each frame: lamps.update(camera);
// Lights fade in and out as they change hands, so nothing pops. Give the lamps themselves an emissive material.
export class Lamps {
  constructor(scene, spots, count = 8) { this.spots = spots; this.pool = Array.from({ length: Math.min(count, spots.length) }, () => { const light = new THREE.PointLight(0xffffff, 0, 20, 2); scene.add(light); return { light, spot: null, k: 0 }; }); this.v = new THREE.Vector3(); this.f = new THREE.Vector3(); }
  update(camera, dt = 1 / 60, jump = false) {
    camera.getWorldDirection(this.f); for (const s of this.spots) { this.v.copy(s.position).sub(camera.position); const l = this.v.length(); s.rank = l - .55 * this.v.dot(this.f); }
    const best = new Set([...this.spots].sort((a, b) => a.rank - b.rank).slice(0, this.pool.length)), held = new Set(this.pool.map(p => p.spot)), free = [...best].filter(s => !held.has(s));
    for (const p of this.pool) { const keep = best.has(p.spot); p.k = jump ? (keep ? 1 : 0) : Math.max(0, Math.min(1, p.k + (keep ? dt : -dt) * 3)); if (!keep && p.k === 0 && free.length) { const s = p.spot = free.shift(); p.light.position.copy(s.position); p.light.color.set(s.color ?? 0xffffff); p.light.distance = s.reach ?? 20; if (jump) p.k = 1; } p.light.intensity = p.spot ? p.k * (p.spot.power ?? 40) : 0; }
  }
}
