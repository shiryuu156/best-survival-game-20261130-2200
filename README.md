# Emberfall — Survive the Ashen Wilds

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/shiryuu156/best-survival-game-20261130-2200/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/shiryuu156/best-survival-game-20261130-2200/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

A complete survival game that plays offline in a desktop browser from static
files — an entry for make.fun's **best-survival-game-20261130-2200** bounty.

## The game

You are the last survivor of the ashen wilds. By day, gather wood, stone,
fiber and berries, hunt rabbits and deer, and raise a campfire before dark.
By night, wolves hunt in the dark and the cold bites far from the flames.
Cook meat at the fire, raise wooden walls, forge a spear — and see how many
days you can outlast.

- **Health, hunger and warmth** — three vitals, three ways to die. Hunger
  drains as you work; warmth drains at night away from fire.
- **Gathering** — chop trees, mine rocks, pick berries, cut fiber.
- **Crafting & building** — campfire, torch, wooden wall, spear, cooked meat.
- **Day & night** — a full cycle with dawn, dusk and a dark, dangerous night.
- **Threats** — wolves that hunt at night (and chew through walls), plus
  rain, embers and wind.
- **Score** — days survived, kills and resources gathered.

## Controls

| Input | Action |
|---|---|
| WASD / Arrows | Move |
| Mouse click | Chop / mine / gather / attack toward the cursor |
| E or click a food slot | Eat berries / cooked meat |
| 1–5 or click a recipe | Craft (campfire, torch, wall, spear, cook meat) |
| C | Crafting help |
| M | Mute · P / Esc — pause · R — restart after death |

## Play it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

Or open `game/index.html` through any static server. No build step, no
network requests, no dependencies — all art and sound are drawn and
synthesized in code.

## Layout

- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` with the kit's `buildDossier`.
- `game/` — the playable game (`index.html` + `src/*.js`, one job per file).
- `game/src/config.js` — tuning; `world.js` — terrain, nodes, day/night;
  `player.js` — movement, vitals, inventory; `creatures.js` — wolves,
  rabbits, deer; `crafting.js` — recipes and structures; `audio.js` —
  synthesized WebAudio sounds; `render.js` — all drawing and HUD;
  `shots.js` — staged screenshot scenes (`?shot=day|night|craft|storm`);
  `main.js` — loop, input and state machine.
- `screenshots/` — 4 real renders of the game (cover first by name).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see [LICENSE](LICENSE).
