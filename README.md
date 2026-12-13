# Turbine Hall

[Day](https://turbine-hall.vercel.app/) · [Night](https://turbine-hall.vercel.app/?night) · [Sodium only](https://turbine-hall.vercel.app/?night&look=sodium) · [Neon](https://turbine-hall.vercel.app/?night&look=neon&view=5) · [Moonlight](https://turbine-hall.vercel.app/?night&look=moon)

## [The Sounding](https://turbine-hall.vercel.app/sounding/)

*We buried my brother on Tuesday. On Friday he telephoned the pump house.*

A short, standalone first-person horror game at `/sounding/`. Headphones help you locate sounds in the dark. All clues needed to finish are also on screen. The lighting study is still at `/`.

Walk with WASD, look with the mouse or arrow keys, and press E to interact or climb. Shift runs, Space jumps, and F switches your flashlight. T points you toward the next objective. Escape pauses the game and shows a clue. On touchscreens, move with your left thumb, look with your right, and tap the compass for directions. You can revisit the final choice after either ending.

The game shares the hall, cave, movement and reflection passes with the demo. Its [story and encounters](src/sounding/story.js), [soundscape](src/sounding/audio.js), [creature](src/sounding/visitor.js) and [shore](src/sounding/shore.js) load only on the game route. The soundscape builds positional cues and reverb in Web Audio after the opening click.

## Below the hall

Start at [the breach](https://turbine-hall.vercel.app/?night&view=6) and choose **Jump in**, or follow the main aisle from the entrance until you reach the broken floor. The drop ends in shallow water 14 metres below the machinery. Follow the glowing growths along the rocks, or wade down the centre and climb the two steps at the far end. The yellow ladder below the opening leads back to the hall.

- **Space** jumps. Face the opening when the **Jump in** prompt appears for an assisted leap.
- **E** pulls you onto a ledge or starts climbing a nearby ladder. Press **Space** to let go.
- On a phone, use the up arrow to jump and tap the action that appears near a ledge or ladder.
- Back in the hall, you can jump or clamber onto cable reels, drums and stacked pallets.

<details>
<summary>See what waits below</summary>

[![A burning eye behind mineral ribs, mirrored in the flooded cavern](docs/hollow.jpg)](https://turbine-hall.vercel.app/?night&view=7)

</details>

[![Amber lanterns, cyan work lights and red signal lamps reflected in the flooded turbine hall](docs/night.jpg)](https://turbine-hall.vercel.app/?night)

A walkable Three.js lighting study in a decommissioned turbine house. Code builds the architecture, machinery, light fixtures, cables, vegetation and debris. The app serves its own assets and requires WebGL 2 with floating-point render targets.

## Mix the night lights

Select **Night** or press **N**. Open **Lights** with the three colored dots or press **C**. Tap a swatch to change its color and use the slider to dim or brighten that circuit. **Default** restores the original mix. The URL keeps your colors, dimmer levels and selected camera view so you can share a setup.

Try [the turbine close-up](https://turbine-hall.vercel.app/?night&view=5). Turn down the work lights to see the cyan highlight leave the curved pipe and the beams fade behind the fan. Switch to **Moon** to turn off all three circuits, then use the flashlight to inspect the room.

[![The turbine house in late sunlight, rendered in the browser](public/hall.jpg)](https://turbine-hall.vercel.app/?view=5)

## Explore

Select **Play tour** for a 48-second camera move through the hall. Scrub or pause the timeline, or choose **Explore** to start walking from the current point. The arrows on the title screen cycle through seven views. The stair on the right of the first view leads up to the service gallery.

- Walk with WASD, hold Shift to move quickly, and look with the mouse or arrow keys. Escape returns to the menu.
- On touchscreens, move with the left thumb and look with the right. Tap the menu to pause.
- Press 1 through 7 at the menu to switch views. View 6 looks into the shaft. View 7 starts underground.
- Ambient sound is opt-in. The speaker button starts synthesized wind, transformer hum, droplets and footsteps. At night, the fluorescent tubes hum in stereo as you walk past.

Open **Light & lens** with the sliders button or press **L**. In the fifth view, switch off metal reflections to see the window highlights disappear from the elbow pipe. Toggle ambient occlusion to see where the machine meets its plinth.

| Key | Effect |
| --- | --- |
| N | Day or night |
| C | Night light mixer |
| M | Metal reflections |
| O | Ambient occlusion |
| R | Wet floor reflections |
| G | Bounced light |
| V | Light shafts and local haze |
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
4. **Metal.** [The reflection probe](src/metals.js) captures each sky from the centre aisle on first use and prefilters the hall for different roughness values. A reflected ray intersects a box around the hall to approximate parallax on long pipe runs. Switchable lights add specular highlights directly. The fluorescent tubes use the point along their length closest to the reflected ray. Rust, enamel, brass and machined steel receive different surface treatments.
5. **Ambient occlusion.** [The ground bake](tools/ground.js) traces visibility up to 1.25 metres from the floor using 256 cosine-weighted directions. It anchors shadows to cables, barrels and debris even outside the camera view. [The live pass](src/occlusion.js) estimates nearby occlusion from the depth buffer, filters across similar depths and protects bright highlights. It runs before the light shafts. Quality settings change its resolution and sample count.
6. **Camera.** The renderer in `src/render.js` uses half-float scene color, a log-luminance exposure meter, temporal exposure adaptation, bloom, lens distortion and a filmic SDR output curve. The handheld light is a live spot without a secondary bounce simulation.
7. **Night lighting.** [The fixtures](src/fixtures.js) share positions with the light sources. [The lighting shader](src/local-light.js) uses 16 fixed spotlights with cached shadows in a single depth atlas and 10 unshadowed point lights for nearby spill and small bulbs. The existing indirect lightmap gets a dim blue tint for moonlight. Local bounce is an approximation sampled just off each surface.
8. **Colored beams.** On the first night frame the GPU builds a 3D texture of shadowed light intensity. Each channel stores a separate circuit. [The haze pass](src/haze.js) integrates that light along each view ray up to the nearest surface and uses depth to keep silhouettes sharp. The same field lights drifting dust. Changing a swatch or dimmer updates the scene without rebuilding the volume or shadow maps.

## The cavern

[The floor mesh and collision code](src/chasm.js) share one jagged outline. The renderer triangulates the slab around that outline and interpolates its existing lightmap coordinates. The player falls continuously through the opening. The [movement controller](src/motion.js) takes short physics steps to keep jump height and landing behaviour consistent across frame rates.

[The cave generator](src/cavern.js) builds the chamber, rock shelves, rib arches, filaments, and a convex eye with moving lids. [The shaders](src/cave-materials.js) use the player's position to steer the pupil and dim the surrounding rock during a blink. The hall puddles and underground water share a reflection buffer. Its camera switches to the lower waterline during the descent.

## Rebuild lighting

The baking tools use installed Chrome through Playwright. They were tested with the Metal backend on macOS. Run the relevant bake before rebuilding the site.

- Run `npm run bake` after changing the room, major occluders or sun direction. For a smaller draft, use `RES=512 SAMPLES=12 npm run bake`. Both commands replace the lightmap and UV layout together.
- Run `npm run bake:ao` after changing the placement or shape of objects near the floor. This replaces `public/ground.webp`.
- Camera changes require neither bake.

## Verification

Run `npm test` with the production server running. Set URL to the preview's root HTTPS address to verify a remote instance instead. The tests compare served files with dist byte for byte and exercise the stairs, tour, camera, mobile multitouch and lighting switches. They also check jump and climb physics at four frame rates, the descent and return by ladder, custom mix links, daylight restoration and reflection stability on both floors. The mobile check runs in Chrome emulation.

Run `npm run test:sounding` against the same production server to play through the game in desktop and touch Chrome. The walkthrough tests a wrong switch order, capture and recovery, evasion, the climb, and both endings. It advances the game clock between inputs so the tests can cover timed events quickly.

## Surfaces and credits

The original procedural scene uses [CC0 Poly Haven](https://polyhaven.com/license) scans. See `tools/surfaces.mjs` for asset identifiers and a repeatable download and conversion script. The originals cover weathered plaster, worn brick, two concrete surfaces, aged and corrugated metals, rough planks and the outdoor meadow panorama. Source notices for the runtime libraries and fonts are in `public/credits.txt`.
