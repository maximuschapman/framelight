# The three.js kit

Tested with three.js r180 and WebGL 2. It changes built-in materials through `onBeforeCompile`, so check it after a three.js upgrade.

```js
import { Look } from './look.js';
import { bakeHeightfield } from './bake.js';
import { Governor, Crowd } from './smooth.js';

const look = new Look(renderer, scene, camera, { time: 'sunset' });   // or 'noon', 'overcast', 'night'
look.apply(road, { reflect: true });                 // wet, polished or glassy: mirrors the scene
look.apply(leaves, { scatter: [.25, .35, .08] });    // light through leaves, skin or wax
look.apply(scene);                                   // haze and baked light for the rest
look.setOpen(.4);                                    // a street: 40% of the sky is open. 1 for a field, .1 indoors
// with a height map instead: look.setBaked(bakeHeightfield({ heights, n, size, sun }), { x: -size / 2, z: -size / 2 }, size);

const governor = new Governor(look);
addEventListener('resize', () => look.resize(innerWidth, innerHeight)); look.resize(innerWidth, innerHeight);
renderer.setAnimationLoop(t => { /* move things */ trees.update(camera); look.render(dt, player.position); governor.tick(dt); });
```

| Part | What it does |
|---|---|
| `Look` | Sun, sky, ambient light from the sky, haze, bloom, exposure, occlusion, motion blur, ACES, upscaling |
| `look.apply(object, { reflect, scatter, snow })` | Prepares standard, physical, Phong and Lambert materials. Call it again for anything added later. Apply special objects first, then the whole scene |
| `look.setTime(name, changes)` | Sun, sky, shade and exposure for a time of day. Pass your own object for an alien planet or a cave: see `TIMES` in `look.js` |
| `look.setSkyPhoto(texture, changes)` | A photographed HDR sky. Lights the scene, places the sun and colours the haze |
| `look.setGrade(name)` | Colour grade: `neutral`, `golden`, `cold`, `film`, `faded`, or your own numbers |
| `look.setOpen(sky, bounce)` | How much sky is open where there is no height map |
| `look.setSun(direction)` | New time of day. Bake again as well |
| `look.setTier(0-3)`, `look.setScale(k)` | Quality tier and sharpness. `Governor` calls these |
| `look.reset = true` | After a teleport or a camera cut, so the picture does not smear or fade |
| `bakeHeightfield` | Sun, sky and bounce for a height map. Run it behind a loading screen, or save the result as a picture |
| `snowRockMaterial` | In `terrain.js`. Ground with snow on the flat and photo rock on the steep. Use `look.apply(mesh, { snow: true })` with it |
| `wetRoadMaterial` | In `terrain.js`. Asphalt with puddles, and slush if wanted. Use `look.apply(mesh, { reflect: true })` with it |
| `makeSurface`, `vary` | In `noise.js`. Colour, normal and roughness maps from noise, and patches that hide tiling. `stones` presses gravel into the ground and `detail` keeps it sharp close up. Call `vary` before `look.apply` |
| `Mirror` | In `mirror.js`. A true mirror for one flat lake, ice or floor |
| `richGround`, `pebbles`, `grass` | In `ground.js`. Detailed soil in the game's own colour, with loose stones and grass on it |
| `glassWater` | In `mirror.js`. Calm water with a strong reflection, a cool tint and drifting ripples, in one call. `breeze: 0` makes it glass |
| `Fire` | In `fire.js`. An abstract camp fire with smooth flames, glowing twigs, crackling sparks, light and sound |
| `Particles` | In `particles.js`. Snow, rain, dust, sparks and smoke |
| `Lamps` | In `smooth.js`. Hundreds of street lamps, torches or signs from a small pool of real lights |
| `Crowd` | Many copies with levels of detail. Skips what is out of view |

How to use the last few, with examples and limits: `techniques.md`. What to do with the water, fire and ground a game already has: `elements.md`.

## Tiers

| Tier | For | What it has |
|---|---|---|
| 0 low | Older phones | Sun, one shadow map, sky, haze, bloom, exposure, ACES, motion blur |
| 1 medium | Newer phones, weak laptops | More pixels, 4x MSAA, ambient occlusion |
| 2 high | PC and console | Temporal anti-aliasing, reflections, sun shafts, coloured bounce light, second wide shadow map |
| 3 ultra | Strong graphics cards | The same with 4x MSAA, sharper shadows and up to twice the pixels |

Options for `Look`: `time`, `grade`, `sky`, `glow`, `exposure`, `mist`, `mistHeight` and `mistReach` (sun shafts), `wideReach` (second shadow map, metres), `sun`, `sunColor`, `sunPower`, `haze`, `hazeHeight`, `clouds` (0-1), `shadowReach` (metres), `shadowSoftness`, `bloom`, `gain`, `vignette`, `shutter` (seconds), `tier`.

Things to know

- Create the renderer with `antialias: false`. The kit smooths edges in its own target.
- Turn off the renderer's own tone mapping. `Look` does this, so do not turn it back on.
- Remove `scene.fog`, existing hemisphere or ambient lights, and other post-processing first.
- Materials with their own `onBeforeCompile` keep it. If its text depends on a setting, put that setting in `material.userData.key`.
- Your own `ShaderMaterial`s are left alone. Import `AIR` from `shaders.js` and call `haze()` as the last step.
- On tiers 2 and 3, moving objects are smoothed by comparing neighbouring pixels, not by their own motion. Very fast thin things can leave a faint trail.
- Reflections show only what is on screen. Elsewhere they fall back to the sky. `Mirror` does not have this limit.
- Transparent things take the motion of what is behind them.
- Motion blur follows the camera only, not moving objects.
- Set `castShadow` and `receiveShadow` on your meshes as usual.
