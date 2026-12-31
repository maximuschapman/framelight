// Framelight: one low warm sun, soft shadows, baked bounce light, HDR sky and haze, bloom, auto exposure, ACES and a short shutter, for any three.js scene.
//
//   const look = new Look(renderer, scene, camera, { sun: [.6, .28, .4] });
//   look.apply(scene);                  // after adding things: gives their materials the haze (and the baked light, if any)
//   look.resize(innerWidth, innerHeight);
//   look.render(dt, player.position);   // in place of renderer.render(scene, camera)
import * as THREE from 'three';
import * as GL from './shaders.js';

// full: temporal anti-aliasing, reflections, sun shafts, bounce light and a second, wide shadow map.
export const TIERS = [
  { name: 'low', dpr: 1, msaa: 0, shadow: 1024, ao: false },
  { name: 'medium', dpr: 1.5, msaa: 4, shadow: 2048, ao: true },
  { name: 'high', dpr: 1, msaa: 0, shadow: 2048, ao: true, full: true },
  { name: 'ultra', dpr: 2, msaa: 4, shadow: 4096, ao: true, full: true },
];
// Ready-made light for any setting. Pass a name to look.setTime(), or your own object with the same fields.
// sky tints the blue part of the sky and all shade, glow the part near the sun; exposure is [target brightness, least, most].
export const TIMES = {
  sunset: { sun: [.6, .28, .4], sunColor: 0xffc58a, sunPower: 9, sky: [1, 1, 1], glow: [1, 1, 1], exposure: [.4, .16, 1.15] },
  noon: { sun: [.35, .85, .3], sunColor: 0xfff0dc, sunPower: 11, sky: [.95, 1, 1.05], glow: [.38, .70, 1.45], exposure: [.4, .16, 1.15] },
  overcast: { sun: [.35, .8, .3], sunColor: 0xe6ecf5, sunPower: 1.1, sky: [1.25, 1.02, .78], glow: [.30, .54, 1.15], exposure: [.36, .16, 1.6] },
  night: { sun: [.4, .55, -.35], sunColor: 0x9db8ff, sunPower: .45, sky: [.030, .040, .062], glow: [.012, .026, .075], exposure: [.17, .2, 2.6] },
};
// A first guess only. Let Governor correct it from real frame times.
export function guessTier() { return matchMedia('(pointer: coarse)').matches ? 0 : (navigator.hardwareConcurrency || 4) >= 12 ? 3 : 2; }

const pass = (fragment, uniforms) => new THREE.ShaderMaterial({ vertexShader: GL.FULLSCREEN_VS, fragmentShader: 'precision highp float; varying vec2 v;\n' + fragment, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false });
const target = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const V2 = () => new THREE.Vector2(), M4 = () => new THREE.Matrix4();

