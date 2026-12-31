// Ground for mountains: snow where it can lie, photographed rock where it is too steep, at two scales each so no repeat shows.
// Use it with look.apply(mesh, { snow: true }), which supplies the world position, the sun and the glitter.
import * as THREE from 'three';

// rock, rockNormal, snowNormal: tiling textures. steep: slope where rock begins (0 flat, 1 upright).
// height: optional GLSL 'float extraHeight(vec2 p)' in metres, for fine shapes the mesh is too coarse for, such as tracks.
export function snowRockMaterial({ rock, rockNormal, snowNormal, steep = .30, snowColor = '#e8edf3', height = '' }) {
  const m = new THREE.MeshStandardMaterial({ color: snowColor, roughness: .6 }); m.userData.key = 'ground' + height;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tRock: { value: rock }, tRockN: { value: rockNormal }, tSnowN: { value: snowNormal }, uSteep: { value: steep } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      #undef SNOW_AMOUNT
      #define SNOW_AMOUNT (1. - rockK)
      uniform sampler2D tRock, tRockN, tSnowN; uniform float uSteep; ${height}
      vec3 three(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z; }
      vec3 threeN(sampler2D t, vec3 p, vec3 w) { vec2 a = texture2D(t, p.zy).xy * 2. - 1., b = texture2D(t, p.xz).xy * 2. - 1., c = texture2D(t, p.xy).xy * 2. - 1.; return vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.x, c.y, 0.) * w.z; }`)
      .replace('#include <map_fragment>', `
        vec3 gN = normalize(transpose(mat3(viewMatrix)) * vNormal), gW = pow(abs(gN), vec3(4.)); gW /= gW.x + gW.y + gW.z;
        float patchy = texture2D(tRock, vLook.xz / 61.).g * .6 + texture2D(tRock, vLook.xz / 13.).g * .4, ledge = threeN(tRockN, vLook / 24., gW).y;
        float rockK = smoothstep(uSteep, uSteep + .08, 1. - gN.y + (patchy - .55) * .30 - ledge * .30 - threeN(tRockN, vLook / 90., gW).y * .22);
        if (rockK > .003) { float big = three(tRock, vLook / 90., gW).g, seam = threeN(tRockN, vLook / 90., gW).y; vec3 r = three(tRock, vLook / 6., gW) * (.35 + 1.3 * three(tRock, vLook / 31., gW)) * clamp(1. + (big - .5) * 2.2 + seam * .9, .35, 1.5); diffuseColor.rgb = mix(diffuseColor.rgb, r * vec3(.60, .63, .70), rockK); }
        else diffuseColor.rgb *= .97 + .06 * patchy;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .92, rockK);')
      .replace('#include <normal_fragment_maps>', `
        vec2 s1 = texture2D(tSnowN, vLook.xz / 3.7).xy * 2. - 1., s2 = texture2D(tSnowN, vLook.zx / 17. + .37).yx * 2. - 1.;
        float far = length(vLook - cameraPosition); vec3 bump = vec3(s1.x, 0., s1.y) * .55 * smoothstep(120., 10., far) + vec3(s2.x, 0., s2.y) * .75;
        ${height ? 'if (far < 160.) { float e = max(.012, far * .0012), h0 = extraHeight(vLook.xz); bump += vec3(h0 - extraHeight(vLook.xz + vec2(e, 0.)), 0., h0 - extraHeight(vLook.xz + vec2(0., e))) / e * smoothstep(160., 60., far); }' : ''}
        if (rockK > .003) bump = mix(bump, threeN(tRockN, vLook / 7., gW) * 1.1 + threeN(tRockN, vLook / 31., gW) * 1.7 + threeN(tRockN, vLook / 90., gW) * 1.5, rockK);
        normal = normalize(mat3(viewMatrix) * (gN + bump));`);
  };
  return m;
}

// A wet road: asphalt grain, wheel tracks and puddles that mirror the scene. slush: 1 for a ploughed winter road, 0 for rain. wet: 0-1.
// The mesh's uv: x metres from the middle of the road, y metres along it. Use look.apply(mesh, { reflect: true }).
export function wetRoadMaterial({ rock, rockNormal, half = 3.4, wet = .5, slush = 1 }) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }); m.userData.key = 'road'; m.defines = { USE_UV: '' };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tRock: { value: rock }, tRockN: { value: rockNormal }, uRoad: { value: new THREE.Vector3(half, wet, slush) } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tRock, tRockN; uniform vec3 uRoad;\nfloat cell(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float blot(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(cell(i), cell(i + vec2(1., 0.)), f.x), mix(cell(i + vec2(0., 1.)), cell(i + 1.), f.x), f.y); }')
      .replace('#include <map_fragment>', `
        vec2 q = vUv; float side = abs(q.x), grain = texture2D(tRock, q / 1.1).g, track = smoothstep(.55, .15, abs(side - 1.7)), big = blot(q / vec2(1.7, 4.2)) * .62 + blot(q / vec2(.55, .9) + 9.) * .27 + blot(q * 4.) * .11;
        float puddle = smoothstep(.50, .56, big + (uRoad.y - .5) * .4 + track * .05), damp = clamp(.45 + (big - .4) * 2.2 + track * .3, 0., 1.);
        float slush = uRoad.z * smoothstep(.0, .10, side / uRoad.x - 1.02 + (blot(q * vec2(1.3, .8) + 31.) - .2) * .42 + (blot(q * 5.) - .5) * .10), line = smoothstep(.075, .055, side) * step(fract(q.y / 6.), .5) * smoothstep(.10, .35, blot(q * 9.));
        vec3 tar = vec3(.052, .054, .060) * (.55 + .95 * grain) * mix(1.25, .7, damp); tar = mix(tar, vec3(.55, .55, .52), line * .8); tar = mix(tar, tar * .55, puddle);
        diffuseColor.rgb = mix(tar, vec3(.62, .66, .72) * (.75 + .35 * grain), slush); puddle *= 1. - slush;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(mix(.62, .34, damp), .05, puddle), .75, slush);')
      .replace('#include <normal_fragment_maps>', 'vec2 rn = texture2D(tRockN, vUv / 1.1).xy * 2. - 1.; vec3 gN = normalize(transpose(mat3(viewMatrix)) * normal); normal = normalize(mat3(viewMatrix) * (gN + vec3(rn.x, 0., rn.y) * mix(mix(.35, .012, puddle), .7, slush)));');
  };
  return m;
}
