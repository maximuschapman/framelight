// Snow, rain, dust, sparks and smoke, moved by the graphics card, so thousands cost one draw call. They take the light, sky and haze from Look.
//   const snow = new Particles(look, 'snow');                 // fills the air round the camera
//   const fire = new Particles(look, 'sparks');               // waits until you emit
//   each frame: fire.emit(position, { count: 2 }); snow.update(dt); fire.update(dt); look.render(dt);
import * as THREE from 'three';
import { AIR } from './shaders.js';

// box: metres of air filled round the camera; without it, particles come from emit(). size in metres. velocity and gravity in metres and seconds. sway: how far they wander.
// glow: brightness of its own; 0 takes light from the scene, times shine. grow: size at the end of life against the start. drag: how fast the air stops them. streak: seconds of travel seen as a line.
export const PARTICLES = {
  snow: { box: 24, count: 9000, size: .03, velocity: [.5, -1.1, .2], sway: .35, color: 0xffffff, alpha: .9 },
  rain: { box: 20, count: 8000, size: .009, velocity: [.7, -8.5, .2], sway: 0, color: 0xdfe8f2, alpha: .5, streak: 1 / 40, shine: 2.5 },
  dust: { box: 14, count: 700, size: .009, velocity: [.06, .012, .04], sway: .45, color: 0xfff0dc, alpha: .5 },
  sparks: { count: 600, size: .016, velocity: [0, 2.4, 0], spread: 1.1, gravity: -2.2, drag: .9, sway: .12, life: 1.3, color: 0xff7a22, glow: 26, grow: .4, alpha: 1 },
  smoke: { count: 160, size: .35, velocity: [.25, .9, .1], spread: .22, gravity: .12, drag: .25, sway: .2, life: 4.5, color: 0x8d8a88, grow: 5, alpha: .16 },
};

const VS = /* glsl */`
attribute vec4 seed, from, vel; uniform float uTime, uPixel, uSize, uSway, uGravity, uDrag, uGrow, uStreak, uBox; uniform vec3 uVelocity, uEye;
varying vec2 q; varying vec3 vP; varying float vA, vAge;
void main() {
  vec3 p, dir; float s = uSize * mix(.6, 1.4, seed.w); vA = 1.; vAge = 0.; q = position.xy * 2.;
  if (uBox > 0.) { // each one falls for ever and wraps round the camera, so it stays put in the world as you walk
    dir = uVelocity * mix(.75, 1.25, seed.w); p = seed.xyz * uBox + dir * uTime + uSway * sin(uTime * (.7 + seed.yzx) + seed.zxy * 40.);
    vec3 r = mod(p - uEye, uBox) - uBox * .5, e = abs(r) / (uBox * .5); p = uEye + r; vA = smoothstep(1., .8, max(e.x, max(e.y, e.z)));
  } else {
    float t = uTime - from.w; if (t < 0. || t > vel.w) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vAge = t / vel.w; float k = uDrag > 0. ? (1. - exp(-uDrag * t)) / uDrag : t; p = from.xyz + vel.xyz * k + vec3(0., .5 * uGravity * t * t, 0.) + uSway * vAge * sin(t * (2. + seed.yzx * 3.) + seed.zxy * 40.);
    dir = vel.xyz * exp(-uDrag * t) + vec3(0., uGravity * t, 0.); s *= mix(1., uGrow, vAge); vA = smoothstep(0., .08, vAge) * (1. - vAge);
  }
  vec4 c = viewMatrix * vec4(p, 1.); float D = max(-c.z, .01), thin = D * uPixel; vA *= smoothstep(.25, 1., D);
  float w = max(s, thin); vA *= s / w; // never thinner than a pixel: it fades instead of flickering
  vec2 a = (mat3(viewMatrix) * dir).xy * uStreak; float l = length(a), turn = seed.w * 6.283; vec2 y = l > w * .5 ? a / l : vec2(cos(turn), sin(turn));
  c.xy += .5 * (vec2(y.y, -y.x) * q.x * w + y * q.y * (w + (l > w * .5 ? l : 0.))); vP = p; gl_Position = projectionMatrix * c;
}`;
const FS = AIR + /* glsl */`
uniform sampler2D tBaked; uniform vec4 uBaked; uniform vec3 uColor; uniform float uAlpha, uGlow1, uShine; varying vec2 q; varying vec3 vP; varying float vA, vAge;
void main() {
  float a = smoothstep(1., .15, length(q)) * vA * uAlpha; if (a < .002) discard; vec3 c;
  if (uGlow1 > 0.) c = haze(uColor * uGlow1 * mix(vec3(1.), vec3(1., .45, .2), vAge), vP, cameraPosition) - haze(vec3(0.), vP, cameraPosition); // cools to red
  else { vec3 baked = texture2D(tBaked, vP.xz * uBaked.xy + uBaked.zw).rgb, d = normalize(vP - cameraPosition); float mu = max(dot(d, uSunDir), 0.);
    c = haze(uColor * uShine * (skyColor(vec3(0., 1., 0.)) * .5 + airColor(vec3(-uSunDir.x, 0., -uSunDir.z)) * .5) * baked.g + uColor * uShine * uSunColor * baked.r * (.08 + .5 * pow(mu, 6.)), vP, cameraPosition); } // brightest against the sun
  gl_FragColor = vec4(c, a);
}`;

