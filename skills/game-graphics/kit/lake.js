// A lake with a camp fire, made without a single picture file: every surface comes from noise.js. Also shows mirror.js, fire.js, particles.js, colour grades and photographed skies.
import * as THREE from 'three';
import { Look, TIMES, GRADES } from './look.js'; import { Governor } from './smooth.js'; import { makeSurface, vary, noise2 } from './noise.js'; import { glassWater } from './mirror.js'; import { Fire } from './fire.js'; import { Particles } from './particles.js';
const query = new URLSearchParams(location.search), $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), SUNSET = { ...TIMES.sunset, sun: [-.45, .24, -.85] };
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 4000); document.body.prepend(renderer.domElement);
const look = new Look(renderer, scene, camera, { time: SUNSET, clouds: .5, haze: 3e-4, hazeHeight: 200, mist: .0012, mistHeight: 14, shadowReach: 32, wideReach: 160, tier: query.has('tier') ? +query.get('tier') : undefined });

// ---- surfaces: colour, normal and roughness from one height each
const std = (s, repeat, o = {}) => { for (const t of [s.map, s.normalMap, s.roughnessMap]) t.repeat.set(...repeat); return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, ...o }); };
const soil = vary(std(makeSurface({ size: 1024, seed: 3, scale: 9, layers: 8, strength: .022, colors: ['#29231a', '#5d523c', '#857a5e'], rough: [.98, .72], stones: 1500, stoneSize: .02 }), [70, 70], { vertexColors: true }), { size: 7, colour: .45, detail: 5 });
const rock = vary(std(makeSurface({ seed: 8, scale: 4, ridged: true, strength: .05, colors: ['#1f1d1a', '#4c4740', '#6e675c'], rough: [.95, .62] }), [3, 2]), { size: 1.6, colour: .4 });
const bark = vary(std(makeSurface({ seed: 5, scale: 3, stretch: [5, 1], ridged: true, strength: .06, colors: ['#1d1510', '#5b4634', '#7d6a55'], rough: [.98, .8] }), [2, 4]), { size: 1.2 });
const plank = vary(std(makeSurface({ seed: 11, scale: 2, stretch: [1, 14], strength: .012, colors: ['#5a4a38', '#94826a'], rough: [.9, .65] }), [1, 1]), { size: 1.1 });

