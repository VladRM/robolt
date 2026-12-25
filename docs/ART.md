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
