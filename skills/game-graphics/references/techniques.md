# Twelve techniques

What each one does for the picture, where it is in the three.js kit, and what it costs. Pick what the scene needs. A desert has no use for a mirror, and a cartoon game may want none of the grain.

| # | Technique | What it gives | In the kit | Cost |
|---|---|---|---|---|
| 1 | Procedural noise | Surfaces that do not repeat, land shapes, no files to load | `noise.js`: `makeSurface`, `vary`, `noise2`, `NOISE` | Textures: once, at loading. `vary`: a little per pixel |
| 2 | Normal maps | Small bumps that catch the light | `makeSurface`, `normalFromHeight`, or photographed sets | Low |
| 3 | Roughness maps | Worn, wet and dry patches. The best cure for a plastic look | `makeSurface`, `vary` | Low |
| 4 | Ambient occlusion | Things sit on the ground | `Look`, from tier 1, and `bake.js` | Medium |
| 5 | HDRI sky | Light and reflections from a real place | `look.setSkyPhoto` | Once, when it is set |
| 6 | Soft shadows | Shape and time of day | `Look` | Medium |
| 7 | Planar reflection | A true mirror for a lake, ice or a polished floor | `mirror.js` | High: draws the scene again |
| 8 | Subsurface scattering | Light through skin, leaves, wax, snow | `look.apply(o, { scatter })` | Low |
| 9 | Particles | Snow, rain, dust, sparks, smoke | `particles.js` | Low, until large ones overlap |
| 10 | Volumetric light | Sun shafts through trees and windows | `Look`, tiers 2 and 3 | Medium to high |
| 11 | Motion blur | Smooth, camera-like movement | `Look`, `shutter` | Low |
| 12 | Colour grade | One mood over everything. Always last | `look.setGrade` | Almost none |

`kit/lake.html` shows 1, 2, 3, 5, 7, 9 and 12 together, without a single picture file. Its fire is an abstract one, made of smooth folds: see the end of this page.

If the frame is over budget, turn these off first: 7, 10, then large smoke from 9.

## Procedural noise

```js
import { makeSurface, vary, noise2, NOISE } from './noise.js';
const s = makeSurface({ seed: 8, ridged: true, colors: ['#1f1d1a', '#6e675c'], rough: [.95, .6] });
for (const t of [s.map, s.normalMap, s.roughnessMap]) t.repeat.set(4, 4);
const rock = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1 });
vary(rock, { size: 6 });     // patches metres wide, so the repeat does not show
look.apply(mesh);            // after vary, never before
```

- Colour, bumps and roughness come from one height, so they agree. Separate noise for each looks wrong.
- `stretch: [5, 1]` with `ridged` is bark. `stretch: [1, 14]` is planks or brushed metal.
- `noise2(x, z, seed)` shapes land. Put `NOISE` in your own shader for `flNoise`, `flLayers` and `flCells`.
- A 512 surface takes a moment to make. Do it behind the loading screen, not during play.
- Bare ground is the first thing players notice. Give it stones and close-up grain: `makeSurface({ size: 1024, stones: 1500, stoneSize: .02 })` with `vary(ground, { detail: 5 })`. Then scatter real pebbles and grass where the player walks, as `InstancedMesh` or `Crowd`, and darken the ground along the water. `kit/lake.js` does all of this.
- Ground fills the screen, so its cost counts most. Use anisotropic filtering of 4, not 8 or 16, and draw what covers it, such as water, first (`Mirror` does). In the lake demo these two took about a third off the frame, measured without a graphics card.
- Photographs still look better close up. Use noise for what is far, small or varied, and `vary` on top of photographs.

## Normal maps

1. Load them as linear data. Only colour textures are sRGB.
2. Check the direction with a light from the left: bumps should be bright on the left. If they look pressed in, the map was made for DirectX: set `normalScale.y` to `-1`.
3. Tile the colour, normal and roughness maps by the same amount.
4. Start at `normalScale` 1 and lower it until it stops looking like foil. Water needs 0.1-0.2.
5. Large shapes belong in the mesh. A normal map cannot change an outline.
6. If far ground shimmers, use mipmaps, anisotropic filtering of 8 and a lower strength.

Only have a height or bump picture? Read its pixels to numbers from 0 to 1 and call `normalFromHeight(numbers, size, strength)`.

## Roughness maps

