# Water, fire, ground and weather in any game

When a game has one of these, give it this look without waiting to be asked for each one. `kit/lake.html` is the picture to aim for. Look for them by eye in the running game and by name in the code (`water`, `lake`, `sea`, `river`, `fire`, `torch`, `flame`, `ground`, `terrain`, `floor`, `grass`, `rain`, `snow`, `smoke`), then list what you found and what each one will become.

## What each one becomes (three.js)

| In the game | Replace it with | It is right when |
|---|---|---|
| Lake, pond, calm sea, pool | `glassWater(look, mesh)` | The shore stands upside down in it, clearly, and it still moves and has a colour of its own |
| River, rough sea, water on a slope | `look.apply(mesh, { reflect: true })` with a moving normal map | It flows the right way. A mirror needs a flat surface |
| Camp fire, torch, brazier | `new Fire(look, { position, size })` | You cannot count its sides, it crackles, and it lights what is near it |
| Many small torches or candles | One `Fire` with `detail: 30` close by, a small emissive flame and `Lamps` for the rest | The frame time does not climb with each one |
| Bare ground, soil, shore, path | `richGround(look, mesh, { water })`, then `pebbles` and `grass` near the player | There is something to see when you look at your feet |
| Lawn, meadow | `richGround(look, mesh, { stones: 0 })` and more `grass` with a green `color` | It is not one flat green |
| Road, pavement, rock, snow | `wetRoadMaterial`, `snowRockMaterial` in `terrain.js` | |
| Rain, snow, dust, smoke, sparks | `new Particles(look, 'rain')` and so on | It shows by day and by night, and does not fall indoors |
| Leaves, skin, wax, ice | `look.apply(mesh, { scatter })` | Light comes through the thin parts |

```js
const mirror = glassWater(look, lake, { breeze: .35 });                       // 0 is glass, 1 a light wind
const fire = new Fire(look, { position: torch.position.toArray(), size: .5 }); torch.visible = false;
richGround(look, terrain, { water: lake.position.y });                         // keeps the colour the game gave it
grass(look, { heightAt, x: 0, z: 0, width: 30, depth: 30, likely: (x, z, y) => y > .3 ? 1 : 0 });
look.apply(scene);                                                             // last: everything that is left
// each frame, before look.render(dt): fire.update(dt); rain.update(dt); the water moves by itself
```

## Keep the game as it is

- Swap how a thing looks, not the thing. Keep the same object where code looks it up, and leave collision, damage zones, triggers, names and saved positions alone. Hide an old flame with `visible = false`; do not delete it while something still points at it.
- `glassWater` and `richGround` replace the material. If the game changes that material later, such as turning water to lava, carry that over. `richGround` also writes new texture coordinates.
- Remove old water shaders, `Reflector` and `Water` objects, flame sprites and fog that this replaces, so nothing is drawn twice.
- One `glassWater` for the water the player looks at most. Others get `{ reflect: true }`.
- Keep the game's style and colours. For cartoon or pixel art, ask before you change the look of anything, and offer the parts that suit it: tint, ripples, crackle and sparks work in most styles. In a magic or alien world use `tint` and `colors`.
- Water, grass and fire must not hide enemies, pickups or the edge of a ledge.

## Smooth on a phone

A phone from 2021 drew the lake demo at 53 frames per second on tier 1, at 90% sharpness. Add one thing at a time and measure after each. Use `new Governor(look, { min: .68, slack: 1.05 })` to hold 60. If it is still slow: a smaller `size` for the mirror, less grass, fewer large smoke puffs, then a lower tier.

## The same in other engines

There is no ready code for these, only what to build. Check names against the project's version.

| | Unity | Unreal 5 | Godot 4 |
|---|---|---|---|
| Calm water | Shader Graph: planar reflection texture, two slow normal maps moving in different directions, a noise mask so ripples come in patches, a blue-green tint | Single Layer Water with Lumen or planar reflections; the same two normals and mask | A shader with a mirrored SubViewport camera or a ReflectionProbe; the same two normals and mask |
| Fire | Dense mesh moved by noise that climbs, hot in the middle and red at the rims, additive sparks, flickering light | The same in a material with World Position Offset; Niagara for sparks | The same in a spatial shader; GPUParticles3D for sparks |
| Ground | Terrain layers with a detail map close up, GPU instanced pebbles and grass | Landscape material with near detail, Foliage or grass types | Detail texture near the camera, MultiMesh pebbles and grass |

The maths is in `VS` and `FS` in `kit/fire.js`, `glassWater` in `kit/mirror.js` and `vary` in `kit/noise.js`.
