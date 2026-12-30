# Testing

Living document. Rule zero: **a green suite proves positions, not pictures.**
A character can be drawn facing the wrong way while every assertion about
where he stands passes. So there are three layers here and the third is not
optional.

## 1. Unit tests — Vitest, Node (`npm test`)

Everything in `src/core` and `src/game`, plus the pure parts of camera,
input and audio, runs without a browser.

| Area | What is asserted |
|---|---|
| Loop | first tick, step count, sub-step clamp, alpha, error isolation, start/stop |
| Carry rules | what can be picked up and when, placing and retrieving, the drop search, line of sight, drop height |
| Blocks/pedestals | reciprocal references stay consistent; one block per pedestal; letter is one lowercase char |
| Sequencer | replace-on-play, `letterStarted` order, finished vs cancelled, unknown keys skipped |
| The book | making words, turning pages, stickers, the tricky words notebook |
| Letter and scroll hunts | right/wrong flow, never asks for a missing letter, reminders |
| The lake | the crossing, falls, locks, lever and finale in order |
| Roaming | a robot walks and hops everywhere in the real scene: no falls out of the world, no traps. Run after any change to land, colliders or placements |
| Camera rig | deadzone, lead, ease-home delay, pull-in on a blocked cast, minimum distance |
| Input | device merge, latched action edge survives a sub-frame tap, tap vs drag vs second finger, focus-loss release, gamepad connect/disconnect |
| Manifest | every url exists under `public/` |

Agents write tests with their code. The architect additionally keeps
**acceptance tests the agent has not seen** for contract-level behaviour and
runs them during review.

## 2. Static checks

`npm run typecheck` (strict, no unused). `npm run build` must succeed before
any browser check — a dev-server pass is not a build pass.

## 3. Browser checks — the real camera, the real build

Run against `npm run build && npm run preview`, in Chrome. The game exposes
`window.__pf` (debug builds and `?debug`) with read-only state and a few
drivers: `teleport`, `press(action)`, `state()`.

Checklist:

1. Loads with no console errors; every manifest asset resolves.
2. A village round: hunt, book, sticker, next round.
3. A lake round: scrolls, stones with one wrong step, the checks, the lever.
4. Both community boards opened alone, and both ways through between the places.
5. Resize to 1280×800, 1920×1080 and a portrait phone size.
6. Frame rate with `?fps`.

Device checks that cannot be automated and are **reported as untested until
a person does them**: a physical Xbox pad (connect, disconnect mid-walk,
reconnect), a real multitouch screen (drag + second-finger tap, two-finger
camera swing), audio on the classroom screen.

## 4. Reporting rule

A result is written as one of: *unit-tested*, *seen in browser* (with the
screenshot path), *driven in browser*, *confirmed on device by the owner*,
or *untested*. Nothing is called verified on the strength of a lower layer.
