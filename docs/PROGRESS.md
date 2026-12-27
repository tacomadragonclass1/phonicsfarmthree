# Progress

Living ledger. Result vocabulary (see `TESTING.md` §4): *unit-tested*,
*seen in browser*, *driven in browser*, *confirmed on device*, *untested*.

## State — 2026-11-11

- Standalone repository `phonicsfarmthree`; on GitHub since 2026-11-12
  (`origin`, branch `main`). Each task is committed as it passes review.
- Stage A complete. Stage B (vertical slice) in progress.
- The vertical slice runs: `npm run build && npx vite preview --port 4317`.

## Task ledger

| ID | Task | Model | State | Review notes |
|---|---|---|---|---|
| EVAL-001 | Fixed-step loop + Bobber + tests (model comparison) | Strata, 27B | accepted — Strata's files kept | Both passed 8/8 hidden acceptance tests. |
| B-01 | `Emitter`, `math` | Strata | accepted — unit-tested | 547 s. Clean typing for void events; 30 tests. |
| B-02 | Asset manifest | Strata | accepted — unit-tested | |
| B-05 | `PhonemeSequencer`, `AudioEngine` | Strata | accepted — unit-tested | |
| B-08 | Follow camera rig | Strata | accepted — unit-tested | |
| B-03 | `AssetLibrary` | Strata | accepted — unit-tested | |
| B-06 | Carry rules | Strata | accepted — unit-tested | Passed hidden acceptance tests. |
| B-07 | Physics world + character | Strata ×3 | accepted — unit-tested | Three sessions. Two defects found in review by probing Rapier directly: a 1 m/s "stick to ground" speed stalled the walk on scattered steps (now 0; snap-to-ground does the job), and the ramp test walked off the top of its own ramp. Both corrected by the architect (one constant, one test). |
| B-04 | Input | Strata | accepted — unit-tested | |
| B-10 | Letter faces | Strata | accepted — unit-tested | Glyph shapes not yet seen in a browser. |
| B-09 | Painted material, ink outline, lighting | Strata | accepted — unit-tested | Shaders checked structurally only; untested on a GPU. |
| B-11d | Collider builder | Strata | accepted — unit-tested | |
| B-11a | Block / pedestal / character views | Strata ×3 | accepted — unit-tested, seen in browser | Two timeouts; tests rewritten small as B-11a3. |
| B-11b | Page shell, HUD | Strata | accepted — unit-tested, seen in browser | |
| B-11c | World builder | Strata | accepted — unit-tested, driven in browser | |
| B-11e | `main.ts` composition root | Strata | accepted — driven in browser | |
| B-12 | Browser run-through | architect | first pass done | See below. |

## B-12 first browser pass (production build, desktop Brave, via `window.__pf`)

Driven: start, walk, stop against a block, block lights up, pick up, carry,
stump lights up, place on stump (block at y 0.61), take back, drop on grass.
All correct.

Four defects no Node test could see, fixed in review by the architect
(each one to six lines):
1. Audio loader built URLs against the relative base `./` and threw.
2. Start-up awaited the audio unlock, which never resolves without a
   trusted gesture; the game now starts regardless and retries on input.
3. `FixedStepLoop` stored `requestAnimationFrame` bare and called it as a
   method ("Illegal invocation"): the loop never ran in a browser.
4. Physics query groups had membership and filter swapped, so every reach
   ray cast from inside Chuck hit Chuck. Regression test added.

**Not yet verified:** sound (needs a real key press or tap), frame rate (the
automated browser window was throttled to about 1 frame a second, so nothing
about performance can be concluded), keyboard / touch / gamepad on real
devices, the ink outline weight and the focus highlight (both look faint).

## Stage C — "Build it" (first pass, 2026-11-11)

| ID | Task | Model | State |
|---|---|---|---|
| C-01 | Scene turned to read left to right, eight blocks, carry position, stronger lit state | Strata, 3 min | accepted — seen in browser |
| C-02 | `WordRules`, word list | Strata, 11 min | accepted — unit-tested |
| C-03 | `BellView`, block pulse / celebrate | Strata, 5 min | accepted — unit-tested |
| C-04 | Bell in the world, synthesised chime, wiring | Strata, 6 min | accepted — driven in browser |

Driven in the browser with audio running: s, a, t carried to the three
stumps, bell lit and rung, sounding ran to its end. Not yet confirmed by
ear or eye: the sounds themselves, the block hops, the chime.

Small exact briefs with a size cap on tests and `timeout` in front of every
test run took Strata 3-11 minutes each, against repeated 30-minute timeouts
for the larger briefs of stage B.

## Stage D — village and "Find it" (first pass, 2026-11-11)

| ID | Task | Model | State |
|---|---|---|---|
| W-01 | Village built from `src/world/layout.ts`: 3 x 3 mirrored terrain, 46 props, world edge | Strata, 7 min | accepted — seen in browser |
| F-01 | `FindRules` | Strata, 5 min | accepted — unit-tested |
| F-02 | Annette in the world, Find it wired | Strata, 3 min | accepted — driven in browser |

