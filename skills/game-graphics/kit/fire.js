// An abstract camp fire: smooth, folding flames, twigs that glow from inside, and a crackle that throws sparks. For stylised games, menus and calm scenes.
//   const fire = new Fire(look, { position: [0, 0, 0], size: 1 });
//   each frame: fire.update(dt);
//   button.onclick = () => fire.sound(true);     // crackling to hear as well; browsers only allow it after a tap
import * as THREE from 'three';
import { AIR } from './shaders.js';
import { NOISE, noise2 } from './noise.js';
import { Particles } from './particles.js';

const VS = NOISE + /* glsl */`
uniform float uTime, uPop; varying vec3 vP, vN; varying float vH, vHeat;
// Where a point of the tongue is: a drop drawn to a tip, folded by noise that climbs, and bent more the higher it is.
vec3 shape(float a, float h, float id) {
  float t = uTime * 1.25 + id * 13., r = pow(h + .02, .42) * pow(1. - h, 1.15) * .37 + .012 * (1. - h); vec3 q = vec3(cos(a), sin(a), 0.);
  float fold = flNoise(vec3(q.xy * 1.5, h * 3.2 - t * 1.9) + id * 7.), fine = flNoise(vec3(q.xy * 3.6, h * 9. - t * 4.2) + id * 3.);
  r *= .52 + fold * .85 + (fine - .5) * .42 * h; a += h * 2.2 * (flNoise(vec3(t * .5, h * 1.6, id)) - .35);
  vec2 bend = vec2(flNoise(vec3(h * 2. - t * 1.5, id * 5., 1.)), flNoise(vec3(h * 2. - t * 1.5, id * 5., 9.))) - .5;
  return vec3(cos(a) * r, h * (.82 + .36 * flNoise(vec3(t * 1.6, id * 9., 4.)) + uPop * .16 * h), sin(a) * r) + vec3(bend.x, 0., bend.y) * h * h * .75;
}
void main() {
  float a = position.x * 6.2831853, h = position.y, id = float(gl_InstanceID) * .618; vec3 p = shape(a, h, id), u = shape(a + .05, h, id) - p, v = shape(a, min(h + .012, 1.), id) - p;
  mat3 m = mat3(modelMatrix) * mat3(instanceMatrix); vN = normalize(m * cross(v, u) + vec3(0., 1e-6, 0.)); vH = h; vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vP = w.xyz; vHeat = id; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FS = AIR + NOISE + /* glsl */`