// ---- the land: a shore on this side, wooded hills on the other
const land = (x, z) => { const shore = z - 4 + 2.5 * Math.sin(x / 9) + (noise2(x / 7, z / 7, 2) - .5) * 3, far = Math.max(0, Math.hypot(x * .8, z + 30) - 105); return clamp(shore * .16, -3, 1.4) + (noise2(x / 2.4, z / 2.4, 4) - .5) * .14 * clamp(shore, 0, 1) + clamp(shore - 9, 0, 40) * .09 + Math.min(far, 170) * (.07 + .30 * noise2(x / 75, z / 75, 6)) + clamp(far / 40, 0, 1) * (noise2(x / 19, z / 19, 7) * 7 + noise2(x / 8, z / 8, 8) * 2.4); };
const add = (g, m, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; scene.add(o); return o; };
{ const g = new THREE.PlaneGeometry(700, 700, 250, 250).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => { const t = v / 350; return 350 * (.12 * t + .88 * t ** 3); }, x = f(p.getX(i)), z = f(p.getZ(i)); p.setXYZ(i, x, land(x, z), z); g.attributes.uv.setXY(i, x / 200, z / 200); } g.computeVertexNormals(); const wet = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) wet.fill(.42 + .58 * clamp((p.getY(i) - .05) / .28, 0, 1), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(wet, 3)); add(g, soil, 0, 0, 0, false); } // darker where the water has been
const boulder = (seed, s, fine = 48) => { const g = new THREE.SphereGeometry(1, fine, fine * 2 / 3 | 0), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = noise2(v.x * 1.4 + v.y * .9 + 9, v.z * 1.4 - v.y * .7 + 9, seed) * .7 + noise2(v.x * 3.6 + v.z, v.y * 3.6 - v.z + 5, seed + 1) * .22; v.multiplyScalar((.62 + k * .75) * s); p.setXYZ(i, v.x, v.y * .72, v.z); } g.computeVertexNormals(); return g; };
[[-5.2, -1.5, 1.5], [-7.6, .6, 1.0], [-3.7, -3.4, .8], [7.5, -4.5, 1.3], [9.6, -1.0, 1.9], [5.9, 6.0, .7], [-9.5, -8.5, 1.7], [3.4, -13, .9]].forEach(([x, z, s], i) => { add(boulder(i * 3 + 1, s), rock, x, Math.max(land(x, z), -.5) + s * .2, z).rotation.y = i * 1.9; });
{ const g = new THREE.CylinderGeometry(.05, .30, 11, 14, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * .5) * .16); } g.computeVertexNormals(); const twig = new THREE.CylinderGeometry(.015, .07, 2.4, 7).translate(0, 1.2, 0); // bare trees
  for (const [x, z, a] of [[-10, 5, .3], [-12.5, 1.5, 2], [11.5, 4, 1], [13.5, -1, 3.4], [-15, 7, 4], [16, 5.5, 5]]) { const t = add(g, bark, x, land(x, z) + 5.2, z); t.rotation.y = a; for (let i = 0; i < 16; i++) { const b = new THREE.Mesh(twig, bark); b.position.y = -1.5 + i * .4; b.rotation.set(0, i * 2.4, .75 + (i % 3) * .2, 'YXZ'); b.scale.setScalar(1.15 - i * .05); b.castShadow = b.receiveShadow = true; t.add(b); } } }
{ const u = (g, k) => { for (let i = 0, a = g.attributes.uv; i < a.count; i++) a.setXY(i, a.getX(i) + k * .37, a.getY(i) * .25 + k * .21); return g; }; for (let i = 0; i < 34; i++) add(u(new THREE.BoxGeometry(1.7, .06, .24), i), plank, 2.4 + Math.sin(i * 7) * .02, .5, 3.5 - i * .27); for (let i = 0; i < 5; i++) for (const e of [-.8, .8]) add(u(new THREE.CylinderGeometry(.075, .085, 2.8, 10), i), bark, 2.4 + e, -.45, 3 - i * 2.05); }

// loose pebbles and dry grass, near the path only: a few draw calls for all of them, and on a layer that the mirror skips
const random = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s), s ^= s + Math.imul(s ^ s >>> 7, 61 | s), (s ^ s >>> 14) >>> 0) / 2 ** 32), rnd = random(12), at = new THREE.Object3D(), tint = new THREE.Color();
const scatter = (g, m, n, place) => { const o = new THREE.InstancedMesh(g, m, n); let k = 0; for (let tries = 0; k < n && tries < n * 30; tries++) { const x = (rnd() - .5) * 26, z = 1.5 + rnd() * 11; if (Math.hypot(x + 1.6, z - 5.2) < 1.05 || !place(x, z, land(x, z))) continue; at.updateMatrix(); o.setMatrixAt(k, at.matrix); o.setColorAt(k++, tint); } o.count = k; o.castShadow = o.receiveShadow = true; o.layers.set(1); scene.add(o); return o; };
for (let i = 0; i < 3; i++) scatter(boulder(i + 60, 1, 9), rock, 260, (x, z, y) => { if (y < -.1 || rnd() < clamp(y - .35, 0, .85)) return false; const s = .022 + .11 * rnd() ** 4; at.position.set(x, y + s * .15, z); at.rotation.set(rnd() * .5, rnd() * 6.283, rnd() * .5); at.scale.set(s * (1 + rnd() * .6), s * .8, s); tint.setScalar(1.3 + rnd() * 1.6); return true; });
{ const p = [], n = [], c = [], r = random(4); for (let b = 0; b < 11; b++) { const a = r() * 6.283, d = r() * .05, h = .11 + r() * .19, lean = .03 + r() * .13, w = .0035 + r() * .0025, C = Math.cos(a), S = Math.sin(a), q = t => [C * (d + lean * t * t), h * t, S * (d + lean * t * t)], e = (t, s) => { const [x, y, z] = q(t), k = w * (1 - t * .55) * s; return [x - S * k, y, z + C * k]; }, put = (...v) => { for (const [t, s] of v) { p.push(...(t === 1 ? q(1) : e(t, s))); n.push(C * .35, 1, S * .35); const k = .3 + .7 * t; c.push(k, k, k); } }; put([0, -1], [0, 1], [.55, 1], [0, -1], [.55, 1], [.55, -1], [.55, -1], [.55, 1], [1, 0]); }
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); const straw = new THREE.MeshStandardMaterial({ color: '#8f8450', roughness: .8, vertexColors: true, side: THREE.DoubleSide });
  scatter(g, straw, 1500, (x, z, y) => { if (y < .3 || noise2(x / 1.7, z / 1.7, 15) + rnd() * .35 < .68) return false; at.position.set(x, y - .01, z); at.rotation.set(0, rnd() * 6.283, 0); at.scale.setScalar(.6 + rnd() * .9); tint.set(rnd() < .4 ? '#b9c57a' : '#ffffff').multiplyScalar(.7 + rnd() * .5); return true; }); look.apply(scene.children.at(-1), { scatter: [.30, .32, .10] }); }

