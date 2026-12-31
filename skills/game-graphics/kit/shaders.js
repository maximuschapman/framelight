// GLSL shared by every material that Look.apply() touches, and by the sky.
export const AIR = /* glsl */`
uniform vec3 uSunDir, uSunColor, uSkyTint, uGlow;
uniform vec4 uHaze;   // x density, y falloff height, z base height, w cloud cover
// The colour of the air in a direction: cool away from the sun, gold towards it.
vec3 airColor(vec3 d) {
  float mu = dot(d, uSunDir), m = max(mu, 0.);
  vec3 c = mix(vec3(.50, .66, .98) * uSkyTint, vec3(2.35, 1.32, .62) * uGlow, pow(mu * .5 + .5, 3.));
  return c + vec3(1., .62, .32) * uGlow * (.55 * pow(m, 6.) + 1.6 * pow(m, 40.));
}
vec3 skyColor(vec3 d) {
  float up = max(d.y, 0.);
  vec3 zenith = mix(vec3(.12, .26, .65) * uSkyTint, vec3(.62, .50, .52) * uGlow, pow(max(dot(d, uSunDir), 0.), 3.));
  return mix(zenith, airColor(normalize(vec3(d.x, up, d.z))), exp(-up * 4.2));
}
// Haze that thins with height, integrated exactly along the view ray. Blue light is lost first.
vec3 haze(vec3 c, vec3 p, vec3 eye) {
  vec3 r = p - eye; float D = length(r); vec3 d = r / max(D, 1e-3);
  float dy = r.y / uHaze.y, k = abs(dy) < 1e-3 ? 1. : (1. - exp(-dy)) / dy;
  float od = uHaze.x * D * exp(-max(eye.y - uHaze.z, 0.) / uHaze.y) * k;
  vec3 T = exp(-od * vec3(.72, 1., 1.55));
  return c * T + airColor(normalize(vec3(d.x, max(d.y, 0.) * .5, d.z))) * (1. - T);
}`;

// Thin high cloud, lit gold near the sun. Only the sky draws it.
export const CLOUDS = /* glsl */`
float cell(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.31); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y); }
float wisps(vec2 p) { float a = .5, s = 0.; vec2 w = vec2(soft(p * .7), soft(p * .7 + 9.)); p += w * 1.6; for (int i = 0; i < 5; i++) { s += a * soft(p); p = mat2(1.7, 1.1, -1.1, 1.7) * p; a *= .5; } return s; }
vec3 clouds(vec3 c, vec3 d) {
  if (uHaze.w <= 0. || d.y < .01) return c;
  vec2 q = d.xz / (d.y + .12) * vec2(1.1, 1.7); float k = mix(.72, .36, uHaze.w), n = smoothstep(k, k + .38, wisps(q)), t = smoothstep(k, k + .38, wisps(q + uSunDir.xz * .25)), m = max(dot(d, uSunDir), 0.);
  vec3 shade = mix(vec3(.46, .54, .76) * uSkyTint, vec3(.95, .66, .52) * uGlow, m * m), bright = vec3(2.7, 1.75, 1.12) * uGlow * (1. + 1.8 * pow(m, 8.));
  return mix(c, mix(shade, bright, exp(-t * 1.5)), n * smoothstep(.01, .16, d.y) * .85);
}`;

// A photographed sky. full: 1 as seen by the camera, 0 without the sun, for lighting: the sun light already covers it.
export const PHOTO = /* glsl */`
uniform sampler2D tSky; uniform vec4 uPhoto;
vec3 photoSky(vec3 d, float full) { d.y = max(d.y, 0.); d = normalize(d); vec2 u = vec2(fract((atan(d.z, d.x) + uPhoto.y) * .15915494 + .5), asin(clamp(d.y, -1., 1.)) * .31830989 + .5); return min(textureLod(tSky, u, 0.).rgb * uPhoto.z, vec3(mix(uPhoto.w, 90., full))); }`;

