# Framelight

A Claude Code plugin that helps you make any 3D game look good and run smoothly: cities, forests, dungeons, racing tracks, snow. It scales from PC and console quality down to phones.

![Three scenes: on the left rough prototypes with flat colours and boxes, on the right a rainy city at night, the same street at sunset, and a snowy village](docs/compare.jpg)

*Before: rough prototypes, as most games start, with flat colours, simple shapes and no shadows. After: the same places and cameras once the skill's steps are done. That includes photo textures and better models as well as the kit's lighting, so not all of the difference comes from the lighting alone. All "after" pictures are drawn live by the kit in a browser, on its ultra tier.*

## What you get

- **`game-graphics`**: a step-by-step way to light a game at any time of day. Soft shadows, bounce light, reflections, sun shafts, HDR sky and haze, temporal anti-aliasing, bloom, auto exposure, ACES and motion blur.
- **Water, fire and ground for any game**: when your game has a lake, a fire, bare ground, rain or snow, the skill finds them and gives them the look of the lake demo below, and leaves your gameplay alone. Ready code for three.js, building instructions for Unity, Unreal and Godot.

  ![A rough game with flat green ground, plain blue water and an orange cone for a fire, and the same game after: detailed grass, a reflecting pond and a burning camp fire](docs/any-game.jpg)

- **Twelve techniques, explained**: procedural noise, normal maps, roughness maps, ambient occlusion, HDRI sky, soft shadows, planar reflection, subsurface scattering, particles, volumetric light, motion blur and colour grade, with what each one costs.
- **`game-performance`**: finds out why a game lags and fixes it, with measurements before and after.
- **A three.js kit**: ready code for all of the above, with resolution that adapts to the device.
- **Notes for Unity, Unreal and Godot**: which settings give the same look.

## Install

In Claude Code:

```
/plugin marketplace add maximuschapman/framelight
/plugin install framelight@framelight
```

Then ask for what you want, for example:

- "Make my game look better": it finds the water, fire, ground and weather by itself
- "Make my racing game look like a wet city at night"
- "Give my forest level late afternoon light"
- "My game lags on phones, find out why"
- "There is not much detail on the ground, add stones, pebbles and grass"
- "Make the water reflect like glass"
- "Make the reflection strong, but keep it looking like water"
- "Make the fire and the twigs in it abstract"
- "Make the fire smooth and crackling, with sparks flying out"
- "Add falling snow, or rain at night"
- "Light my scene with this HDRI sky photo"
- "Give the whole game a golden colour grade"

Or call a skill by name: `/framelight:game-graphics` or `/framelight:game-performance`.

## Try the demo

```
cd skills/game-graphics/kit
python3 -m http.server 8080
```

Open one of these and drag to look around:

- http://localhost:8080/city.html: a city street, with night, sunset, overcast and noon
- http://localhost:8080/demo.html: a snowy village
- http://localhost:8080/lake.html: a calm, mirroring lake with an abstract camp fire, made without picture files. Change the light, weather and colour grade, or open your own `.hdr` sky

The first two have a button that switches between before and after.

![The lake demo at sunset, and at night in the rain](docs/lake.jpg)

## Good to know

- The kit is tested with three.js r180 in Chromium, on a computer without a graphics card. Its speed has not been measured on a real graphics card, console or phone yet.
- The Unity, Unreal and Godot notes are guidance. There is no ready code for those engines.
- The scenes are examples. Your game does not need snow, roads or a city to use the kit.

## Licence

MIT. The photo textures in `skills/game-graphics/kit/demo-assets` come from ambientCG and Poly Haven and are CC0; the branch picture was made for this project.
