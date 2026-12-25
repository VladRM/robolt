# TURBODOR — design brief

A 3-lane action runner you play with keys or your whole body. Inspired by a home-made POC; the world, names and
characters here are ORIGINAL (no StarCraft terms or look-alikes). Audience: a kid and his dad. In-game language: **Romanian**.

**Fantasy.** Dor, a small stubborn robot-knight with huge fists and a turbine backpack, races along an ancient
sky-road at golden hour while the violet beetle swarm (Roiul) and its queen (Regina) try to stop him.

**Pillars**
1. *Everything lands on the beat.* 1 beat = 8 world units = one road slab. Obstacles sit on beats.
2. *Hits feel physical.* A punched beetle flies forward and bowls over whatever is behind it. A parried shot returns to its shooter.
3. *One big moment.* The Raza (two-handed laser, long cooldown) wrecks a whole lane and is the only thing that breaks armoured Colossi. There is no meter to manage.
4. *Readable at a glance.* Shape and colour tell you what to do, not text.

**Look.** Stylised, chunky, toy-like, clean bevels, soft PBR, warm golden-hour light, sea of clouds below, haze.
No neon-on-black. Colour roles (keep them exclusive):
- Hero: ivory #FFF3DC, gold #FFB52E, teal glow #2FE6C8, coral-red scarf #FF4B3E
- Road / ruins: warm sandstone #E9C9A0 / #C99A72, teal inlay #2FA9A0
- Hazard (jump / duck / avoid): dark basalt #3B2F45 with orange-red #FF5A1F glowing edges
- Enemies (punch): violet #7B3FE4 / #4A1FA0 shell, magenta #FF3DA5 eyes
- Shots (shield): cyan-white #7DF3FF core
- Collectible: gold #FFD23F
- Sky: zenith #3E6FB8 → mid #F7A072 → horizon #FFE0A3; clouds peach/pink with lavender shadows

**Units.** three.js, Y up, player runs toward **-Z**, lane pitch 2.4, hero ≈ 1.9 tall.
Tech: Vite + TypeScript + three (see package.json). 60 fps on a laptop. No runtime network needed for keyboard play.