- three.js reads the green channel and multiplies it by `material.roughness`, so set that to 1.
- 0 is a mirror and 1 is chalk. Wet stone 0.1-0.3, varnished wood 0.3-0.5, dry wood 0.7-0.9, soil and cloth 0.9-1.
- Variation matters more than the average. Edges and paths that people touch are smoother, corners with dust are rougher.
- Metal is where `metalness` is 1. Its colour goes in the colour map, and it needs a sky or a room to reflect.

## HDRI sky

```js
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';   // add "three/addons/" to the import map
look.setSkyPhoto(await new HDRLoader().loadAsync('sky.hdr'));     // { turn, brightness, sun, sunColor, sunPower } to adjust
```

- It must be an equirectangular picture with HDR values: `.hdr`, or `.exr` with `EXRLoader`. A JPEG cannot light a scene.
- It finds the sun, moves the shadow light there, and gives the haze the colours of the horizon. If it picks the wrong spot, such as a lamp indoors, pass `sun: [x, y, z]`.
- The strength of the sun is a guess, because many files cut off its brightness. Set `sunPower` by eye: about 10 for a clear day, 1 for overcast.
- 1K or 2K is enough for light. For a sky the player looks at, use 4K. Choose a "pure sky" file if the game has its own horizon.
- Poly Haven and ambientCG have CC0 skies. `look.setTime('sunset')` goes back to the drawn sky.

## Planar reflection

```js
import { Mirror } from './mirror.js';
const mirror = new Mirror(look, lake, { depth: 14 });   // in place of look.apply(lake)
```

- The mesh must be flat. Set `normal` if it does not face up. Give it a low roughness and a gentle, slowly moving normal map.
- In the lake demo it added about a quarter to the frame time, measured without a graphics card. A scene with more objects pays more, so measure yours.
- Calm water: `const mirror = glassWater(look, lake)`, also in `mirror.js`. It sets the material as well: a strong reflection, a cool tint, and soft ripples in drifting patches, because a perfect mirror looks like glass, not water. `breeze` runs from 0 (glass) to 1 (light wind), and `shine` from 0 (real water, weak when you look down) to 1 (a perfect mirror). It works from tier 0, so check it on old phones, or pass `minTier: 1`.
- Use one. For puddles, wet roads and cars, `look.apply(o, { reflect: true })` is cheaper and good enough.
- Save time with `size: .35`, or put small things on a layer that the mirror skips: `small.layers.set(1); camera.layers.enable(1); mirror.skip(1)`.
- It switches itself off below tier 1, when out of view, and when the camera is under the surface. The sky is still mirrored then.
- `Crowd` leaves out what the main camera cannot see, so those things are missing from the mirror as well.

## Particles

```js
import { Particles } from './particles.js';
const snow = new Particles(look, 'snow'), sparks = new Particles(look, 'sparks', { count: 300 });
sparks.emit(hit, { count: 40, velocity: [0, 3, 0], spread: 2 });   // when something happens
snow.update(dt); sparks.update(dt); look.render(dt);               // each frame
```

- `snow`, `rain` and `dust` fill the air round the camera. `sparks` and `smoke` wait for `emit()`. Every number in `PARTICLES` can be changed.
- `snow.amount = .4` thins it out, for lighter weather or a phone.
- They do not collide: snow and rain also fall under a roof. Set `amount` to 0 when the player goes indoors.
- Street lamps do not light them; only the sun and the sky do.
- Many large, see-through puffs near the camera are the usual reason that particles are slow.

## Colour grade

```js
look.setGrade('golden');                                            // or cold, film, faded, neutral
look.setGrade({ warmth: .15, contrast: 1.05, shadows: [0, .01, .02] });
```

- Do it last. A grade cannot repair bad light, and it hides the fault while you look for it.
- Keep it small: contrast 0.9-1.1, saturation 0.8-1.1. Compare with `neutral` often.
- Check that enemies, pickups and text can still be told apart, also for colour-blind players.

## Abstract fire

```js
import { Fire } from './fire.js';
const fire = new Fire(look, { position: [0, 0, 0], size: 1, crackle: 2.6 });
fire.update(dt);                                                    // each frame
```

Smooth flames that fold and tear, twigs that glow from inside, and random cracks that flash and throw sparks. It lights what is near it.

- `colors` is hot, middle, cool: blue and violet make a magic fire.
- `detail: 130` gives about 270,000 triangles, for a fire seen up close. The default of 64 has a quarter of that. Tiers 0 and 1 draw every second step, which is a quarter again. For fires far away use 30 to 40.
- `fire.crack(1)` makes one big crack, for when something lands in it. `fire.sound(true)` adds the sound; browsers only allow it after a tap or a click. For a natural fire use `sparks` and `smoke` from `particles.js`.
