---
name: game-performance
description: Finds out why a game lags, stutters, looks pixelated, runs hot or crashes from memory, and fixes it with measurements - frame budgets, draw calls, culling, instancing, levels of detail, texture and memory use, streaming, and resolution that adapts to the device. Use when someone says a game is laggy, slow, choppy, blocky, heavy on RAM or slow to load, wants it to run on phones or older hardware, or before and after adding graphics or content.
---

# Game performance

Measure, change one thing, measure again. Most guesses about slow games are wrong.

## 1. Set the budget

60 fps is 16.7 ms a frame, 30 fps is 33.3 ms. Aim for about 70% of that, because phones slow down as they warm up. Ask which device is the oldest that matters, or pick a mid-range phone from four years ago and say so.

Rough starting limits for a phone browser game, to be checked on a device: 300-500 draw calls, 1-1.5 million triangles including shadows, 300-400 MB in total.

## 2. Measure

Use the engine's profiler (Unity Profiler, Unreal Insights, Godot's debugger). For a web game:

```
node scripts/measure.mjs http://localhost:8080/ --shot now.png
node scripts/measure.mjs http://localhost:8080/old/ http://localhost:8080/new/
```

The page must set `window.__game = { renderer, frame(dt) }`. Given two addresses, the script measures them in turn, because one run after another can differ by a quarter for no reason. Trust a difference only if it shows in every round.

Measure the busiest place, the longest view, fast movement and the first ten seconds. Measure memory after a few minutes of play as well as at the start.

**Find which side is slow.** Halve the resolution. If the frame gets much faster, pixels are the problem. If not, it is draw calls, geometry or game code.

## 3. Fix, in this order

**Pixels**
1. Cap the pixel ratio (1.5-2 on phones) and let resolution follow the frame time.
2. Reduce full-screen passes: join them, and run occlusion and bloom at half size or less.
3. Reduce overdraw: draw solid things front to back, and cut down large transparent areas.

**Draw calls and geometry**
1. Do not draw what cannot be seen: frustum, distance, then occlusion by hills and buildings.
2. Instance repeated things. Merge static things in chunks of 40-250 m, so culling still works.
3. Use two or three levels of detail. Most of the gain is in the far ones.
4. Redraw the wide shadow map every few frames. Draw only near casters into the near one.

**Game code**
1. Create nothing in the frame loop: no new vectors, arrays or closures. Garbage collection shows up as stutter.
2. Put collision, trees and houses in a grid. A loop over everything is fine until the world grows.
3. Update far-away things less often, or not at all.
4. Spread streaming over frames, with a time limit per frame. Load further ahead when the player moves fast.

**Memory**
1. Use GPU-compressed textures (ASTC, or KTX2 with Basis). A JPEG is small to download but takes full size in memory.
2. Halve texture sizes before cutting anything else. Free what is out of reach.
3. Build repeated detail from data while loading. Do not ship it as geometry.

`references/lessons.md` lists mistakes that are easy to make and hard to spot.

## 4. Adapt to the device

Guess a tier at start, then correct it from real frame times. Lower sharpness in small steps first, and drop a quality tier only at the limit. If fewer pixels do not help, restore the sharpness, because the limit is elsewhere. Ignore the first frames and single long ones. `Governor` in `../game-graphics/kit/smooth.js` does this for three.js, and its logic is easy to port.

## 5. Report honestly

Give before and after numbers with the place and the device. A computer without a graphics card can compare two builds, but cannot say what a phone will do. If nobody ran it on a real device, say so.
