# Art direction: Orașul roboților

Targets (look at them before any work): `docs/concept/oras-1-inceput.png` (city), `oras-2-mijloc.png` (siege, THE reference
for the first polished slice), `oras-3-regina.png` (hive). `docs/concept/acum.png` is the old look being replaced.

**Story.** A robot city on a frontier planet, kept alive by round turquoise turbines like the ones on Bolt's back. The violet
swarm chokes the turbines and the city goes dark district by district. The further you run, the more is lost.

**Look.** Tactile moulded toys: big rounded shapes, generous bevels, few large parts, tiny detail only where the eye rests.
Dark road, bright hero. Warm pools of light against cool indigo/teal shade. Background hazier and softer than the gameplay layer.

**Colour roles (exclusive)**
| Role | Colour |
|---|---|
| Robots, city shells | ivory #F4E6CF, shaded sides cool grey-mauve |
| Brass trims, gears, lamps' bodies | #D9962E metallic |
| Robot energy: turbines, strips, windows | turquoise #22E3DC emissive |
| Lamps, lit rooms | amber #FFC46A emissive |
| Road plates, machine innards | gunmetal #34384A / #23263A |
| Swarm flesh | glossy violet #6B1FA8 / #8E2BC9 |
| Swarm glow: eggs, cracks, eyes, DANGER | magenta #FF3DC8 emissive |
| Collectibles | gold #FFC52E emissive |
| Shots | cyan-white #7DF3FF |
| Hero scarf (nothing else is red) | #FF4B3E |

Obstacle verbs must read by SHAPE at 40 m: jump = low, wide, striped brass barrier; slide = hanging bar with clear gap; go round = tall solid mass.

**Units.** three.js, Y up, player runs toward -Z, lanes at x = -2.4 / 0 / 2.4, road surface y = 0, one slab = 8 m, hero 1.9 m tall.
Camera about (0, 4, 6.3) looking at (0, 1.2, -8), fov 59. Sun is AHEAD-right and low; shadows fall toward the camera and slightly left.

**GLB material names (shared, exact):** `shell`, `brass`, `dark`, `road`, `glowT` (turquoise), `glowA` (amber), `glass`, `bio`, `bioDark`, `bioGlow`, `orb`, `hazard`.
Flat Principled materials + COLOR_0 vertex colours carrying baked AO, edge wear and tint. No image textures, no UVs.
Each GLB scene child = one module, origin on the ground at its base centre. As few materials per module as possible (every material is a draw call).

**Budget.** 60 fps; whole frame under ~450k triangles and ~350 draw calls; downloads: any one GLB under 1.5 MB, pictures under 250 KB each.

# Level 2: The Ruins, the Weaver's nest

Targets: `docs/concept/ruine-1.png`, `ruine-2.png` (mood, silk, scale, colour). Differences from them, on purpose: NO street lamps or lanterns
anywhere, no moss or leaves (this planet has none), wind turbines are the game's own round turquoise ones, now stopped and broken.

**Story.** An old quarter that fell long ago. No fire, no sunset: night, one huge pale moon, silence. The Weaver, a giant bug that spins silk, has wrapped
the towers and hangs the robots she catches in cocoons. Bolt frees them on his way to her.

**Look.** Same moulded toy style and the same hero, coins and obstacles as level 1, so nothing has to be learned again. What changes is the world: broken
ivory stone-like shells, cracks, leaning towers, a fallen giant robot, an aqueduct, and silk everywhere. Muted and moody, never harsh; the road and what
stands on it are always the clearest thing on the screen.

| Role | Colour |
|---|---|
| Night sky, shade | deep blue-teal #0E2A3C to #2A4A5C |
| Moon, moonlight on edges | pale ivory #F3EAD2, soft |
| Mist | blue-lilac #7E86A8 |
| Dead shells | ivory gone grey #B9B0A8, brass gone dull #8A6A3A |
| Silk (material `silk`) | pale lilac-ivory #DAD0E6, shaded side #8E84B0; never glows, never pure white |
| Trapped robots, living bits of the city | turquoise #22E3DC, faint |
| The Weaver, hoppers | dark plum #3A2348 with ivory-lilac silk markings; eyes and danger magenta #FF3DC8 |

Silk that is only scenery stays outside the lanes and above 4 m; silk in the lanes is always an obstacle or a cocoon.
