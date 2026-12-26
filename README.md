# ROBOLT

A 3-lane action runner built with three.js. A robot city on a frontier planet lives off round turquoise turbines, and a violet beetle swarm is choking them, so the city goes dark district by district. Bolt, a small robot-knight with huge fists and a turbine backpack, runs through it to stop the swarm and its queen. Everything lands on the beat: obstacles sit on beats, and one special attack, the Raza, clears a whole lane. The in-game language is Romanian.

The design brief is in `docs/DESIGN.md`, the art direction in `docs/ART.md`.

## Run

Needs Node 22.12 or newer.

```sh
npm install
npm run dev      # http://127.0.0.1:5200
npm run build    # typecheck (tsc --noEmit) + vite build into dist/
npm test         # vitest
```

The dev server port is fixed. To run a second checkout beside the first, give it its own port and Vite cache:

```sh
PORT=5201 VITE_CACHE=/tmp/robolt-vite npm run dev
```

## Robot City

Five levels carry Bolt from the first jumps to the Guard.

1. **Getting Started** teaches lane changes, jumps and slides with orb trails.
2. **The Swarm** uses rows of beetles to teach bowling one enemy into the next.
3. **The Shield** introduces reflected shots, then mixes them with movement and punches.
4. **The Laser** introduces power cells, Colossi and walls that one beam can clear in succession.
5. **The Guard** combines the four routes' lessons, then ends with Straja at the hive.

Finish a level at any speed to unlock the next. The Ruins and Sky Harbor follow as standalone maps. Saved City scores still belong to the Guard stage. They include the original route for returning players. Run `node --experimental-transform-types scripts/city-study.mjs` on Node 24 to check timing across speeds, frame rates and input assist settings.

## Controls

| Action | Keys |
| --- | --- |
| Left / right lane | `←` `→` or `A` (left) |
| Jump | `↑` or `W` |
| Slide (duck) | `↓` or `S` |
| Strike | `Space`, `F` or `J` |
| Shield | `D`, `K` or `Shift` |
| Raza, the special laser (14 s cooldown, ready from the start) | `E` or `L` |
| Pause / resume | `Esc` or `P` |

The game also pauses when the tab is hidden or the window loses focus. The menu has one Play button and a selector beside it for camera (the default) or keyboard.

Three difficulties run every level at different speeds, music included (`src/game/difficulty.ts`): Hard is the written speed, Normal 87%, Easy 74%. Points are worth ×1 on Easy, ×1.5 on Normal and ×2 on Hard. Each level keeps a best score for each difficulty. Finishing a level at any difficulty opens the next one.

Up to six players can share a browser. Each keeps their own best score, standing position and way of doing the shield and the laser, which the game learns the first time they use the camera. This is stored as a few numbers in `localStorage` (`src/players.ts`); no pictures are kept.

## Folders

- `src/game/`: pure simulation with no rendering. `level.ts` holds the levels as text rows (one row = one beat, three characters = left, middle, right lane). Legend: `.` nothing, `o` two orbs, `P` pillar (go around), `h` acid pool (jump), `H` the same with an orb arc, `g` Swarm maw (slide), `G` the same with low orbs, `K` a maw with Weaver claws, `b` beetle (punch), `s` spitter (its shot arrives on that beat), `T` = energy cell (Raza ready at once), `B` = Colossus (only the Raza breaks it), `j` = hopper (leaps into this lane shortly before it arrives), `c` = cocoon (punch it to free a robot), `w` = the boss dives down this lane, `vvv` = shock wave (jump), `VVV` = shock wave with a teaching orb arc, `xxx` = her sweep (slide), `r` = her ray burns this lane (leave it), all four in boss loops only, `u` = fan (throws the hero up, he flies for 5.4 beats over the road), `m` = crane cargo (slides into this lane from the next one, go around). A row may have a second storey after a slash, met only while flying: `.../ob.` with `o` orbs, `b` wasp (punch), `w` the boss's charge, `W` the same but following the hero's lane (boss loops only). `tuning.ts` holds every feel number.
- `src/render/`: three.js scene, scenery themes (`themes.ts`), hero, actors, effects, world bending over the horizon (`bend.ts`).
- `src/audio/`: procedural music sequencer and sound effects.
- `src/ui/`: menu, HUD, pause and results screens (`ui.ts`, `ui.css`).
- `src/input/body/`: camera control. Pose estimation runs in `pose.worker.ts`, gestures are in `gestures.ts`.
- `blender/`: procedural asset scripts, run with `blender -b -P <script>`. `city.py` writes `public/models/city.glb` (level 1 scenery), `ruins.py` writes `ruins.glb` (level 2 scenery), `weaver.py` writes the Weaver, hopper and cocoon, `port.py` writes `port.glb` (level 3 scenery), `hornet.py` writes the Hornet and wasp, `play.py` writes `play.glb` (road, obstacles, collectibles), `characters.py` writes the hero, beetle, spitter, guard, queen and brute GLBs. `render_characters.py` makes preview renders.
- `public/models/`, `public/textures/`: the models and images shipped with the game.
- `docs/`: `DESIGN.md`, `ART.md` (colours, materials, budgets) and `concept/` (target pictures).
- `dev/`: standalone benches. Open `dev/audio.html`, `dev/ui.html` or `dev/body.html` through the dev server.
- `scripts/`: browser test and measurement helpers (`e2e.mjs`, `shot.mjs`, `players.mjs`, `body-latency.mjs`, and others).

## Adding a level

1. In `src/game/level.ts`, write its sections and add an entry to `LEVELS`: `id`, `theme`, `sections` and `finale` (`guard`, `queen`, `weaver` or `hornet` with `phases`: health and attack loops, repeated until that share of health is gone, or `gate` for a plain finish). Each section sets its music, light (`mood`), speed and rows, in whole bars (multiples of 4 rows).
2. Add its name as `level.<id>` in both languages in `src/i18n.ts`.
3. For new scenery, add a theme to `src/render/themes.ts`; otherwise reuse one.
4. Run `npx vitest run`: the bot must finish the level without a scratch at every difficulty.

Saved records use the level's `id`, so never rename one.

## Dev URL helpers

These work only in `npm run dev`:

- `?bot=1`: autoplays the level with the built-in bot. The value is the skill from 0 to 1, which adds reaction error. A value of 0 is treated as 1.
- `?level=city-tutorial`, `?level=city-roi`, `?level=city-shield`, `?level=city-raza`, `?level=city`, `?level=ruins`, `?level=port` select a level, including locked ones.
- `?at=120`: starts the run at beat 120. Combine with `?bot=` to watch from there.

Example: `http://127.0.0.1:5200/?bot=0.8&at=120`

## Publishing

The game is a static site. Netlify builds it from the `main` branch using `netlify.toml` (`npm run build`, publishes `dist/`), so a push to `main` publishes. Keyboard play needs only the site itself; webcam control also needs HTTPS (or localhost) and downloads its pose model from `storage.googleapis.com` the first time.