Driven in the browser: Annette lit, asked for a sound, a wrong block left
the request standing, the right block cleared it.

Found in the browser and fixed in the layout data: the terrain mesh is not
centred on its origin, so tiles at a round 26 m left a 0.16 m gap on two
sides. Tiles now sit at twice the shared edge coordinate.

Open: on a hilltop with rising ground behind Chuck the camera collision
pulls right in to its 3.5 m minimum (seen at x -14, z -10). Props were
placed from measurements, not by eye. Mirrored lanes repeat across tiles.

## Stage E — Phoneme Village and CVC Land (first pass, 2026-11-11)

| ID | Task | Model | State |
|---|---|---|---|
| V-01 | Picket fence generated in code (no fence model exists) | Strata, 13 min | accepted — seen in browser |
| V-02 | Village find rules (`begin`, `next`, `complete`), medals in the HUD | Strata, 6 min | accepted — driven in browser |
| V-03 | `Guide`: walks a path, waits for the player | Strata, 8 min | accepted — unit-tested, partly seen |
| V-04 | Fence, gate, village and word block sets, `removeBlock` | Strata, 15 min | accepted — driven in browser |
| V-05 | Village game wired in `main.ts` | Strata, 5 min | accepted — driven in browser |

Driven in the browser: Annette asks unprompted; one letter fetched and
delivered by walking (block gone, medal shown); the other fourteen through
the debug hook; gate opened on the fifteenth; Annette set off.

Fixed in review: `FindRules` cleared the wanted letter after emitting
`found`, wiping the next request (regression test added); `Guide` waited
for a player who had run ahead of her (now keeps walking; test added);
a tree and the start point sat where they hid Chuck from the camera.

Not seen: Annette's whole walk and arrival (the automated browser runs at
about a twelfth of real time), any sound, frame rate.

## Stage F — classroom round (2026-11-12 and 13, written by Claude at the owner's request)

Not delegated: the owner asked for this round to be coded directly.

- **Controller.** A jumps; B or the right trigger picks up, puts down and uses
  things. Buttons never fired in Chrome before (the pad was compared by object
  and Chrome returns a new object every poll): fixed. `?pad` on the address
  shows a live read-out of the controller.
- **Camera.** Right stick swings (now ±150°) and tilts (14°–65°), bumpers zoom
  (6–18 m), and the view stays where it is put. Pressing the right stick eases
  back to the approved home view, which is unchanged. The camera is kept above
  the terrain.
- **Village letters** are now a b c d e f g h i j n o p r s t u w (18).
- **Village bell** in the middle of the village: ringing it starts the hunt
  again (letters back, medals cleared, gate shut, Annette asks afresh).
- **Gate** opens when the action is used at it, from either side. Walking out
  of the village resets the hunt and shuts the gate behind Chuck; walking back
  in starts it again, and Annette walks home if she was in CVC Land.
- **Walking into Annette** makes her repeat her request (once per bump, never
  over her own voice).
- **Paths** are drawn by the game (`src/world/Paths.ts`) from `PATHS` and
  `PATCHES` in `layout.ts`: every one runs between two places. The path and
  bare patch baked into the terrain texture were painted out.
- **Load time.** Model textures re-encoded from PNG to WebP by
  `tools/optimize-models.py` (models the game fetches: 13.3 MB → 4.9 MB);
  the 29 sound clips load together instead of one after another.

Browser pass (production build, `window.__pf`): bell reset, gate from both
sides, leave and return, completion, Annette leading / returning / home, the
camera at its limits, and the paths were all seen working. Not checked: any
sound (so the bump line was not heard), a real controller on the new camera
buttons, frame rate, measured load time on the classroom network.

## Annette's voice (2026-11-14)

Her two lines were replaced with three takes each, supplied by the owner
(`annette_find1..3`, `annette_good1..3`; generated with a cloned voice). The
game picks a take at random, never the same one twice running. She also
repeats her request, unasked, when Chuck comes back to her empty-handed after
at least 20 seconds more than 7 m away. Not heard by the author: all sound.

## Phoneme Village relaid (2026-11-14)

