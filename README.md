# Turbine Hall

[Walk through the hall](https://turbine-hall.vercel.app/) · [Inspect the turbine](https://turbine-hall.vercel.app/?view=5)

[![The turbine house in late sunlight, rendered in the browser](public/hall.jpg)](https://turbine-hall.vercel.app/?view=5)

A walkable Three.js study of late sunlight in a decommissioned turbine house. Code builds the architecture, machinery, cables, vegetation and debris. The app serves its own assets and requires WebGL 2 with floating-point render targets.

## Explore

Select **Play tour** for a 48-second camera move. Scrub or pause the timeline, or choose **Explore** to start walking from the current point. The arrows on the title screen cycle through five views. The stair on the right of the first view leads up to the service gallery.

- Walk with WASD, hold Shift to move quickly, and look with the mouse or arrow keys. Escape returns to the menu.
- On touchscreens, move with the left thumb and look with the right. Tap the menu to pause.
- Press 1 through 5 at the menu to jump between views. Share a starting position by adding `?view=5` to the URL.
- Ambient sound is opt-in. The speaker button starts synthesized wind, transformer hum, droplets and footsteps.

Open **Light & lens** with the sliders button or press **L**. In the fifth view, switch off metal reflections to see the window highlights disappear from the elbow pipe. Toggle ambient occlusion to see where the machine meets its plinth.

| Key | Effect |
| --- | --- |
| M | Metal reflections |
| O | Ambient occlusion |
| R | Wet floor reflections |
| G | Bounced light |
| V | Light shafts |
| B | Lens effects |
| F | Flashlight |

## Run and rebuild

Use a current Node.js LTS with npm. The lightmap and geometry are included with the project, so viewing does not require baking.

```sh
npm ci
npm run dev
```

For production, run `npm run build` and serve the resulting `dist` directory. The build makes a smaller set of textures for touchscreens. `npm run serve` uses loopback port 18536 by default. Change the PORT environment variable if running another copy.

## How light travels through the hall

1. **Indirect diffuse light.** The offline tool in `tools/trace.js` uses [Three Lightmap Baker](https://github.com/Ibrahim-3d/three-lightmap-baker) in GPU-accelerated Chrome. It unwraps the walls, slab, service gallery and roof from `src/building.js`. Simplified opaque casters represent static props. The bake uses 96 accumulation passes with four hemisphere rays per pass and up to three bounces. The filter compares world positions and normals to avoid averaging across surfaces. Only indirect light is exported, including skylight. The 1024² map uses square-root RGB encoding in a lossless WebP. The chart UVs and receiving geometry are stored in the matching layout.json.
2. **Sun and air.** Three.js shades the sunlight live. [Three Good Godrays](https://github.com/Ameobea/three-good-godrays) marches the sun's depth map to produce the visible beams. The map is cached because the architecture and sun are fixed. The same depth data controls the suspended dust and lens flare.
3. **Water.** A second camera mirrors the scene across the floor. The floor shader in `src/surfaces.js` combines this view with a spatial wetness mask, normal perturbations, spreading ripples, roughness-dependent blur and angle-dependent Fresnel reflection.
4. **Metal.** At startup, [the reflection probe](src/metals.js) captures the sunlit hall from the centre aisle and prefilters it for different roughness values. Each reflected ray intersects a box around the hall to locate the appropriate window or wall. This approximates parallax on long pipe runs. The capture is static, so moving objects and changes to the flashlight are absent from it. Rust, enamel, brass and machined steel receive different surface treatments. The rounded shoulders of the flanges are part of the geometry.
5. **Ambient occlusion.** [The ground bake](tools/ground.js) traces visibility up to 1.25 metres from the floor using 256 cosine-weighted directions. It anchors shadows to cables, barrels and debris even outside the camera view. [The live pass](src/occlusion.js) estimates nearby occlusion from the depth buffer, filters across similar depths and protects bright highlights. It runs before the light shafts. Quality settings change its resolution and sample count.
6. **Camera.** The renderer in `src/render.js` uses half-float scene color, a log-luminance exposure meter, temporal exposure adaptation, bloom, lens distortion and a filmic SDR output curve. The handheld light is a live spot without a secondary bounce simulation.

## Rebuild lighting

The baking tools use installed Chrome through Playwright. They were tested with the Metal backend on macOS. Run the relevant bake before rebuilding the site.

- Run `npm run bake` after changing the room, major occluders or sun direction. For a smaller draft, use `RES=512 SAMPLES=12 npm run bake`. Both commands replace the lightmap and UV layout together.
- Run `npm run bake:ao` after changing the placement or shape of objects near the floor. This replaces `public/ground.webp`.
- Camera changes require neither bake.

## Verification

Run `npm test` with the production server running. Set URL to the preview's root HTTPS address to verify a remote instance instead. The tests compare the served files with dist byte for byte, exercise the stairs, tour, camera, mobile multitouch and lighting switches, check frame differences, and report browser and WebGL errors. The mobile check runs in Chrome emulation.

## Surfaces and credits

The original procedural scene uses [CC0 Poly Haven](https://polyhaven.com/license) scans. See `tools/surfaces.mjs` for asset identifiers and a repeatable download and conversion script. The originals cover weathered plaster, worn brick, two concrete surfaces, aged and corrugated metals, rough planks and the outdoor meadow panorama. Source notices for the runtime libraries and fonts are in `public/credits.txt`.
