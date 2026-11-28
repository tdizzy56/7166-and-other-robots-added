# Graphics overhaul plan

Goal: make the live sim look like the FRS reveal videos (low golden-hour sun, long soft shadows, a real sky, warm/cool contrast, reflections, a little bloom and grade), as an optional "Graphics" tab in the mod menu, without touching physics. Written 2026-11-28 against game build `4ed1b885`, extension v0.7.0. Background on the extension and how it patches the game: [`KNOWLEDGE-BASE.md`](KNOWLEDGE-BASE.md).

Labels: **read** = seen in the game's code; **assumed** = not verified yet.

---

## 0. Status (2026-11-28): phases 0, 2 and 3 done, phase 1 and 6 sliders done

Phase 3 (bloom and colour grading), added after the paragraphs below: one combined pass in `tools/ext-gfx.js` (`makePost`, called through `__nixGfxPostApply` from the patched scene effect): a soft-knee bright-pass on the linear HDR scene, a 5-level downsample chain, a tent-filter upsample chain (bloom, with strength, threshold and radius), then the grade in the same final shader: white balance (warmth), shadow/highlight tints (split toning, with an amount), saturation, contrast around mid grey, and a vignette. The game's own tone mapping (Neutral) and sRGB conversion run after it. Settings are live like the rest (menu sliders for Bloom, Saturation, Contrast, Warmth, Vignette). With bloom 0 and a neutral grade the wrapper is bypassed and the scene renders exactly as in phase 2. Measured: still the 144 fps display cap with the golden look. Golden hour has a warm-highlight / cool-shadow grade and a moderate bloom, Daylight a light touch. Not done: contact shadows, per-part robot materials, photo mode, video export, motion blur, ambient occlusion.

Phase 2 and the sliders (added after the paragraph below): when Graphics is on, the game's two environment maps (the general one and the one metals use) are built from our sky (`tools/ext-gfx.js`: `__nixGfxSky`, `__nixGfxEnvKey`) instead of its studio scenes; a gain (`envGain`) makes the sky bright enough as a light source (a plain sky is dim in linear light, and without the gain the floor and robots went muddy). The cinematic ground now gets the same environment, and the light probe uses the sky too. Settings changes re-render the scene live (`nix-gfx` event and a settings revision in the scene's effect dependencies); the sky environment rebuilds when something it depends on changes. The menu has sliders for sun direction and height (the shadow light follows the sun with the game's 4/15 degree relation), sun strength, exposure, sky light and haze distance, a Custom look, and Reset. Measured: the match still runs at the 144 fps display cap with the golden look. Not done: bloom/grade, contact shadows, per-part robot materials, photo mode, video export.

### Earlier status (phase 0)

The cinematic path is switched on by the mod and looks like the reveal videos' lighting (low warm sun, shadows across the
whole field, a real sky gradient). It ships behind a **Graphics** switch in the mod menu with two looks, Golden hour and
Daylight; with it off the scene renders the vanilla values (gated in every patch, so nothing leaks).

- New: `tools/ext-gfx.js` (settings object `globalThis.__nixGfx`, read from `localStorage.nixGfx` / `<html data-nix-gfx>`),
  `tools/gfx-presets.js` (one source for the presets), `tools/gfx-shot.js` (before/after shots + frame times).
