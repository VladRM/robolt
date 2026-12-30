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

# Level 3: Sky Harbor

Targets: `docs/concept/port-1.png` (calm harbour), `port-2.png` (storm and boss). Differences from them, on purpose: NO street lamps or lanterns, no
plants or green on the islands, the hero keeps his own short scarf, lightning is soft and rare (never a flash over the whole screen).

**Story.** Morning after the Weaver fell. High over the clouds, the city's cargo airships wait at their docks. The Hornet blocks the harbour in a storm. Bolt has no wings, but the harbour's big fans throw him into the air to confront her. The Queen is reserved for a later encounter.

**Look.** The same moulded toys, now clean, airy and open: few big shapes, lots of sky, soft clouds instead of mist. Calm and pastel, never glaring.
Three stretches: calm harbour (to 0.45 of the level), storm closing in with the Swarm on the ships (to 1), the eye of the storm (boss), then clear gold sky when she falls.

| Role | Colour |
|---|---|
| Sky, calm | dusty teal #5F9CA8 above, peach-cream #F2CDAA at the horizon |
| Clouds | warm cream #F3DFCB lit, mauve-grey #A99BB0 shaded |
| Storm clouds | plum-grey #4B3A55 to #6E5A78, inner light dull magenta |
| Docks, towers, cranes | ivory, brass, gunmetal, turquoise strips, as in level 1 but clean |
| Cargo containers (material `cargo`) | deep teal #1F6A6C panels, ivory and brass corners |
| Fans and their column of air | brass ring, pale turquoise air: friendly, always worth stepping on |
| Hornet, wasps | dark plum with ivory stripes, magenta eyes and danger, pale wings |

A container is always "go around": stacked on the road it stands still, hanging from a crane it moves to another lane first.
Scenery stays outside the lanes, and above 9 m over them: the hero flies at 4.2 m.

# Chapter 4: the Foundry

**Story.** Below the harbour the Swarm has taken the city's foundry, and the Smith forges shells for it.

**Look.** Dusk over a lake of molten metal. The road and the air stay cool; the light comes from below and from the great forge at the end of the road. Molten metal is orange-gold and only bright in cracks, streams and open doors, so the road stays the clearest thing. A slab's place is marked on the road in magenta; hot metal that is only scenery stays outside the lanes.

# Chapter 5: the Hive

Target: `docs/concept/oras-3-regina.png`, with one change: the Hive glows turquoise, not magenta.

**Story.** The Swarm built its comb around the city's Great Turbine and keeps there the light it stole. When the Queen falls the light goes home, the Turbine turns again and the sun comes up over Robot City.

| Role | Colour |
|---|---|
| Stolen light, comb cells, rivers in the abyss (material `nectar`) | turquoise #22E3DC, from dim to bright |
| Flesh of the Hive, resin | dark aubergine to plum, turquoise veins |
| Taken city | broken ivory, brass, a few amber windows |
| Eyes, waves, marks on the road | magenta, for danger only |
| Level 1 | the last warm light of the city at the horizon; deeper from level 2 on |
| The end | warm sunrise, pale turquoise light |

The Hive attacks with the Queen's own three moves, drawn with the same light as hers: glands throw a wave (jump), an eye burns a lane (leave it), a tentacle sweeps the road (slide). Magenta in the scenery would hide them, so the scenery has none.

# Bosses

The Guard braces her claws against the City parapets. Give her a blunt brow and closed chest. Reserve the crown and mantle for the Queen, whose silhouette remains on the skyline. The Weaver frames the road with her legs in the Ruins. The Hornet leads a three-phase blockade in the harbour storm. Her breastplate splits and her wings tear as she loses health.

The attack shapes teach the response. Jump a low wave, slide under a sweeping limb, leave a lit ray lane and punch into a marked dive.
