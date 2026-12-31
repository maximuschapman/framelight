// A true mirror for one flat surface: a lake, ice, a polished floor. It draws the scene a second time from below, so it also shows what is off screen, which look.apply(o, { reflect: true }) cannot.
//   const mirror = new Mirror(look, lake);      // in place of look.apply(lake); lake is flat and faces up
// look.render() keeps it up to date. It costs up to another drawing of the scene: use one, and only where the player looks at it.
import * as THREE from 'three';
import { makeSurface } from './noise.js';
import { SMALL } from './ground.js';

// Calm water with a strong reflection that still reads as water: a cool tint, and soft ripples that wander over it in patches, with still water between them. For a flat mesh that faces up.
// breeze: 0 is glass, .35 a quiet evening, 1 a light wind. shine: how strong the reflection is. tint: what the water does to the colours in it.
export function glassWater(look, mesh, { color = '#06161a', tint = '#d3eef0', breeze = .35, ...o } = {}) {
  const m = mesh.material = new THREE.MeshStandardMaterial({ color, roughness: .03 }), wave = makeSurface({ size: 256, seed: 21, scale: 5, layers: 4, strength: .035 }), clock = { value: 0 }, wind = { value: breeze }; wave.map.dispose(); wave.roughnessMap.dispose(); m.userData.key = 'water';
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { tWave: { value: wave.normalMap }, uClock: clock, uWind: wind }); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tWave; uniform float uClock, uWind;').replace('#include <normal_fragment_maps>', `
    vec2 flW = vLook.xz; float flGust = .5 + .5 * sin(flW.x * .16 + 2. * sin(flW.y * .21 + uClock * .07) + uClock * .11); flGust = .16 + .84 * smoothstep(.35, .95, flGust);
    vec2 flR = texture2D(tWave, flW / vec2(5.2, 3.4) + uClock * vec2(.016, .024)).xy + texture2D(tWave, flW.yx / vec2(6.1, 9.7) - uClock * vec2(.013, .009)).yx - 1.;
    normal = normalize(mat3(viewMatrix) * vec3(-flR.x * uWind * flGust * .2, 1., -flR.y * uWind * flGust * .2));`); };
  const mirror = new Mirror(look, mesh, { shine: .8, size: .6, minTier: 0, tint, ...o }); mirror.clock = clock; mirror.wind = wind; mirror.skip(SMALL); return mirror; // mirror.wind.value changes the breeze later
}

export class Mirror {
  // It is drawn first, so what lies hidden under the water costs nothing.
  // normal: which way the surface faces. size: sharpness against the main picture. depth: metres to what is mirrored, sets how far ripples bend it. minTier: below this quality tier only the sky is mirrored. shine: 0 mirrors as real water does, weakly when you look straight down; 1 is a perfect mirror from every side.
  constructor(look, mesh, { normal = [0, 1, 0], size = .5, depth = 12, minTier = 1, shine = 0, tint = '#ffffff' } = {}) {
    Object.assign(this, { look, mesh, size, minTier }); this.n = new THREE.Vector3(...normal).normalize(); this.p = new THREE.Vector3(); this.cam = new THREE.PerspectiveCamera(); this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.plane = new THREE.Plane(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.q = new THREE.Vector4();
    this.uniforms = { tMirror: { value: null }, uMirrorVP: { value: new THREE.Matrix4() }, uMirrorN: { value: this.n }, uMirrorTint: { value: new THREE.Color(tint) }, uMirror: { value: new THREE.Vector4(0, 1, depth, shine) } }; // x on, y blur in pixels for full roughness, z depth, w shine
    mesh.renderOrder = -1; look.mirrors.push(this); look.apply(mesh, { mirror: this });
  }
  render(dt = 0) {
    if (this.clock) this.clock.value += dt;
    const { look, cam, n, p, a, b, q, uniforms: u } = this, eye = look.camera, r = look.renderer, on = u.uMirror.value; on.x = 0; if (look.tier < this.minTier || !this.mesh.visible) return;
    this.mesh.updateWorldMatrix(true, false); p.setFromMatrixPosition(this.mesh.matrixWorld); const high = a.copy(eye.position).sub(p).dot(n); if (high <= 0) return;
    if (!this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)).intersectsObject(this.mesh)) return;
    const w = Math.max(2, Math.round(look.w * this.size)), h = Math.max(2, Math.round(look.h * this.size));
    if (this.target?.width !== w || this.target.height !== h) { this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 2 }); u.tMirror.value = this.target.texture; }
    // the eye, its aim and its up, all turned over in the surface
    cam.position.copy(eye.position).addScaledVector(n, -2 * high); eye.getWorldDirection(b).reflect(n); cam.up.set(0, 1, 0).applyQuaternion(eye.quaternion).reflect(n); cam.lookAt(a.copy(cam.position).add(b)); cam.layers.mask = eye.layers.mask & ~(this.skipped || 0); cam.near = eye.near; cam.far = eye.far; cam.projectionMatrix.copy(eye.projectionMatrix); cam.updateMatrixWorld();
    u.uMirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); on.y = .25 * h * eye.projectionMatrix.elements[5];
    // cut away everything under the surface (Lengyel's oblique near plane)
    const e = cam.projectionMatrix.elements, c = this.plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(cam.matrixWorldInverse); q.set((Math.sign(c.normal.x) + e[8]) / e[0], (Math.sign(c.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); const k = 2 / (c.normal.x * q.x + c.normal.y * q.y + c.normal.z * q.z + c.constant * q.w); e[2] = c.normal.x * k; e[6] = c.normal.y * k; e[10] = c.normal.z * k + 1; e[14] = c.constant * k; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const auto = r.shadowMap.autoUpdate, frame = look.uniforms.uFrame.value, was = frame.y; r.shadowMap.autoUpdate = false; frame.y = 0; this.mesh.visible = false; // last frame's shadows will do, and no reflections inside the reflection
    try { r.setRenderTarget(this.target); r.render(look.scene, cam); } finally { r.shadowMap.autoUpdate = auto; frame.y = was; this.mesh.visible = true; } on.x = 1;
  }
  // Leave out a layer of small things that nobody would miss in the water.
  skip(layer) { this.skipped = (this.skipped || 0) | 1 << layer; }
  dispose() { this.target?.dispose(); this.look.mirrors.splice(this.look.mirrors.indexOf(this), 1); this.uniforms.uMirror.value.x = 0; }
}