The alpha village had everything pushed to the fence, one hub with spokes, and
scenery spread evenly. It is now laid out as named places along one long view
(welcome circle, green and bell, gate road between bookshop and clock house,
arch over the gate): Market Street, Windmill Knoll (the mill stands on the
village's one rise), the Grove, the Green, Cottage Lane, the Workyard, the
Orchard, the Farm and the Pond. Each of the 18 letters is at a place a child
can name; the plan is written out at the top of `PROPS` in `layout.ts`.

New models, built in Blender by `tools/blender/make_village_kit.py` from a
shared painted atlas (`make_atlas.py`): lamp post, market stall, barrel, crates,
hay bales, pond with duck and reeds, gate arch, flower bed, apple basket (and a
scarecrow that is built but not placed: the crop garden has its own). Two
original models are placed for the first time: the crop garden and the bunting.
The fence itself is unchanged; the gate gained the arch.

Seen in the browser: the first view, each district from above and at ground
level, and all 18 letters lighting up as reachable. Not checked: frame rate with
the extra models, Annette's whole walk on her new route, anything by ear.

## Art pass (2026-11-14)

- **Fence.** Still laid out by the game so it follows the ground, but built
  from three Blender pieces (round-topped picket, post with a ball cap, rail)
  instead of plain boxes, and the pickets dip between posts so the tops run in
  scallops. The plain-box fence remains as the fallback when the pieces are
  not loaded.
- **Cobbles.** Market Street, the four shop doorsteps, the road from the green
  to the gate and the round under the bell are paved (`surface: 'cobble'` on a
  path or patch in `layout.ts`); a paved circle has a flat field of cobbles and
  a border of edging stones. Everything else stays dirt.
- **Handcart.** The original model, parked outside the bakery. Its mesh sits
  rotated and offset inside the file; the collider accounts for that.

Seen in the browser at Market Street, the gate, the bell and the south-east
fence. Not checked: frame rate.

## Written by the architect (not delegated)

Docs, briefs, `AGENTS.md`, `opencode.json`, `package.json`, `tsconfig.json`,
`vite.config.ts`, `.gitignore`, `src/core/contracts.ts`,
`tools/delegate.sh`. Configuration, contracts and orchestration — no game
implementation.

## Known issues

1. TypeScript's platform binary was missing after the first install; an
   agent repaired it with `npm install --no-save`. A clean `npm ci` should
   be right (the lockfile lists it) — to verify.
2. The 27B has only been exercised on the comparison task.

## Waiting on the owner

- Design questions D3–D5 in `ARCHITECTURE.md` §1 (defaults in place; none
  block work).
- Whether to bring the Blender sources in.

## Letter blocks: painted faces

- The letters are now painted on the block's own panels (`LetterFaces.adopt`), in the same painted look as the wood. Before, each letter was an unlit cut-out plane hovering 7 mm off the side panels and 9 cm above the top one, which is why it slid about at an angle.
- `LetterTexture` draws the whole face: cream ground, paint worn toward the rim, the letter with a pale lip so it reads as pressed in. About a sixth larger than before.
- Blocks have their own ink (`getBlockInkMaterial`): an even wood brown. The world ink is a patchy mid grey, which showed round the blocks as a pale halo. The world ink itself is unchanged.
- Consonants are dark ink and vowels red (`LetterTexture`).
- Lettered faces carry a small warm glow from their own paint, so a face turned from the sun stays cream instead of going grey.
- World ink is now an even warm brown (`InkOutline` defaults). It had been written as sRGB but read as linear, so it came out a patchy mid grey; Chuck's hat brim showed it worst.

## Village widened to the west

- The fence's west side moved from x -21 to -31.5 (a quarter wider overall). The west places (windmill knoll, cottage lane, workyard, orchard) are set further apart; the green and the gate road are unchanged, and so is the east side, which had no room to grow.
- The windmill stands on a raised mound with a level top (`WINDMILL_MOUND`, `Mound.ts`). The mound is made by lifting the terrain's own vertices before its collider is built, so the ground, paths, fence and props all follow it. Steepest slope about 20 degrees.
- The windmill's sails are a node of their own (`tools/split-windmill-sails.py`) and turn clockwise, one turn in about 14 seconds.
- `?mute` in the address gives a silent game, for testing where sound is unwelcome.

## New look (branch `new-look`, awaiting approval)

- One test scene only: path, grass rug, one tree, bush, rock, cottage, Chuck, letter block (`src/world/testScene.ts`, `buildTestScene.ts`). The village game is in `parked/village/`, complete on `main`.
- Models: `tools/blender/newlook/build.sh [name ...]` rebuilds them (`palette.py` holds every colour, `make_models.py` the shapes). Needs `fonttools` for the letter.
- Each vertex has a sun colour (`COLOR_0`) and a shade colour (`_SHADE`); `GouacheMaterial` blends them by light and shadow. No ambient light, no outlines, no textures.
- Leaf cards carry the normals of the ball they sit on. `tests/newLookModels.test.ts` checks this in the exported file.
- The block's top face is blank on purpose: an "m" there reads as "w" from behind. No rim light on the block, because it faded the letter.
- `node tools/shoot.mjs out.png` screenshots the running scene, `python3 tools/measure.py out.png` gives its average saturation and brightness.
- `reference/` is ignored by git and must stay that way.
- Polish round: pointed grass tufts take their colour from the ground mesh (`grass_paint` in `make_models.py` is the one place patches are painted); `dressing.glb` holds flowers and pebbles; shadows use our own smooth filter in `GouacheMaterial`, because three's adds per-pixel noise that shows as dots on flat paint.
- Chuck's skin (`SKIN` in `palette.py`) is sampled from the original model.
- `?fps` in the address shows frame rate, slowest frame and triangles drawn. It combines with `?mute`: `?fps&mute`.
