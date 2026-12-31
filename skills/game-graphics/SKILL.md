---
name: game-graphics
description: Upgrades the lighting and rendering of a game - one main light with soft shadows, bounce light and ambient occlusion, HDR sky and haze, reflections, sun shafts, temporal anti-aliasing, PBR textures, light through skin, leaves or snow, HDRI skies, procedural noise, planar mirrors and glass-like water, detailed ground, abstract fire, particles such as snow, rain and sparks, colour grading, ACES tone mapping, auto exposure, bloom and motion blur, for any setting, time of day and genre - without breaking gameplay or the frame rate. Use when someone wants a game to look better, more realistic, cinematic or less flat, asks for better lighting, shadows, sky, water, fire, ground, grass, weather, fog, bloom or tone mapping, or starts a 3D game that should look good. Has ready code for three.js and notes for Unity, Unreal and Godot.
---

# Game graphics

Good lighting does more for a game than more detail. This skill gives a scene one coherent light, then a camera-like finish, inside a frame budget.

## Ground rules

- Work in the existing project. Do not rebuild the game, and do not replace features with placeholders.
- Do not assume the engine, the setting or the device. A racing game, a dungeon and a farm need different light. Find out first.
- If the game has its own art style, such as cartoon or pixel art, keep it. Use the parts that suit it, not all of them.
- Change one stage at a time. After each: run the game, take a picture from the same spots, measure, and keep a version that works.
- Judge pictures, not code. Open every screenshot and say what is wrong with it.
- Tell the person what you have not tested, such as a real phone, console or graphics card.

## 1. Inspect

Find the engine and version, the render path, how materials and textures are loaded, what the camera does, and which devices matter. Pick three to five fixed viewpoints (wide, close, into the sun, in shade, busiest place). Take "before" pictures and measure them with the `game-performance` skill. List any water, fire, ground, grass, weather and smoke you find. Say in a few lines what you will change, then begin.

## 2. Light, in this order

Each step depends on the one before, so do not start with bloom.

1. **Linear and HDR.** Colour textures are sRGB, data textures (normal, roughness, AO) are linear, and the scene renders to a half-float target. If this is wrong, nothing later will look right.
2. **One main light.** Outdoors by day, a sun 15-25 degrees up with a warm colour is the easiest way to a good picture. At night use a faint cool moon and let lamps and signs do the work. Indoors use the windows or the strongest lamp. Only the main light needs shadows everywhere. Light the shade from the sky, so shade is cooler than sunlight. Remove leftover fill lights and flat ambient light.
3. **Soft shadows.** One tight map round the player, moved in whole texels so edges do not crawl. Use baked light beyond it.
4. **Baked bounce light and occlusion.** Store sun visibility, open sky and bounced light once. It costs one texture read and reaches the horizon. Where there is no height map (streets, forests, rooms), set how open the sky is there. Skipping this is the usual reason a street looks flat by day.
5. **HDR sky and haze.** The haze takes its colour from the sky in that direction, thins with height, and loses blue first. This gives distance.
6. **Materials.** Photographed PBR sets with normal and roughness maps, at one believable scale. Break up tiling with a second, larger scale or with noise. Give skin, leaves, wax and snow some light through the surface. Wet or polished ground should mirror the scene. One flat lake or floor can have a true mirror. Never leave the ground bare near the player: stones, grain close up, pebbles, grass.
7. **PC and console extras.** Once the rest is right: temporal anti-aliasing, screen-space reflections, sun shafts, one bounce of coloured light and a second, wide shadow map. Skip these on phones.
8. **Air.** Snow, rain, dust, sparks or smoke, where the place calls for it. Few and small beats many and large.
9. **Finish.** Bloom from the real HDR values with no threshold and a small mix (5-10%), auto exposure eased over about a second, ACES, a light vignette, then camera motion blur with a 1/60 s shutter. If players notice the bloom or the blur, there is too much. A light colour grade comes last of all.

Read `references/lighting.md` for numbers, common faults and how to recognise them in a picture. Read `references/techniques.md` when someone asks for noise, normal or roughness maps, an HDRI sky, planar reflection, particles or a colour grade: it has the steps, the cost of each and what to turn off first.

## 3. Water, fire, ground and weather

If the game has any of these, upgrade them as part of the job, without waiting to be asked for each one: calm water becomes a strong, tinted, gently rippling mirror, fire becomes smooth, crackling flames with sparks and light, and bare ground gets stones, pebbles and grass. Follow `references/elements.md`. It says what to use for each, how to keep the gameplay untouched, and what to build in Unity, Unreal and Godot. If the person asked for only one thing, do that one and offer the rest.

## 4. Apply it

- **three.js:** use the kit in `kit/`. Copy `look.js`, `shaders.js`, `bake.js` and `smooth.js` (and, if needed, `terrain.js` for roads or mountains, `noise.js` for surfaces without files, `ground.js` for soil, pebbles and grass, `mirror.js` for water, `fire.js` for fire, `particles.js` for weather and smoke; `mirror.js`, `ground.js` and `fire.js` also need `noise.js`, `mirror.js` needs `ground.js`, and `fire.js` needs `particles.js`) into the project and follow `references/threejs-kit.md`. Two working examples go from rough prototype to finished scene: `kit/city.html` (a city street at four times of day, in rain or dry) and `kit/demo.html` (a snowy village). A third, `kit/lake.html`, shows glass-still water, detailed ground, an abstract fire, noise surfaces, particles, sky photos and grades.
- **Unity, Unreal, Godot:** read `references/engines.md` for the matching settings.
- **Anything else:** port the GLSL in `kit/shaders.js`. It is plain and has no dependencies.

## 5. Check

- Same viewpoints, before and after, side by side. If the game runs on phones, look at them at phone size as well.
- Look for: grey blacks, white ground or sky with no colour, shadows that swim when the camera moves, objects that seem to float, visible tiling, haze that hides the game, text that is hard to read on the new background.
- Walk through the game and confirm that every feature still works.
- Measure again. If the frame is over budget, use `game-performance` before adding anything.

`references/brief.md` is a brief to paste into a project when someone wants to state the whole goal at once.
