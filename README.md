# Turbine Hall

A walkable WebGL 2 study of late sunlight in a decommissioned turbine house. All architecture, machinery, wire runs, vegetation and debris are built in code. The scene uses local assets and has no external runtime dependencies.

## Explore

Select **Play tour** for a 48-second camera move. Scrub or pause the timeline, or choose **Explore** to start walking from the current point. The arrows on the title screen give four camera positions. The stair on the right of the first view leads up to the service gallery.

- Walk with WASD, hold Shift to move quickly, and look with the mouse or arrow keys. Escape returns to the menu.
- On touchscreens, move with the left thumb and look with the right. Tap the menu to pause.
- Press G for the indirect lighting comparison, V for shafts, R for wet reflections, B for lens effects, F for the flashlight, and L for the light panel. Press 1 through 4 at the menu to jump between views.
- Ambient sound is opt-in. The speaker button starts synthesized wind, transformer hum, droplets and footsteps.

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
4. **Camera.** The renderer in `src/render.js` uses half-float scene color, a log-luminance exposure meter, temporal exposure adaptation, bloom, lens distortion and a filmic SDR output curve. Small props use hemisphere fill and direct shading. The handheld light is a live spot without a secondary bounce simulation.

For a new bake run `npm run bake` and then rebuild. A smaller draft can be made with `RES=512 SAMPLES=12 npm run bake`. Both commands replace the map and layout together. The script uses installed Chrome through Playwright with the Metal backend on this Mac. Changing the room, important occluders or the sun direction requires a new bake. Camera changes do not.

## Verification

Run `npm test` with the production server running. Set URL to the preview's root HTTPS address to verify a remote instance instead. The tests compare the served files with dist byte for byte, exercise the stairs, tour, camera, mobile multitouch and lighting switches, check frame differences, and report browser and WebGL errors. The mobile check runs in Chrome emulation.

## Surfaces and credits

The original procedural scene uses [CC0 Poly Haven](https://polyhaven.com/license) scans. See `tools/surfaces.mjs` for asset identifiers and a repeatable download and conversion script. The originals cover weathered plaster, worn brick, two concrete surfaces, aged and corrugated metals, rough planks and the outdoor meadow panorama. Source notices for the runtime libraries and fonts are in `public/credits.txt`.