export class Look {
  constructor(renderer, scene, camera, o = {}) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.tier = o.tier ?? guessTier(); this.scale = 1;
    this.shutter = o.shutter ?? 1 / 60; this.reach = o.shadowReach ?? 45; this.reset = true;
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(1);
    const white = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1); white.needsUpdate = true;
    this.uniforms = { uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() }, uSkyTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: new THREE.Color(1, 1, 1) }, uHaze: { value: new THREE.Vector4(o.haze ?? 1e-4, o.hazeHeight ?? 600, 0, o.clouds ?? 0) }, tBaked: { value: white }, uBaked: { value: new THREE.Vector4(1, 1, .5, .5) }, uPixel: { value: .001 }, tHistory: { value: null }, uPrevVP: { value: M4() }, uFrame: { value: V2() } };
    const s = this.sun = new THREE.DirectionalLight(o.sunColor ?? 0xffc58a, o.sunPower ?? 9); s.castShadow = true; s.shadow.bias = -.0004; s.shadow.normalBias = .04; s.shadow.radius = o.shadowSoftness ?? 3; scene.add(s, s.target);
    const w = this.wide = new THREE.DirectionalLight(0x000000, 0); w.shadow.bias = -.0012; w.shadow.normalBias = .25; w.shadow.radius = 1.5; w.shadow.autoUpdate = false; w.shadow.mapSize.set(2048, 2048); this.far = o.wideReach ?? 220; this.mist = new THREE.Vector4(o.mist ?? .0013, o.mistHeight ?? 30, 0, o.mistReach ?? 260); this.frame = 0;
    this.disc = { value: 1 }; this.sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { ...this.uniforms, uDisc: this.disc }, vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: GL.AIR + GL.CLOUDS + 'uniform float uDisc; varying vec3 d; void main() { vec3 n = normalize(d), c = n.y < 0. ? airColor(normalize(vec3(n.x, 0., n.z))) : skyColor(n); float mu = dot(n, uSunDir); c += vec3(1., .72, .42) * uGlow * uDisc * (90. * smoothstep(.99978, .9999, mu) + 5. * pow(max(mu, 0.), 900.)); c = clouds(c, n); gl_FragColor = vec4(c, 1.); }' }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 1e4; scene.add(this.sky);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.quad); this.flatCam = new THREE.Camera();
    this.down = pass(GL.BLOOM_DOWN, { t: null, px: V2(), first: 0 }); this.up = pass(GL.BLOOM_UP, { t: null, b: null, px: V2() });
    this.meter = pass(GL.EXPOSURE, { t: null, p: null, k: 1, range: new THREE.Vector3(.4, .16, 1.15) }); this.exposure = [target(1, 1), target(1, 1)];
    this.occlude = pass(GL.AO, { z: null, uIP: M4(), px: V2(), foc: 1 });
    this.finish = pass(GL.FINISH, { t: null, b: null, x: null, z: null, o: null, uRe: M4(), uIP: M4(), res: V2(), shutter: 0, time: 0, aoK: 0, bloomK: o.bloom ?? .075, gain: o.gain ?? 1.55, vignette: o.vignette ?? .42 });
    this.bounce = pass(GL.BOUNCE, { z: null, h: null, uIP: M4(), uRe: M4(), px: V2(), foc: 1, frame: 0, ok: 0 });
    this.shafts = pass(GL.SHAFTS, { z: null, s0: null, s1: null, tBaked: null, uIP: M4(), uCW: M4(), m0: M4(), m1: M4(), eye: new THREE.Vector3(), uSunDir: this.uniforms.uSunDir.value, uSunColor: this.uniforms.uSunColor.value, uBaked: this.uniforms.uBaked.value, uMist: this.mist, frame: 0 });
    this.resolve = pass(GL.RESOLVE, { t: null, z: null, o: null, s: null, h: null, uIP: M4(), uRe: M4(), res: V2(), k: 0 });
    this.lay = pass(GL.UPSCALE, { t: null, res: V2(), time: 0 });
    this.setTime(o.time ?? 'sunset', o); this.setTier(this.tier);
  }

  // A name from TIMES or an object like the ones there; `more` overrides single fields.
  setTime(time, more = {}) {
    const t = { ...TIMES.sunset, ...(typeof time === 'string' ? TIMES[time] : time) }; for (const k in t) if (more[k] !== undefined) t[k] = more[k];
    this.sun.color.set(t.sunColor); this.sun.intensity = t.sunPower; this.uniforms.uSkyTint.value.setRGB(...t.sky); this.uniforms.uGlow.value.setRGB(...t.glow); this.meter.uniforms.range.value.set(...t.exposure); this.reset = true; this.setSun(t.sun);
  }

  // Direction towards the sun. Rebuilds the ambient light from the sky, so call it when the time of day changes, not every frame.
  setSun(dir) {
    const u = this.uniforms; u.uSunDir.value.set(...dir).normalize(); u.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
    const gen = new THREE.PMREMGenerator(this.renderer), only = new THREE.Scene(); this.disc.value = 0; only.add(this.sky); const env = gen.fromScene(only, 0, .1, 10); this.scene.add(this.sky); this.disc.value = 1; // no disc: the sun light already covers it
    this.env?.dispose(); this.env = env; this.scene.environment = env.texture; gen.dispose();
  }

  // Light worked out ahead by bake.js: r sun, g open sky, b light bounced off the ground. origin = the corner with the lowest x and z.
  setBaked(texture, origin, size) { this.uniforms.tBaked.value = texture; this.uniforms.uBaked.value.set(1 / size, 1 / size, -origin.x / size, -origin.z / size); }

  // No height map, such as a street, a forest floor or a room? Say how much sky is open there (1 field, .4 street, .1 indoors) and how much light the walls pass on.
  setOpen(sky, bounce = .06) { const t = new THREE.DataTexture(new Uint8Array([255, sky * 255, bounce * 255, 255]), 1, 1); t.needsUpdate = true; this.uniforms.tBaked.value = t; }

  // Give materials the haze and the baked light. Safe to call again after adding objects. Pass { snow: true } for scattering and glitter, { scatter: [r, g, b] } for skin, leaves or wax, { reflect: true } for wet, polished or glassy things that should mirror the scene (top tiers).
  apply(root, { snow = false, reflect = false, scatter = snow ? [.10, .17, .34] : null } = {}) {
    root.traverse(o => { for (const m of [o.material].flat()) { if (!m || m.isShaderMaterial || m.userData.look) continue; m.userData.look = true; this.patch(m, snow, reflect, scatter); } });
  }
  patch(m, snow, reflect, scatter) {
    const shared = this.uniforms, before = m.onBeforeCompile; m.fog = false;
    m.onBeforeCompile = (sh, r) => {
      before?.call(m, sh, r); Object.assign(sh.uniforms, shared);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook;').replace('#include <fog_vertex>', 'vLook = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook; uniform sampler2D tBaked; uniform vec4 uBaked; uniform float uPixel;' + GL.AIR + (reflect ? GL.REFLECT : '') + (scatter ? (snow ? GL.SNOW : '') + '\n#ifndef SNOW_AMOUNT\n#define SNOW_AMOUNT 1.\n#endif\n' : ''))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec3 baked = texture2D(tBaked, vLook.xz * uBaked.xy + uBaked.zw).rgb;
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1 // past the sharp shadow map, fade over to the wide one
          { vec3 e = abs(vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w * 2. - 1.); float past = smoothstep(.86, .98, max(e.x, e.y)); if (past > 0.) { DirectionalLightShadow w = directionalLightShadows[1]; float sh = mix(1., getShadow(directionalShadowMap[1], w.shadowMapSize, w.shadowIntensity, w.shadowBias, w.shadowRadius, vDirectionalShadowCoord[1]), past); reflectedLight.directDiffuse *= sh; reflectedLight.directSpecular *= sh; } }
          #endif
          ${scatter ? `vec3 nW = normalize(transpose(mat3(viewMatrix)) * normal), vW = normalize(cameraPosition - vLook); float ndl = dot(nW, uSunDir); vec3 full = diffuseColor.rgb * uSunColor * RECIPROCAL_PI;
          float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / max(dot(full, vec3(1.)) * max(ndl, .02), 1e-4), 0., 1.);
          const vec3 S = vec3(${scatter.map(x => x.toFixed(3))}); // how far each colour travels under the surface
          reflectedLight.directDiffuse += SNOW_AMOUNT * full * (clamp((ndl + S) / (1. + S), 0., 1.) - max(ndl, 0.)) * mix(1., lit, step(.05, ndl));
          ${snow ? 'reflectedLight.directSpecular += SNOW_AMOUNT * uSunColor * lit * glitter(vLook, nW, vW, uPixel) * 2.2;' : ''}` : ''}
          reflectedLight.directDiffuse *= baked.r; reflectedLight.directSpecular *= baked.r;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * baked.g + diffuseColor.rgb * uSunColor * RECIPROCAL_PI * baked.b; reflectedLight.indirectSpecular *= baked.g;
          ${reflect ? `if (uFrame.y > .5 && material.roughness < .6) {
            mat3 toWorld = transpose(mat3(viewMatrix)); vec3 nR = toWorld * normal, vR = normalize(cameraPosition - vLook); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uFrame.x, vec2(.06711056, .00583715)))), j2 = fract(j * 57.31);
            vec3 rough3 = (vec3(j, j2, fract(j * 113.7)) - .5) * material.roughness * material.roughness * 1.6, dR = normalize(reflect(-vR, normalize(nR)) + rough3); float nv = clamp(dot(nR, vR), 0., 1.);
            vec4 hit = traceScreen(vLook + nR * .02, dR, j); vec3 F = material.specularColor + (max(vec3(1. - material.roughness), material.specularColor) - material.specularColor) * pow(1. - nv, 5.);
            reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, hit.rgb * F, hit.a * smoothstep(.6, .35, material.roughness));
          }` : ''}`)
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb = haze(gl_FragColor.rgb, vLook, cameraPosition);');
    };
    const key = 'look' + snow + reflect + scatter + (before ? before.toString() : '') + (m.userData.key || ''); m.customProgramCacheKey = () => key; m.needsUpdate = true;
  }

  setTier(n) { this.tier = Math.max(0, Math.min(TIERS.length - 1, n)); const s = this.sun.shadow, q = TIERS[this.tier].shadow; if (s.mapSize.x !== q) { s.mapSize.set(q, q); s.map?.dispose(); s.map = null; } const full = !!TIERS[this.tier].full; if (this.wide.castShadow !== full) { this.wide.castShadow = full; if (full) this.scene.add(this.wide, this.wide.target); else this.scene.remove(this.wide, this.wide.target); } if (this.W) this.resize(this.W, this.H); }
  setScale(k) { this.scale = k; this.resize(this.W, this.H); }

  resize(W, H) {
    this.W = W; this.H = H; const t = TIERS[this.tier], real = globalThis.devicePixelRatio || 1, d = Math.min(real, t.dpr) * this.scale, out = Math.max(d, Math.min(real, 2));
    const w = this.w = Math.max(2, Math.round(W * d)), h = this.h = Math.max(2, Math.round(H * d)); this.renderer.setSize(Math.round(W * out), Math.round(H * out), false); Object.assign(this.renderer.domElement.style, { width: W + 'px', height: H + 'px' });
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); this.main?.depthTexture.dispose(); for (const x of [this.main, this.low, this.half, this.air, ...(this.history || []), ...(this.d || []), ...(this.u || [])]) x?.dispose();
    this.main = target(w, h, { depthBuffer: true, samples: t.msaa }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.low = target(w, h, { type: THREE.UnsignedByteType }); this.half = t.ao ? target(w >> 1 || 1, h >> 1 || 1, t.full ? {} : { type: THREE.UnsignedByteType }) : null; this.air = t.full ? target(w >> 1 || 1, h >> 1 || 1) : null; this.history = t.full ? [target(w, h), target(w, h)] : null;
    this.d = []; this.u = []; for (let i = 0, a = w, b = h; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.d.push(target(a, b)); if (i < 5) this.u.push(target(a, b)); } this.reset = true;
  }

  blit(material, to) { this.quad.material = material; this.renderer.setRenderTarget(to); this.renderer.render(this.flat, this.flatCam); }
  set(material, values) { for (const k in values) { const u = material.uniforms[k]; if (u.value?.isVector2) u.value.set(...values[k]); else if (u.value?.isMatrix4) u.value.copy(values[k]); else u.value = values[k]; } return material; }

  // The shadow boxes follow the player and move in whole texels, so shadow edges do not crawl.
  aim(s, R, focus) {
    const c = s.shadow.camera, step = 2 * R / s.shadow.mapSize.x, dir = this.uniforms.uSunDir.value; if (c.right !== R) { Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 800 }); c.updateProjectionMatrix(); }
    const x = this.ax ||= new THREE.Vector3(), y = this.ay ||= new THREE.Vector3(); x.crossVectors(THREE.Object3D.DEFAULT_UP, dir).normalize(); y.crossVectors(dir, x); const a = focus.dot(x), b = focus.dot(y);
    s.target.position.copy(focus).addScaledVector(x, Math.round(a / step) * step - a).addScaledVector(y, Math.round(b / step) * step - b); s.position.copy(s.target.position).addScaledVector(dir, 400); s.target.updateMatrixWorld(); s.updateMatrixWorld();
  }

  render(dt, focus = this.camera.position) {
    const r = this.renderer, cam = this.camera, f = this.finish, u = this.uniforms, full = !!this.history, n = this.frame++, IP = cam.projectionMatrixInverse; cam.updateMatrixWorld(); u.uPixel.value = 2 * Math.tan(cam.fov * Math.PI / 360) / this.h;
    this.aim(this.sun, this.reach, focus); if (full && (this.reset || n % 6 === 0)) { this.aim(this.wide, this.far, focus); this.wide.shadow.needsUpdate = true; } // the wide map changes slowly, so it is redrawn now and then
    const vp = M4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (!this.prev || this.reset) this.prev = vp.clone(); // after a cut or a teleport set look.reset = true
    const re = M4().multiplyMatrices(this.prev, cam.matrixWorld), half = this.half && [1 / this.half.width, 1 / this.half.height], foc = cam.projectionMatrix.elements[5], z = this.main.depthTexture; let picture = this.main;
    if (full) { u.tHistory.value = this.history[0].texture; u.uPrevVP.value.copy(this.prev); u.uFrame.value.set(n % 64, this.reset ? 0 : 1); const at = (i, b) => { let f = 1, v = 0; for (; i; i = i / b | 0) { f /= b; v += f * (i % b); } return v - .5; }; cam.setViewOffset(this.w, this.h, at(n % 16 + 1, 2), at(n % 16 + 1, 3), this.w, this.h); }
    r.setRenderTarget(this.main); r.render(this.scene, cam); if (full) cam.clearViewOffset();
    if (full) {
      this.blit(this.set(this.bounce, { z, h: this.history[0].texture, uIP: IP, uRe: re, px: half, foc, frame: n % 64, ok: this.reset ? 0 : 1 }), this.half);
      const S = this.shafts.uniforms; S.eye.value.copy(cam.position); this.blit(this.set(this.shafts, { z, s0: this.sun.shadow.map.texture, s1: this.wide.shadow.map.texture, tBaked: u.tBaked.value, uIP: IP, uCW: cam.matrixWorld, m0: this.sun.shadow.matrix, m1: this.wide.shadow.matrix, frame: n % 64 }), this.air);
      this.blit(this.set(this.resolve, { t: this.main.texture, z, o: this.half.texture, s: this.air.texture, h: this.history[0].texture, uIP: IP, uRe: re, res: [this.w, this.h], k: this.reset ? 0 : .92 }), this.history[1]); this.history.reverse(); picture = this.history[0];
    } else if (this.half) this.blit(this.set(this.occlude, { z, uIP: IP, px: half, foc }), this.half);
    let src = picture; this.d.forEach((d, i) => { this.blit(this.set(this.down, { t: src.texture, px: [1 / src.width, 1 / src.height], first: i ? 0 : 1 }), d); src = d; });
    let up = this.d[5]; for (let i = 4; i >= 0; i--) { this.blit(this.set(this.up, { t: up.texture, b: this.d[i].texture, px: [1 / up.width, 1 / up.height] }), this.u[i]); up = this.u[i]; }
    this.blit(this.set(this.meter, { t: this.d[4].texture, p: this.exposure[0].texture, k: this.reset ? 1 : 1 - Math.exp(-dt * 1.6) }), this.exposure[1]); this.exposure.reverse();
    this.prev = vp; this.reset = false; const time = (f.uniforms.time.value + .37) % 10;
    this.blit(this.set(f, { t: picture.texture, b: up.texture, x: this.exposure[0].texture, z, o: this.half?.texture ?? null, uRe: re, uIP: IP, res: [this.w, this.h], shutter: Math.min(1.5, this.shutter / Math.max(dt, .004)), aoK: this.half && !full ? .85 : 0, time }), this.low);
    this.blit(this.set(this.lay, { t: this.low.texture, res: [this.w, this.h], time }), null);
  }

  dispose() { for (const x of [this.main, this.low, this.half, this.air, this.env, ...(this.history || []), ...this.d, ...this.u, ...this.exposure]) x?.dispose(); this.main.depthTexture.dispose(); this.scene.remove(this.sky, this.sun, this.sun.target, this.wide, this.wide.target); }
}
