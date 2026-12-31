# Lessons from a real mobile web game

- **Blocky picture at speed.** Lowering the resolution and letting the browser stretch it gives blocks. Render small, then upscale with a sharp cubic filter to the full screen. A slowdown then looks soft, not broken.
- **Trees arriving late when moving fast.** Load further ahead in the direction of travel, by speed. Load less behind.
- **Shadows vanish when you turn.** Culling by the camera also removed the casters behind the player. Keep nearby casters whatever the view.
- **Moving things that change colour.** A random colour taken from an object's position changes when it moves. Store it with the object.
- **Drawn twice.** A near version and a far version of the same wall shown together flicker and cost double. The near one should hold only what the far one lacks.
- **Growing a world breaks old loops.** Doubling the houses made "check every house for every tree" slow. Look for all-against-all loops before adding content.
- **Dense is not always slower.** Nearby buildings hide what is behind them. Measure before cutting content.
- **One bad number.** The same build can measure 25% slower a minute later. Alternate old and new builds, and repeat.
- **Walking characters slide.** Tie the step to distance covered, not to time.
- **Small file, large memory.** A 1 MB JPEG of 4096 x 4096 takes about 85 MB on the graphics card with mipmaps. Compressed textures stay compressed.
- **First-time stutter.** Shaders compile when first drawn. Draw one of everything behind the loading screen.
- **Phone browsers.** Test rotation, safe areas, a locked screen and coming back to the tab. Sound needs a tap first.