- Patches (in `mod-build.js`, verified in `08a891ncfq0rr.js`): the `cinematic` prop, the sun/shadow-light directions,
  the shadow camera fitted to the field (the game's own cinematic branch), tone mapping/exposure, the empty sky
  `ShaderMaterial` replaced by a gradient + sun-disc shader with per-frame uniforms, hemisphere/ambient/sun colours and
  intensities, fog, background, ground material and environment intensity. Nine edits, all shape-matched.
- Menu: Graphics on/off + look selector, saved under `chrome.storage.local.nixGfx`; the bridge mirrors it to the page.
  Changes apply on the next page reload.
- Measured (Edge 1280x760, RTX 4060 laptop, headless extension run): the match runs at the 60 fps cap with the golden
  preset; no console errors; the setup preview is untouched (it uses a separate studio renderer, so it is a good
  regression shot). Shots in `results/gfx/{off,golden,daylight}/`.
- Not done yet: live sliders, sky-derived environment reflections, bloom/grade, contact shadows, photo mode. The next
  step is phase 2 (sky-derived PMREM environment) and then sliders in the menu (phase 1/6).

Usage: mod menu -> Graphics -> Golden hour -> Reload page. Automated:
`node tools/gfx-shot.js --preset golden` (or `off`, `daylight`) writes `results/gfx/<preset>/`.

---

## 1. What the game does today (read)

**Renderer.** three.js through react-three-fiber. The match canvas (chunk `08a891...`, the match component) is created with `shadows:"percentage"` (PCF), `gl:{antialias:true, powerPreference:"high-performance"}`, camera fov 60 / near 0.05 / far 120, `dpr` from the quality tier. Tone mapping is set in the scene component: `toneMapping = 7` (**Neutral**, Khronos PBR Neutral), exposure 1. The bundled three.js is recent and contains a post-processing hook (`renderer.setEffects`), but **it is unusable here**: it needs a renderer created with half-float output, and the game creates its renderer with the default 8-bit output, so `setEffects()` only logs a warning. Post-processing therefore wraps `renderer.render` itself (phase 3).

**Quality tiers** (chunk `2z9ul4n...`, localStorage `frc-sim.graphics`: `auto|low|medium|high`):

| tier | dpr | shadows | shadow map | low-detail |
|---|---|---|---|---|
| high | 1 to 1.5 | all | 2048 | no |
| medium | 1 to 1.25 | big only | 1024 | no |
| low | 1 | none | 512 | yes |

`auto` uses a frame-time governor that lowers resolution when frames are slow (`rebuilt-sim.governed-dpr`, plus `frs.auto-graphics`). An FPS cap setting exists.

**The scene today** (`rc()` and `rl()` in the match chunk):
- Background `#0b0f16`, fog `#27303f` from 26 to 85 m, a sky dome (radius 90) with a two-colour gradient (`top #0b0f16`, `horizon #27303f`), a ground disc (radius 90) with a plain Lambert material `#1c1d21`.
- Lights: hemisphere (sky `#d5e4ff`, ground `#4a4a4a`, 0.75), ambient 0.45, one directional light at (5, 12, 4), white, intensity 2.1, casting shadows with a fixed shadow camera of +-12 x +-9 m (near 2, far 30), bias -3e-4, normal bias 0.02.
- Image-based lighting: a PMREM environment generated from a small built-in scene, applied at intensity 0.3, plus a spherical-harmonics light probe at 0.3.
- A "dark" (blackout) variant drops almost all light and adds a robot spotlight.

**A cinematic mode that was compiled out (read).** The production build contains the leftovers of a "cinematic" renderer:
- Settings store: `cinematic: false`, `sunAzimuth: 45` (a list of allowed azimuths), `motionBlur: true`, `sponsorLogos: true` (saved under `rebuilt-sim.settings`). Nothing in the UI reads them any more.
- A constants module (`6243`): sun elevation **4 degrees** (the visible sun), a second elevation of **15 degrees** (the shadow light), sun colour (1, 0.66, 0.4) (warm orange), sky/ambient (0.5, 0.52, 0.78) (blue), ground (0.46, 0.30, 0.22), ground colour `#928c85`, ground roughness 0.42, environment intensity 0.55, probe 0.5, and a helper that turns (azimuth, elevation) into a direction vector.
- `rl()` has a cinematic branch: sky material `i` (an **empty** `ShaderMaterial`: the sky shader source was stripped), a ground `MeshStandardMaterial` with env reflections, and `receiveShadow`. `rc()` has an unreachable `else` branch that **fits the sun's shadow camera to the field** (orthographic bounds computed from the field box rotated into light space, radius 3, normal bias 0.035) and a cinematic environment/probe builder that is replaced by `null`. The call is hard-coded `cinematic: false`.
- A director camera module exists (`75040`: shot plan "wide / chase / end" for replays and broadcast views).

So the reveal-video look is, in all likelihood, this same engine with the cinematic flag on. What is missing from the shipped code: the sky shader, the cinematic environment (reflection probe), and any post-processing / motion blur. The shadow fitting and the constants are still there.

Not found: any bloom, SSAO, depth of field or motion-blur implementation (only three's internal effect hook).

---

## 2. Approach

Everything is a patch or an addition on the page side, built on the extension we already have (shape-matched edits to the match chunk, our own code bundled into `guard.js`). Nothing touches the physics worker, so replays and determinism are unaffected.

- **Settings** live in `localStorage.nixGfx` (JSON), edited from a new Graphics tab in the mod menu (popup writes to `chrome.storage`, the bridge mirrors it to a page attribute like `nixSettings`). Most values apply live (uniforms, light properties, effect parameters); tone mapping, shadow map size and the cinematic switch apply on the next frame through the same hooks.
- **Hook points** (all in the match scene component, anchors by shape): the `cinematic:!1` prop, the `if(1){...}else!function(e,t){...}(e,l)` shadow branch in the light effect, the `i=useMemo(()=>new ShaderMaterial,[])` stub, the constants (`n6 n8 n9 n7 re rt`), the tone-mapping assignment, the `shadows:"percentage"` canvas prop, the quality tier table. We read the live values through a small object our code exposes (`globalThis.__nixGfx`) so patches stay tiny: each patch just replaces a constant with `(__nixGfx.x ?? original)`.
- **Our own render code** (sky shader, environment, post passes) lives in the extension, not in game code, so a game update only breaks the small anchors. If an anchor can't be found the game renders vanilla and the status pill says so.
- **Access to three.js classes:** inside the patched module the three namespace is a local (`y`), so injected code written there can construct `ShaderMaterial`, render targets, etc. For code in our own files we reuse the discovery trick from the robot renderers (`__nixStdClass`) or take the namespace through a one-line export patch.

---

## 3. Phases

Each phase ships on its own, behind a preset, with a before/after screenshot set. Sizes are rough working days.

### Phase 0: spike (done, 2026-11-28; see section 0)
Prove the cinematic path can be switched on.
1. Patch `cinematic:!1` to follow a flag; patch the light effect to take the sun branch; give the sky stub a quick gradient-plus-sun-disc shader; set the warm sun colour and hemisphere colours from the constants module.
2. Screenshot the setup preview and the first seconds of a match from fixed cameras; measure frame time over 10 s.
3. Decide go/no-go and the performance budget.
Verify: a before/after pair at three camera positions; no console errors; shadows fall away from the sun; frame time within budget.

### Phase 1: lighting and shadows (1 to 2 days)
- Sun controls: azimuth (the game's own list), elevation, colour, intensity; hemisphere and ambient to match; shadow camera fitted to the field (the game's own routine, already in the code).
- Shadows: soft shadow type (PCF soft) and an "ultra" map size of 4096; tune radius, bias and normal bias per elevation so low sun doesn't acne or peter-pan.
- Tone mapping: choice of Neutral (current), ACES Filmic or AgX; exposure slider (default 1).
- Contact shadows under robots if the long shadows read too soft (assumed: a small blob-shadow decal pass is cheap).
Verify: presets "Daylight" and "Golden hour" at the same camera; shadows cover the whole field at 4 and 15 degrees.

### Phase 2: sky, atmosphere and reflections (2 to 3 days)
- Sky shader: vertical gradient, a sun disc and glow around the sun direction, a haze band at the horizon, slow cloud-free time uniform (the existing `n0.sunDir` / `n0.time` uniforms are still updated per frame by `rl()` when cinematic is on).
- Fog colour follows the sky horizon colour; fog range adjustable.
- Ground: switch to the standard material branch; reflections need an environment map. Render our sky into a small cube target and pre-filter it (PMREM) so the ground, robots' metal and the polycarbonate pick up the actual sky and sun; reuse the game's slot for environment (`scene.environment` and intensity).
- Replace the grey environment/probe with sky-derived ones so ambient light matches the sky.
Verify: robot chrome/aluminium shows warm reflection on the sun side; ground has a soft sheen; horizon blends into fog without a seam.

### Phase 3: post-processing (2 to 4 days)
Done (see section 0). `renderer.setEffects` can't be used (the game's renderer has 8-bit output), so `ext-gfx.js` wraps the renderer's `render()`: with post-processing on, the match scene is drawn into our own half-float target (4x MSAA), then the passes below run and the last draw goes to the screen with the renderer's own tone mapping and colour space. Passes (small full-screen shader passes written against the bundled three):
- Bloom (threshold high; mainly sun disc, LEDs, hub lights; strength 0 by default on Low/Medium).
- Vignette and a subtle colour grade (lift/gamma/gain or a small 1D curve).
- Optional: ambient occlusion only on Ultra (needs a depth/normal source; costly: assumed to be off by default and possibly dropped).
- Output stays sRGB; tone mapping runs in the final draw, after the grade (the grade works on linear HDR colour).
Verify: toggling each pass changes the image as expected; Low tier is unaffected; MSAA edges stay clean.

### Phase 4: materials and detail (2 to 3 days)
- Our CAD robots: extend the colour rules with `metal` and `rough` and render them with a few materials (aluminium, black plastic, rubber, polycarbonate) instead of one; env intensity per material. This is the per-part material work noted in the knowledge base.
- Field: floor material variation (carpet roughness/normal), brighter LEDs with emissive + bloom, hub light glows, fuel ball specular.
- Robots from the game: leave as is, but they benefit from the new environment.
Verify: 293 and 484 look different from the game's own robots in the right ways (metal vs plastic), nothing turns pitch black.

### Phase 5: camera and presentation (2 to 4 days)
- Use the game's own broadcast director camera for replays (the `cinematic` store flag and the shot plan module), with letterbox bars optional.
- Photo mode: hide UI, screenshot at 2x/4x (render target larger than the canvas).
- **Video export (stretch):** the sim is deterministic and replays exist, so render a replay frame by frame at a fixed time step into the canvas and encode with `MediaRecorder` or WebCodecs: smooth 60 fps video regardless of the machine. This is the biggest lever for reveal-quality output.
- Motion blur (optional, last): camera-motion blur is cheap with the effect hook; per-robot blur needs velocities (assumed expensive and not worth it initially).

### Phase 6: UI, presets and safeguards (1 to 2 days, in parallel from phase 1)
- Graphics tab in the mod menu: presets (Default, Daylight, Golden hour, Stadium night, Overcast), sliders (sun azimuth/elevation/strength, exposure, shadows, bloom, vignette), a "performance cost" hint per option, Reset.
- Own safeguard: if the average frame time stays above budget for N seconds the extras step down (bloom, then shadow size, then the cinematic sky) and a one-line toast says so; it complements the game's resolution governor.
- Persist per device; "Mods on" off or no mods means vanilla.

**Total:** roughly 11 to 20 working days for everything, 4 to 6 for a first strong result (phases 0 to 2 plus presets).

---

## 4. Performance budget and risks

- Budget: keep the match at the player's frame-rate cap (60) on a mid-range laptop with the default preset (Daylight/Golden hour, Medium shadows, no bloom). Ultra is opt-in. Phase 0 sets the numbers.
- The game already trades resolution for frame time; extra shadow resolution and bloom increase fill cost, so the governor will lower resolution first. Our own step-down avoids a blurry image.
- **Risks:** the injected sky and environment code runs on three.js internals (class names are minified), so each build step needs a test; wrapping `renderer.render` for post-processing depends on the match scene being the only thing drawn to the screen by that renderer (nested renders with a render target set are passed through); long-shadow quality at 4 degrees elevation needs careful bias tuning; the game's "dark" (blackout) mode must keep working (treat it as a separate lighting state); WebGL context loss on low-end GPUs (we saw "Context Lost" once in a user's console paste during an unrelated crash).
- Maintenance: constants and anchors are shape-matched, our shaders are ours. A game update that rewrites the scene component needs new anchors; the status pill reports it, and the game keeps running vanilla.
- Scope note: this reimplements the look from the code that remains (constants, branches) and our own shaders. It is not a copy of the reveal pipeline and may not match it exactly.