export const SNOW = /* glsl */`
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec3 hash3(ivec2 p) { uint a = pcg(uint(p.x) + pcg(uint(p.y))), b = pcg(a), c = pcg(b); return vec3(a, b, c) / 4294967295.; }
// Every world cell owns a random facet. It fires when that facet mirrors the sun into the eye.
float glintLayer(vec3 p, vec3 n, vec3 h, float level) {
  vec2 q = p.xz / exp2(level); vec3 r = hash3(ivec2(floor(q)) + ivec2(int(level) * 7919));
  vec3 m = normalize(n + (r * 2. - 1.) * .62); vec2 c = fract(q) - .5 - (r.yz - .5) * .5;
  return smoothstep(.9945, .9996, dot(m, h)) * smoothstep(.34, .08, length(c));
}
// Cells grow with distance so a glint is never smaller than a pixel: it twinkles instead of crawling.
float glitter(vec3 p, vec3 n, vec3 v, float pixel) {
  float D = length(p - cameraPosition); if (D > 90.) return 0.;
  float lv = log2(max(D * pixel * 2.2, .011)), l = floor(lv); vec3 h = normalize(v + uSunDir);
  return mix(glintLayer(p, n, h, l), glintLayer(p, n, h, l + 1.), fract(lv)) * smoothstep(90., 15., D);
}`;