export class Particles {
  constructor(look, kind = 'snow', o = {}) {
    const k = this.k = { sway: 0, gravity: 0, drag: 0, grow: 1, glow: 0, shine: 1, spread: 0, life: 1, streak: look.shutter, ...PARTICLES[kind], ...o }, n = k.count, g = new THREE.InstancedBufferGeometry(); this.look = look; this.next = 0;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, Math.random), 4)); this.from = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-1e6), 4); this.vel = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (const a of [this.from, this.vel]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('from', this.from); g.setAttribute('vel', this.vel);
    const v = value => ({ value }), u = this.uniforms = { ...look.uniforms, uTime: v(0), uSize: v(k.size), uSway: v(k.sway), uGravity: v(k.gravity), uDrag: v(k.drag), uGrow: v(k.grow), uStreak: v(k.streak), uBox: v(k.box || 0), uVelocity: v(new THREE.Vector3(...k.velocity)), uEye: v(new THREE.Vector3()), uColor: v(new THREE.Color(k.color)), uAlpha: v(k.alpha), uGlow1: v(k.glow), uShine: v(k.shine) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: k.glow ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2e4; look.scene.add(this.mesh); look.resolve.uniforms.quick.value = 1; // alpha above 1 tells the anti-aliasing to show them at once
  }
  // How much of it: 0 none, 1 all. For weather that builds up, or fewer on a phone.
  set amount(k) { this.mesh.geometry.instanceCount = Math.round(this.k.count * Math.max(0, Math.min(1, k))); }
  // Oldest ones are reused first, so a burst never makes new memory.
  emit(at, { count = 20, velocity = this.k.velocity, spread = this.k.spread, radius = 0 } = {}) {
    const r = () => Math.random() * 2 - 1; count = Math.min(count, this.k.count);
    for (let i = 0; i < count; i++) { const j = this.next; this.next = (j + 1) % this.k.count; this.from.setXYZW(j, at.x + r() * radius, at.y + r() * radius * .3, at.z + r() * radius, this.uniforms.uTime.value - Math.random() / 60); this.vel.setXYZW(j, velocity[0] + r() * spread, velocity[1] * (.6 + Math.random() * .8) + r() * spread * .5, velocity[2] + r() * spread, this.k.life * (.6 + Math.random() * .8)); }
    this.from.needsUpdate = this.vel.needsUpdate = true;
  }
  update(dt) { this.uniforms.uTime.value += dt; this.uniforms.uEye.value.copy(this.look.camera.position); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
