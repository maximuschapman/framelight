# Lighting numbers and faults

Starting values for a realistic outdoor scene in low sun, tried in a real first-person game. Adjust by eye. For noon, overcast and night see `TIMES` in `kit/look.js`.

| What | Start with | Note |
|---|---|---|
| Sun height | 15-25 degrees | Lower gives longer shadows and more warmth |
| Sun colour (linear) | about 1 : 0.6 : 0.3 | Three to five times brighter than the shade |
| Shade | sky colour, blue | Never plain grey ambient light |
| Near shadow map | 1024-2048 px over 40-90 m | 2-5 cm per texel near the player |
| Shadow edge | about 3% of the distance to the caster | Sharp at the foot of a tree, soft at its tip |
| Haze density | 0.0001 per metre, halving about every 400 m up | Raise it for small worlds |
| Haze by colour | red 0.72, green 1, blue 1.55 | Distance turns blue, the sun turns gold |
| Bloom mix | 5-10% | Six half-size steps, no threshold |
| Exposure easing | about 0.6 s | Limit the range, so night stays night |
| Shutter | 1/60 s | Fixed in time, not in frames, or slow phones smear |
| Occlusion radius | 0.5 m, more with distance | Contact only; the bake does the large scale |
| Snow scattering | wrap 0.10, 0.17, 0.34 (r, g, b) | Shadow edges turn blue |

## What a picture is telling you

| You see | Usual cause |
|---|---|
| Flat, plastic look | Uniform ambient light, or roughness the same everywhere |
| Washed-out colours | sRGB applied twice, or tone mapping applied twice |
| Everything too dark or contrasty | A colour texture read as linear data |
| Normal maps look inside out | Green channel flipped (DirectX against OpenGL) |
| Objects float | No contact shadow: raise bias carefully, add occlusion, sink the base a few centimetres |
| Stripes on lit surfaces | Shadow bias too low; use normal bias first |
| Shadows shimmer when walking | Shadow box not moved in whole texels |
| White snow or sky | Exposure too high, or colour lost before tone mapping |
| Flickering bright dots | Sparks entering bloom: weigh the first bloom step by brightness |
| Hard line where shadows end | Fade the map out near its edge, over baked light |
| Far hills as sharp as near ones | No haze, or haze of one flat colour |

## Baking for a landscape

For a height map, march towards the sun for its visibility, march in 8-16 directions for open sky, then blur the sunlit ground for bounced light. Store the three numbers in one RGB texture. `kit/bake.js` does this. For rooms and towns, use the engine's lightmapper, or bake in Blender.

## Textures

Use photographed sets with a clear licence, such as CC0 sets from Poly Haven or ambientCG. Pack roughness, occlusion and height into one texture. Always use mipmaps and anisotropic filtering on ground.