export const FULLSCREEN_VS = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export const BLOOM_DOWN = /* glsl */`
uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 g(float x, float y) { vec3 c = min(texture2D(t, v + px * vec2(x, y)).rgb, vec3(400.)); return first > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .12) : c; }  // weigh sparks down so they do not flicker
void main() {
  vec3 c = g(0., 0.) * .25 + (g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.)) * .125 + (g(-2., 0.) + g(2., 0.) + g(0., 2.) + g(0., -2.)) * .0625;
  if (first > .5) c /= max(1. - max(c.r, max(c.g, c.b)) * .12, .05);
  gl_FragColor = vec4(c, 1.);
}`;
export const BLOOM_UP = /* glsl */`
uniform sampler2D t, b; uniform vec2 px;
vec3 g(float x, float y) { return texture2D(t, v + px * vec2(x, y)).rgb; }
void main() {
  vec3 c = (g(0., 0.) * 4. + (g(1., 0.) + g(-1., 0.) + g(0., 1.) + g(0., -1.)) * 2. + g(1., 1.) + g(-1., 1.) + g(1., -1.) + g(-1., -1.)) / 16.;
  gl_FragColor = vec4(mix(texture2D(b, v).rgb, c, .62), 1.);
}`;
// Average brightness in log space, weighted to the middle, eased towards over time. Stays on the GPU: no readback.
export const EXPOSURE = /* glsl */`
uniform sampler2D t, p; uniform float k; uniform vec3 range;
void main() {
  float s = 0., w = 0.;
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) { vec2 q = (vec2(i, j) + .5) / 8.; float a = 1. - .55 * length(q - .5); s += a * log(clamp(dot(texture2D(t, q).rgb, vec3(.2126, .7152, .0722)), .02, 12.)); w += a; }
  float e = clamp(range.x / pow(exp(s / w), .82), range.y, range.z), o = texture2D(p, vec2(.5)).r;
  gl_FragColor = vec4(o <= 0. ? e : mix(o, e, k), 0., 0., 1.);
}`;
// Contact occlusion at half size, from depth alone.
export const AO = /* glsl */`
uniform sampler2D z; uniform mat4 uIP; uniform vec2 px; uniform float foc;
vec3 P(vec2 u) { vec4 q = uIP * vec4(u * 2. - 1., texture2D(z, u).r * 2. - 1., 1.); return q.xyz / q.w; }
void main() {
  vec3 p = P(v); float D = -p.z; if (D > 70.) { gl_FragColor = vec4(1.); return; }
  vec3 a = P(v + vec2(px.x, 0.)) - p, b = p - P(v - vec2(px.x, 0.)), c = P(v + vec2(0., px.y)) - p, d = p - P(v - vec2(0., px.y));
  vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float R = .55 + D * .018, s = 0., r0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283, rad = min(R * foc / D * .5, .12);
  for (int i = 0; i < 10; i++) { float t = r0 + float(i) * 2.39996, q = (float(i) + .5) / 10.; vec3 e = P(v + vec2(cos(t) * px.x / px.y, sin(t)) * rad * q) - p; float l = length(e); s += max(dot(N, e) / max(l, 1e-4) - .12 - .0008 * D, 0.) * smoothstep(R * 1.6, R * .3, l); }
  gl_FragColor = vec4(mix(clamp(1. - s * .19, 0., 1.), 1., smoothstep(35., 70., D)));
}`;
// Occlusion, camera motion blur, bloom, exposure, ACES, vignette and sRGB in one pass: fewer trips through memory on a phone.
export const FINISH = /* glsl */`
uniform sampler2D t, b, x, z, o; uniform mat4 uRe, uIP; uniform vec2 res; uniform float shutter, time, aoK, bloomK, gain, vignette; uniform vec3 white, dark, light; uniform vec2 mood; // the grade
vec3 aces(vec3 c) {
  const mat3 A = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
  c = A * c; c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .4329510) + .238081); return clamp(B * c, 0., 1.);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)) + time * .61)); }
void main() {
  vec3 c = texture2D(t, v).rgb;
  if (aoK > 0.) { vec2 h = 2. / res; float s = 0.; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += texture2D(o, v + (vec2(i, j) - 1.5) * h).r; c *= mix(1., s / 16., aoK); }
  vec4 q = uIP * vec4(v * 2. - 1., texture2D(z, v).r * 2. - 1., 1.); q /= q.w; vec4 was = uRe * q;
  vec2 vel = (v - (was.xy / was.w * .5 + .5)) * shutter; float L = length(vel * res), most = .065 * res.y; vel *= min(1., most / max(L, 1e-4)); L = min(L, most);
  if (L > .7) { float j = (ign(gl_FragCoord.xy) - .5) * .8, n = floor(clamp(L * .55, 4., 12.)); vec3 sum = c; for (int i = 0; i < 12; i++) { if (float(i) >= n) break; sum += min(texture2D(t, v + vel * ((float(i) + .5 + j) / n - .5)).rgb, vec3(60.)); } c = sum / (n + 1.); }
  c = mix(c, texture2D(b, v).rgb, bloomK) * texture2D(x, vec2(.5)).r;
  vec2 g = v - .5; c *= 1. - dot(g, g) * vignette; c = aces(c * gain * white);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float Y = dot(c, vec3(.2126, .7152, .0722)); c = (mix(vec3(Y), c, mood.y) - .5) * mood.x + .5 + dark * (1. - Y) * (1. - Y) + light * Y * Y; // saturation, contrast, then colour for the dark and the bright parts
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
// The picture is worked out at whatever size the phone can afford, then laid on the full-size screen with a cubic filter, so a busy moment softens instead of turning into blocks.
export const UPSCALE = /* glsl */`
uniform sampler2D t; uniform vec2 res; uniform float time;
void main() {
  vec2 p = v * res, c = floor(p - .5) + .5, f = p - c, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), d = f * (.5 + f * (2. - 1.5 * f)), e = f * f * (-.5 + .5 * f), m = b + d, q = (c + d / m) / res, l = (c - 1.) / res, r = (c + 2.) / res;
  vec3 M = texture2D(t, q).rgb, T = texture2D(t, vec2(q.x, l.y)).rgb, L = texture2D(t, vec2(l.x, q.y)).rgb, R = texture2D(t, vec2(r.x, q.y)).rgb, B = texture2D(t, vec2(q.x, r.y)).rgb;
  float w0 = m.x * a.y, w1 = a.x * m.y, w2 = m.x * m.y, w3 = e.x * m.y, w4 = m.x * e.y;
  vec3 o = (T * w0 + L * w1 + M * w2 + R * w3 + B * w4) / (w0 + w1 + w2 + w3 + w4); o += (M - (T + L + R + B) * .25) * .16;
  o = clamp(o, min(M, min(min(T, B), min(L, R))), max(M, max(max(T, B), max(L, R))));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)) + time * .61));
  gl_FragColor = vec4(o + (n - .5) * .010, 1.);
}`;

// ---- the top tier ----
const DEPTH = /* glsl */`
uniform mat4 uIP; vec3 viewAt(sampler2D z, vec2 u) { vec4 q = uIP * vec4(u * 2. - 1., texture2D(z, u).r * 2. - 1., 1.); return q.xyz / q.w; }
float ign(vec2 p, float f) { return fract(52.9829189 * fract(dot(p + 5.588238 * f, vec2(.06711056, .00583715)))); }`;
// Reflections found in the last finished picture. Last frame's depth travels in its alpha, so no extra buffers are needed.
export const REFLECT = /* glsl */`
uniform sampler2D tHistory; uniform mat4 uPrevVP; uniform vec2 uFrame; // x frame number, y 1 when the history can be used
vec4 traceScreen(vec3 p, vec3 d, float jitter) {
  float t = .05, st = .10; vec3 q = p; t += st * jitter;
  for (int i = 0; i < 56; i++) {
    q = p + d * t; vec4 c = uPrevVP * vec4(q, 1.); if (c.w < .1) break; vec2 u = c.xy / c.w * .5 + .5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) break;
    float gap = c.w - textureLod(tHistory, u, 0.).a;
    if (gap > .01 && gap < st * 1.8 + .12) {
      float a = t - st, b = t; for (int k = 0; k < 5; k++) { float m = (a + b) * .5; vec4 e = uPrevVP * vec4(p + d * m, 1.); if (e.w > textureLod(tHistory, e.xy / e.w * .5 + .5, 0.).a) b = m; else a = m; }
      c = uPrevVP * vec4(p + d * b, 1.); u = c.xy / c.w * .5 + .5; vec2 g = smoothstep(vec2(0.), vec2(.08), u) * smoothstep(vec2(1.), vec2(.92), u);
      return vec4(min(textureLod(tHistory, u, 0.).rgb, vec3(40.)), g.x * g.y);
    }
    st *= 1.09; t += st;
  }
  return vec4(0.);
}`;
// The scene drawn again from under a flat surface. Ripples turn the ray, and it is looked up where it would be after uMirror.z metres.
export const MIRROR = /* glsl */`
uniform sampler2D tMirror; uniform mat4 uMirrorVP; uniform vec3 uMirrorN, uMirrorTint; uniform vec4 uMirror;
vec4 mirrored(vec3 p, vec3 d, float rough) {
  d = normalize(d + uMirrorN * max(0., .001 - dot(d, uMirrorN))); vec4 c = uMirrorVP * vec4(p + d * uMirror.z + uMirrorN * length(p - cameraPosition) * uPixel * 3., 1.); // a hair up, or the shore line picks up the empty space below it
  if (c.w <= 0.) return vec4(0.);
  return vec4(min(textureLod(tMirror, c.xy / c.w * .5 + .5, clamp(log2(max(1., rough * rough * uMirror.y)), 0., 6.)).rgb, vec3(40.)), smoothstep(.65, .4, rough));
}`;
// Occlusion, and one bounce of coloured light picked up from what is near on screen: lit windows warm the snow under them.
export const BOUNCE = DEPTH + /* glsl */`
uniform sampler2D z, h; uniform vec2 px; uniform float foc, frame, ok; uniform mat4 uRe;
void main() {
  vec3 p = viewAt(z, v); float D = -p.z; if (D > 160.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  vec3 a = viewAt(z, v + vec2(px.x, 0.)) - p, b = p - viewAt(z, v - vec2(px.x, 0.)), c = viewAt(z, v + vec2(0., px.y)) - p, d = p - viewAt(z, v - vec2(0., px.y)), N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d)), sum = vec3(0.);
  float R = 1.1 + D * .02, s = 0., r0 = ign(gl_FragCoord.xy, frame) * 6.283, r1 = ign(gl_FragCoord.yx + 37., frame), rad = min(R * foc / D * .5, .22);
  for (int i = 0; i < 16; i++) {
    float t = r0 + float(i) * 2.39996, q = (float(i) + r1) / 16.; vec2 u = v + vec2(cos(t) * px.x / px.y, sin(t)) * rad * q * q; vec3 e = viewAt(z, u) - p; float l = length(e), n = max(dot(N, e) / max(l, 1e-4) - .08 - .0006 * D, 0.), w = smoothstep(R * 1.7, R * .2, l);
    s += n * w; vec4 o = uRe * vec4(e + p, 1.); if (ok > .5) sum += min(textureLod(h, o.xy / o.w * .5 + .5, 0.).rgb, vec3(8.)) * n * w;
  }
  float k = smoothstep(160., 90., D); gl_FragColor = vec4(sum / 16. * k, mix(1., clamp(1. - s * .15, 0., 1.), k));
}`;
// Sunlight seen in the air: walk along the view ray and ask the shadow maps, and the baked light, whether the sun gets there.
export const SHAFTS = '#include <packing>\n' + DEPTH + /* glsl */`
uniform sampler2D z, s0, s1, tBaked; uniform mat4 uCW, m0, m1; uniform vec3 eye, uSunDir, uSunColor; uniform vec4 uBaked, uMist; uniform float frame; // mist: x density, y falloff height, z base height, w reach
float open(sampler2D s, mat4 m, vec3 p, out float edge) { vec3 q = (m * vec4(p, 1.)).xyz; vec2 e = abs(q.xy * 2. - 1.); edge = max(e.x, e.y); return edge > 1. ? 1. : step(q.z - .002, unpackRGBAToDepth(texture2D(s, q.xy))); }
void main() {
  vec3 p = (uCW * vec4(viewAt(z, v), 1.)).xyz, r = p - eye; float D = min(length(r), uMist.w), j = ign(gl_FragCoord.xy, frame), s = 0.; vec3 d = normalize(r);
  for (int i = 0; i < 28; i++) { float a = (float(i) + j) / 28., t = D * a * a; vec3 q = eye + d * t; float e, f, lit = open(s0, m0, q, e); if (e > .95) lit = open(s1, m1, q, f); s += lit * texture2D(tBaked, q.xz * uBaked.xy + uBaked.zw).r * exp(-max(q.y - uMist.z, 0.) / uMist.y) * 2. * a * D / 28.; }
  float mu = dot(d, uSunDir), g = .72, ph = .06 + .10 * (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5);
  gl_FragColor = vec4(uSunColor * s * uMist.x * ph, 1.);
}`;
// Puts the parts together and averages them over many frames, each drawn a fraction of a pixel apart: clean edges and quiet noise.
export const RESOLVE = DEPTH + /* glsl */`
uniform sampler2D t, z, o, s, h; uniform mat4 uRe; uniform vec2 res; uniform float k, quick; // quick: 1 when particles.js is in use, whose alpha marks what must not be averaged away
vec3 squash(vec3 c) { return c / (1. + max(c.r, max(c.g, c.b))); } vec3 undo(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), 1e-3); }
vec3 ycc(vec3 c) { return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); } vec3 rgb(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 sharpRead(sampler2D t, vec2 u) { vec2 p = u * res, c = floor(p - .5) + .5, f = p - c, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), d = f * (.5 + f * (2. - 1.5 * f)), e = f * f * (-.5 + .5 * f), m = b + d, q = (c + d / m) / res, l = (c - 1.) / res, r = (c + 2.) / res; float w0 = m.x * a.y, w1 = a.x * m.y, w2 = m.x * m.y, w3 = e.x * m.y, w4 = m.x * e.y; return max((texture2D(t, vec2(q.x, l.y)).rgb * w0 + texture2D(t, vec2(l.x, q.y)).rgb * w1 + texture2D(t, q).rgb * w2 + texture2D(t, vec2(r.x, q.y)).rgb * w3 + texture2D(t, vec2(q.x, r.y)).rgb * w4) / (w0 + w1 + w2 + w3 + w4), 0.); }
void main() {
  vec2 e = 1. / res; vec3 p = viewAt(z, v); float D = -p.z, W = 0.; vec4 g = vec4(0.); vec3 air = vec3(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 u = v + vec2(i, j) * e * 2.; float w = exp(-abs(-viewAt(z, u).z - D) / (.02 * D + .05)) + 1e-3; g += texture2D(o, u) * w; air += texture2D(s, u).rgb * w; W += w; } g /= W; air /= W;
  vec4 now = texture2D(t, v); vec3 c = now.rgb, tint = clamp(c / (dot(c, vec3(.3, .5, .2)) + .6), 0., 1.2), add = g.rgb * tint * .55 + air, lo = vec3(1e4), hi = vec3(-1e4), n = ycc(squash(c * g.a + add));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 q = ycc(squash(texture2D(t, v + vec2(i, j) * e).rgb * g.a + add)); lo = min(lo, q); hi = max(hi, q); }
  vec4 was = uRe * vec4(p, 1.); vec2 u = was.xy / was.w * .5 + .5; float keep = u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. ? 0. : k * (1. - .9 * quick * clamp(now.a - 1., 0., 1.));
  vec3 mid = (lo + hi) * .5, half_ = (hi - lo) * .5 + .004, was_ = sharpRead(h, u); if (quick > .5) { vec3 b = texture2D(h, u).rgb; was_ = mix(was_, b, step(b * .25, abs(was_ - b))); } // the sharp filter dips to black beside a spark
  vec3 old = ycc(squash(was_)), off = old - mid, a = abs(off / half_); float m = max(a.x, max(a.y, a.z)); if (m > 1.) old = mid + off / m;
  gl_FragColor = vec4(undo(rgb(mix(n, old, keep))), min(D, 6e4));
}`;
