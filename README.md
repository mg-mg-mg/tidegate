# TIDEGATE

A turn-based tactics game for the browser. Four mudlarks hold a drowned salt-marsh causeway against the Silt while the tide eats the low ground out from under both sides. Built for [make.fun](https://make.fun).

**Entry for the make.fun bounty [`best-turn-based-tactics-game-20261213-1600`](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)** — $100, 50 paid places, 24 hours.

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![TIDEGATE rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mg-mg-mg/tidegate/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![TIDEGATE reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mg-mg-mg/tidegate/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

## Play

```sh
node serve.ts        # serves game/ at http://localhost:8080
```

Or open `game/index.html` through any static file server. The game is static files only: no build step, no library, no network request, all art drawn by the game's own canvas code, all sound synthesised in the browser.

## The game

You command the Lantern Watch — a Warden with a shield and a hammer, a Lancer with a salt pike, a Lantern who marks and mends, and a Slinger who lobs salt. Across the marsh, the Silt rises from a **Well** that must be broken before the water takes the causeway.

- **The tide is a clock and a weapon.** Elevation 2 floods at round 6, elevation 1 at round 9. Low ground becomes brine; anyone standing there is thrown onto the nearest dry tile and hurt. The plank causeway never floods, so the fight narrows onto it.
- **Position decides fights.** Cover from a pillar or a reed bed, a ledge that adds range and power, a flank bonus for standing behind a target, and line of sight that reeds and pillars break.
- **Push and pull into the water.** The Warden shoves, the Lancer hooks. Brine drowns what it holds — the fastest way to remove a Drifter or a Spitter.
- **Every shot explains itself.** The preview shows the chance and each term of it (`base +85`, `marked +25`, `cover −10`, `distance −20`, `evasion −3`), the damage, the HP before and after, whether it kills, and what the target will do back.
- **Turn order is public.** The initiative strip at the top shows the whole round: speed decides, and the Silt acts in between your mudlarks.

Enemies: the Drifter (fast, weak), the Spitter (ranged, soaks you), the Brute (armoured and immovable), and the Grasper, which hides in brine until you are close.

### Controls

| Key | Action |
|---|---|
| `M` / `B` / `1` / `2` | move, basic attack, the two class abilities |
| click | pick a cell; click again (or `Enter`) to commit |
| `Esc` / right click | cancel, spending nothing |
| `O` / `E` | overwatch, end activation |
| `Space` (hold) | clear the unit card to see the board |
| `R` | restart |

## Layout

```
main.ts               hands in game/ and screenshots/, writes dossier.json
serve.ts              a static server for game/
vendor/makefun-game.ts the kit's dossier builder, unchanged
game/index.html       the page
game/src/
  config.js           palette, rectangles, tuning
  map.js              the marsh, its elevations and the Well
  terrain.js          terrain table, cover, flooding
  grid.js             coordinates, neighbours, line of sight, pathfinding
  units.js            the nine kinds, their abilities, unit construction
  combat.js           hit chance, damage, push, drown, statuses, prediction
  turn.js             state, initiative, rounds, tide, victory
  silt.js             the Silt's spawning and its plans
  render.js           terrain, tide, range and path overlays
  sprites.js          unit silhouettes, hit flash, floating numbers
  hud.js              objective, forecast, preview, log, initiative, card
  input.js            pointer and keyboard to intents
  audio.js            synthesised cues
  shots.js            the four frozen screenshot fixtures
  main.js             canvas, clock, phases
screenshots/          four real renders of the game's own code
shots.json            the query each screenshot was taken with
```

## Checks

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/game, out/screenshots, out/dossier.json
```

`main.ts` is deterministic: two runs write identical bytes.

## License

MIT — see `LICENSE`.