uniform vec3 uA, uB, uC; uniform float uGlowing, uTime, uPop, uSize; varying vec3 vP, vN; varying float vH, vHeat;
void main() {
  vec3 V = normalize(cameraPosition - vP); float face = abs(dot(normalize(vN), V)), t = uTime; vec3 q = vP / uSize * vec3(7., 3.2, 7.) - vec3(0., t * 3.4, 0.);
  float vein = 1. - abs(flLayers(q + vHeat * 5.) * 2. - 1.), heat = clamp(face * .75 + vein * .45 - vH * .95 + .18 + uPop * .15, 0., 1.); // hot where it is thick, cooler at the rims and tips
  if (vH > .55 && flNoise(q * 1.7 + 3.) < (vH - .55) * 1.25) discard; // the tips tear off
  vec3 c = mix(uC * .55, uB, smoothstep(.02, .42, heat)); c = mix(c, uA, smoothstep(.36, .86, heat));
  gl_FragColor = vec4(haze(c * uGlowing * (.32 + 1.5 * heat * heat), vP, cameraPosition), 1.);
}`;

export class Fire {
  // colors: [hot, middle, cool]. detail: steps round and up each flame; 130 makes about 270,000 triangles, 40 is plenty from a distance. Tiers 0 and 1 draw every second step. crackle: bursts a second.
  constructor(look, { position = [0, 0, 0], size = 1, colors = ['#ffb93a', '#ff5a0c', '#c4101c'], glow = 3, light = 40, twigs = 7, wood = '#1c1411', detail = 64, crackle = 2.6, sparks = 500 } = {}) {
    Object.assign(this, { time: 0, light, size, rate: crackle, pop: 0, next: .3, due: 0 }); const g = this.group = new THREE.Group(); g.position.set(...position); g.scale.setScalar(size); look.scene.add(g); this.at = new THREE.Vector3(...position); this.at.y += .22 * size;
    const flames = [[0, 0, 1.3, 1.15], [.13, .05, .95, .9], [-.12, .08, .88, .9], [.03, -.14, 1.02, .9], [-.11, -.10, .70, .8], [.11, .15, .62, .75], [-.03, .17, .50, .7], [.17, -.09, .55, .7]], geo = new THREE.PlaneGeometry(1, 1, detail += detail % 2, detail).translate(.5, .5, 0), v = value => ({ value }), c = colors.map(x => new THREE.Color(x));
    this.uniforms = { ...look.uniforms, uTime: v(0), uPop: v(0), uSize: v(size), uA: v(c[0]), uB: v(c[1]), uC: v(c[2]), uGlowing: v(glow) };
    this.flames = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide }), flames.length); this.flames.frustumCulled = false; this.look = look;
    { const c = [], w = detail + 1; for (let j = 0; j < detail; j += 2) for (let i = 0; i < detail; i += 2) { const a = j * w + i, b = a + 2 * w; c.push(a, b, a + 2, b, b + 2, a + 2); } this.fine = geo.index; this.coarse = new THREE.Uint32BufferAttribute(c, 1); } // every second point, for tiers 0 and 1
    const m = new THREE.Object3D(); flames.forEach(([x, z, h, w], i) => { m.position.set(x, .05, z); m.rotation.set(z * .7, 0, -x * .7); m.scale.set(w, h, w); m.updateMatrix(); this.flames.setMatrixAt(i, m.matrix); }); g.add(this.flames);
    // twisted twigs that lean on each other; embers glow in their cracks where the fire is
    const stick = new THREE.CylinderGeometry(.026, .052, 1.05, 40, 70), p = stick.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x) + y * 2.4, k = 1 + .22 * Math.sin(a * 3) + .5 * (noise2(Math.cos(a) * 2 + 9, y * 9 + Math.sin(a) * 2, 3) - .5); p.setXYZ(i, x * k + Math.sin(y * 5) * .022, y, z * k + Math.cos(y * 4) * .018); } stick.computeVertexNormals();
    const bark = new THREE.MeshStandardMaterial({ color: wood, roughness: .55 }); bark.userData.key = 'ember'; bark.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uEmber: { value: new THREE.Vector4(...this.at.toArray(), size) }, uTime: this.uniforms.uTime, uPop: this.uniforms.uPop, uB: this.uniforms.uB });
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uEmber; uniform float uTime, uPop; uniform vec3 uB;' + NOISE).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float flHot = smoothstep(.52, .12, length(vLook - uEmber.xyz) / uEmber.w), flCrack = smoothstep(.10, .0, abs(flLayers(vLook / uEmber.w * 21.) - .5)); totalEmissiveRadiance += uB * flHot * (flCrack * 9. + flHot * .9) * (.55 + .7 * flNoise(vec3(vLook * 5. + uTime * .9)) + uPop);`); };
    const wood_ = this.twigs = new THREE.InstancedMesh(stick, bark, twigs); for (let i = 0; i < twigs; i++) { const a = i / twigs * 6.2832 + (i % 2) * .22; m.rotation.set(0, -a, .92 + (i % 3) * .09, 'YXZ'); m.position.set(Math.cos(a) * .36, .28, Math.sin(a) * .36); m.scale.set(1, .85 + (i * .37 % 1) * .3, 1); m.updateMatrix(); wood_.setMatrixAt(i, m.matrix); } wood_.castShadow = wood_.receiveShadow = true; g.add(wood_);
    this.lamp = new THREE.PointLight(c[0].clone().lerp(c[1], .55), light, 18 * size, 2); this.lamp.position.y = .7; g.add(this.lamp); look.apply(g); this.sparks = new Particles(look, 'sparks', { count: sparks, size: .013 * size, glow: 34, life: 1.5, sway: .22 * size });
  }
  // One crack: a flash, a jolt through the flames and a spray of sparks. strength 0-1. Call it yourself when something is thrown into the fire.
  crack(strength = Math.random() ** 2) { this.pop = Math.max(this.pop, .35 + strength * .65); const s = this.size, a = Math.random() * 6.283, out = .5 + strength * .9; this.sparks.emit(this.at, { count: 5 + strength * 45 | 0, radius: .10 * s, velocity: [Math.cos(a) * out * s, (1.9 + strength * 1.7) * s, Math.sin(a) * out * s], spread: (.45 + strength * .8) * s }); this.snap(strength); }
  update(dt) {
    const t = this.time += dt, index = this.look.tier < 2 ? this.coarse : this.fine; if (this.flames.geometry.index !== index) this.flames.geometry.setIndex(index); if (this.rate && (this.next -= dt) <= 0) { this.crack(); this.next = -Math.log(1 - Math.random()) / this.rate; } this.pop *= Math.exp(-dt * 9); for (this.due += dt * (this.rate ? 14 : 0); this.due >= 1; this.due--) this.sparks.emit(this.at, { count: 1, radius: .14 * this.size, velocity: [0, 1.7 * this.size, 0], spread: .4 * this.size });
    this.uniforms.uTime.value = t; this.uniforms.uPop.value = this.pop; this.lamp.intensity = this.light * (.9 + .10 * Math.sin(t * 5.1) + .08 * Math.sin(t * 8.7 + 1) + .05 * Math.sin(t * 23) + this.pop * .55); this.sparks.update(dt);
  }
  // The sound is made here too: soft rushing air, and a dry click for every crack.
  async sound(on = true, volume = .5) {
    if (!on) { await this.audio?.suspend(); return; } if (!this.audio) { const A = this.audio = new AudioContext(), n = A.sampleRate * 2, b = this.hiss = A.createBuffer(1, n, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.out = A.createGain(); this.out.connect(A.destination); const s = A.createBufferSource(), f = A.createBiquadFilter(), k = A.createGain(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 320; k.gain.value = .16; s.connect(f).connect(k).connect(this.out); s.start(); }
    this.out.gain.value = volume; await this.audio.resume();
  }
  snap(strength) { const A = this.audio; if (A?.state !== 'running') return; for (let i = 0, n = 1 + Math.random() * (1 + strength * 5) | 0; i < n; i++) { const t = A.currentTime + Math.random() * .12 * i, s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(), l = .006 + Math.random() * .03 * (.4 + strength); s.buffer = this.hiss; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 3800; f.Q.value = 1.4; g.gain.setValueAtTime((.35 + strength) * (.4 + Math.random() * .6), t); g.gain.exponentialRampToValueAtTime(.001, t + l); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 1.8, l + .02); } }
  dispose() { this.audio?.close(); this.sparks.dispose(); this.group.removeFromParent(); for (const o of [this.flames, this.twigs]) { o.geometry.dispose(); o.material.dispose(); o.dispose(); } this.lamp.dispose(); }
}
