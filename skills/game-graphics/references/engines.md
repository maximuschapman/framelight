# The same look in other engines

Names move between versions. Check the project's version and its documentation before changing settings.

| Step | Unity (URP) | Unreal 5 | Godot 4 |
|---|---|---|---|
| HDR | HDR on in the URP asset, Linear colour space | On; check Mobile HDR for phones | Forward+ or Mobile renderer |
| Sun | One Directional Light, realtime or mixed | Directional Light with Sky Atmosphere | DirectionalLight3D |
| Shadows | Soft Shadows, 1-2 cascades on phones, short distance | Virtual Shadow Maps on PC; cascaded maps on phones | Shadow on, blur, 2 splits, short distance |
| Baked light | Lightmaps, light probes, baked occlusion | Lumen on PC and console; baked Lightmass on phones | LightmapGI, or SDFGI on PC |
| Sky and ambient | HDR sky, ambient from skybox | Sky Light with real-time capture off on phones | Sky in WorldEnvironment, ambient from sky |
| Haze | Fog, or a height-fog renderer feature | Exponential Height Fog | Fog with height and aerial perspective |
| Occlusion | SSAO at half size; off on low | SSAO or Lumen | SSAO; off on low |
| Finish | Volume: Bloom, Tonemapping ACES, Color Adjustments, Motion Blur | Post Process Volume: exposure limits, bloom, motion blur | Environment: tonemap ACES, glow; auto exposure in CameraAttributes |
| Sharpness | Render Scale with an upscaler, Adaptive Performance | Dynamic Resolution | scaling_3d_scale with FSR |
| Copies | GPU instancing, LOD Group, occlusion culling | Instanced static meshes, HLOD; Nanite on PC | MultiMesh, visibility ranges, OccluderInstance3D |

URP has no built-in auto exposure: set exposure by area with volumes, or add a renderer feature. Godot has no built-in motion blur. For either, `EXPOSURE` and `FINISH` in `kit/shaders.js` show the maths.
