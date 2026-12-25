# TURBODOR

A 3-lane action runner built with three.js. Dor, a small robot-knight with huge fists and a turbine backpack, runs along an ancient sky-road at golden hour while a violet beetle swarm and its queen try to stop him. Everything lands on the beat: obstacles sit on beats, and one special attack, the Raza, clears a whole lane. The in-game language is Romanian.

The full design brief is in `docs/DESIGN.md`.

## Run

```sh
npm install
npm run dev      # http://127.0.0.1:5200
npm run build    # typecheck (tsc --noEmit) + vite build into dist/
npm test         # vitest
```

## Controls

| Action | Keys |
| --- | --- |
| Left / right lane | `←` `→` or `A` (left) |
| Jump | `↑` or `W` |
| Slide (duck) | `↓` or `S` |
| Strike | `Space`, `F` or `J` |
| Shield | `D`, `K` or `Shift` |
| Raza, the special laser (14 s cooldown, unlocked mid-level) | `E` or `L` |
| Pause / resume | `Esc` or `P` |

The game also pauses when the tab is hidden or the window loses focus. Body control (webcam) is an optional input, chosen from the menu.

## Folders

- `src/game/`: pure simulation with no rendering. `level.ts` holds the level as text rows (one row = one beat, three characters = left, middle, right lane). Legend: `.` nothing, `o` two orbs, `P` pillar (go around), `h` hurdle (jump), `H` hurdle with orb arc, `g` gate (slide), `G` gate with low orbs, `b` beetle (punch), `s` spitter (its shot arrives on that beat), `T` = energy cell (Raza ready at once), `B` = Colossus (only the Raza breaks it). `tuning.ts` holds every feel number.
- `src/render/`: three.js scene, hero, actors, effects, world bending over the horizon (`bend.ts`).
- `src/audio/`: procedural music sequencer and sound effects.
- `src/ui/`: menu, HUD, pause and results screens (`ui.ts`, `ui.css`).
- `src/input/body/`: webcam body control. Pose estimation runs in `pose.worker.ts`, gestures are in `gestures.ts`.
- `blender/`: procedural asset scripts. Regenerate the models with `blender -b -P blender/props.py` (writes `public/models/props.glb`) and `blender -b -P blender/characters.py` (writes the hero, beetle, spitter, queen and brute GLBs). `render_characters.py` makes preview renders.
- `public/models/`: the exported GLB models the game loads.
- `dev/`: standalone benches. Open `dev/audio.html`, `dev/ui.html` or `dev/body.html` through the dev server.
- `scripts/`: browser test and measurement helpers (`e2e.mjs`, `shot.mjs`, `body-latency.mjs`, and others).

## Dev URL helpers

These work only in `npm run dev`:

- `?bot=1`: autoplays the level with the built-in bot. The value is the skill from 0 to 1, which adds reaction error. A value of 0 is treated as 1.
- `?at=120`: starts the run at beat 120. Combine with `?bot=` to watch from there.

Example: `http://127.0.0.1:5200/?bot=0.8&at=120`
