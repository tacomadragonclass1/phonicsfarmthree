# Progress

Living ledger. Result vocabulary (see `TESTING.md` §4): *unit-tested*,
*seen in browser*, *driven in browser*, *confirmed on device*, *untested*.

## State: 2026-12-29

- The new look is the game, at the main address. Pushing to `main` tests,
  builds and publishes it.
- The first game (Phoneme Village and CVC Land) is retired. Its code, models
  and history notes are under the git tag `old-game`.
- `/new-look/`, where this game was tried out, forwards to the main address.

## To jump about while testing

| In the address | What it does |
|---|---|
| `?notour` | No flight over the place first |
| `?round=2` | The village's second vowel, up to 5 |
| `?book` | Straight to the word book |
| `?lake` | The lake; `&set=3` its third round of words, `&lever` at the lever, `&free` after the finale |
| `?day` `?dusk` `?night` `?dawn` | Holds the time of day |
| `?fps` `?mute` | Speed counter; no sound |

## Notes on the look

- Models: `tools/blender/newlook/build.sh [name ...]` rebuilds them (`palette.py` holds every colour, `make_models.py` the shapes). Needs `fonttools` for the letter.
- Each vertex has a sun colour (`COLOR_0`) and a shade colour (`_SHADE`); `GouacheMaterial` blends them by light and shadow. No ambient light, no outlines, no textures.
- Leaf cards carry the normals of the ball they sit on. `tests/newLookModels.test.ts` checks this in the exported file.
- The block's top face is blank on purpose: an "m" there reads as "w" from behind. No rim light on the block, because it faded the letter.
- `node tools/shoot.mjs out.png` screenshots the running scene, `python3 tools/measure.py out.png` gives its average saturation and brightness.
- `reference/` is ignored by git and must stay that way.
- Polish round: pointed grass tufts take their colour from the ground mesh (`grass_paint` in `make_models.py` is the one place patches are painted); `dressing.glb` holds flowers and pebbles; shadows use our own smooth filter in `GouacheMaterial`, because three's adds per-pixel noise that shows as dots on flat paint.
- Chuck's skin (`SKIN` in `palette.py`) is sampled from the original model.
- `?fps` in the address shows frame rate, slowest frame and triangles drawn. It combines with `?mute`: `?fps&mute`.
