# Asset inventory

Living document. Everything the game can load lives in `public/assets/` and is
listed in `src/assets/manifest.ts`.

## Models: `public/assets/models/`

All original work, built by the scripts in `tools/blender/newlook/`.
`sh tools/blender/newlook/build.sh [name ...]` rebuilds them. The shape of the
land, and where the child may walk, comes from `src/world/gorge.json` and
`src/world/lake.json`, which the game reads too: after a change to either,
rebuild the land.

## Audio: `public/assets/audio/`

| Files | Notes |
|---|---|
| `phonemes/a.wav … z.wav` | One human recording per letter sound. Used with permission for non-profit educational use, attribution requested: see `licenses/pronunciation-studio-permission.md`. `c` and `k` are the same recording. |
| `words/`, `tricky/`, `voice/annette_*.wav` | The words, and what Annette says. Made for this game; the takes were chosen by the owner. |
| `voice/wrong_chime.wav` | A soft two-note chime, synthesised. |

Everything else (splash, rumble, fireworks, dance band) is made in the browser
by `src/audio/`.

## Font — `public/assets/fonts/Fredoka.ttf`

SIL Open Font License (`licenses/Fredoka-OFL.txt`). Used at weight 600.
Verified by rendering the glyph: its lowercase `a` is single-storey.