---

## 5. Testing plan

- `tools/gfx-shot.js` (to write in phase 0): opens the extension, sets a preset through the settings attribute, steps to a fixed camera (setup preview robot; match countdown frame; a fixed fly camera), screenshots at 1280x760 and 2560x1520, and reports frame time (rAF deltas over 10 s) and GPU adapter info. Outputs a contact sheet per preset in `results/gfx/`.
- Regression: screenshots with Graphics off must be pixel-identical to a vanilla run (SSIM above 0.999 on the setup preview).
- Matrix: Edge and Chrome, quality tiers low/medium/high, blackout on/off, the three custom robots, bots on/off.
- Replays: confirm replay playback is unchanged (render-only).
- Use the focus-emulation and fresh-port rules from the knowledge base when driving windows.

## 6. Decisions I would take by default (no need to ask)
- Neutral tone mapping stays the default; ACES/AgX are options.
- Golden hour at the game's 4 degrees as the hero preset; "Daylight" at about 35 degrees as the safe default.
- Bloom, SSAO and motion blur off until the user turns them on.
- Presets are named and stored; sliders override the preset.
- Phase order: 0, 1, 2 first (the visible sun and sky), then 6 (UI), then 3, 4, 5.

## 7. First concrete steps
1. Add `tools/gfx-shot.js` and take baseline screenshots and frame times of vanilla.
2. Phase 0 spike on a branch: flag patch, sun branch, quick sky shader, warm colours; compare.
3. If it looks right, build the Graphics settings plumbing (popup tab, bridge attribute, `__nixGfx`) and wire phases 1 and 2.