// ---- water: as still as glass
const water = add(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), undefined, 0, 0, 0, false), mirror = glassWater(look, water); camera.layers.enable(1); mirror.skip(1);

// ---- the fire
const FIRE = new THREE.Vector3(-1.6, land(-1.6, 5.2) + .04, 5.2), fire = new Fire(look, { position: FIRE.toArray(), detail: 130 }); fire.flames.layers.set(1);
for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; add(boulder(i + 40, .17, 18), rock, FIRE.x + Math.cos(a) * .72, FIRE.y - .02, FIRE.z + Math.sin(a) * .72); }
let air; const setAir = k => { air?.dispose(); air = k === 'clear' ? null : new Particles(look, k); };
look.apply(scene);

// ---- choices
const fill = (id, names, value, change) => { const e = $(id); for (const n of names) e.add(new Option(n[0].toUpperCase() + n.slice(1), n)); e.value = names.includes(value) ? value : names[0]; e.onchange = () => change(e.value); change(e.value); };
fill('time', Object.keys(TIMES), query.get('time'), k => look.setTime(k === 'sunset' ? SUNSET : k)); fill('air', ['dust', 'snow', 'rain', 'clear'], query.get('air'), setAir); fill('grade', Object.keys(GRADES), query.get('grade'), k => look.setGrade(k)); $('mirror').onchange = e => { mirror.minTier = e.target.checked ? 0 : 9; }; $('sound').onchange = e => fire.sound(e.target.checked);
const openSky = async url => { const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js'); look.setSkyPhoto(await new HDRLoader().loadAsync(url)); }; $('hdr').onchange = async e => { const f = e.target.files[0]; if (!f) return; const url = URL.createObjectURL(f); try { await openSky(url); } catch (x) { $('s').textContent = 'That file could not be read as a .hdr sky.'; hold = 240; console.warn(x); } finally { URL.revokeObjectURL(url); } };
if (query.has('hdr')) await openSky(query.get('hdr'));

const governor = new Governor(look); let yaw = -.12, pitch = -.06, last = 0, clock = 0, hold = 0; const fit = () => look.resize(innerWidth, innerHeight); addEventListener('resize', fit); fit();
let drag; const c = renderer.domElement; c.onpointerdown = e => { drag = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (!drag) return; yaw += (e.clientX - drag[0]) * .004; pitch = clamp(pitch + (e.clientY - drag[1]) * .004, -1, 1); drag = [e.clientX, e.clientY]; }; c.onpointerup = () => drag = null;
const frame = dt => {
  clock += dt; const x = Math.sin(clock * .05) * 1.5; camera.position.set(x, land(x, 11.5) + 1.6, 11.5); camera.rotation.set(pitch, yaw, 0, 'YXZ');
  fire.update(dt);
  air?.update(dt); look.render(dt);
};
window.__game = { renderer, scene, camera, look, mirror, water, fire, frame, set yaw(v) { yaw = v; }, set pitch(v) { pitch = v; } }; // measure.mjs uses this
if (!query.has('manual')) renderer.setAnimationLoop(t => { const dt = Math.min(.1, (t - last) / 1000 || .016); last = t; frame(dt); governor.tick(dt); if (hold) hold--; else if (governor.frames % 30 === 0) $('s').textContent = `${Math.round(1 / governor.slow)} fps · sharpness ${Math.round(look.scale * 100)}%`; });
