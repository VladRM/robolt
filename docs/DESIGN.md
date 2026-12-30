# ROBOLT — design brief

A 3-lane action runner you play with keys or your whole body. Inspired by a home-made POC; the world, names and
characters here are ORIGINAL (no StarCraft terms or look-alikes). Audience: a kid and his dad. In-game language: **Romanian**.

**Fantasy.** Orașul roboților, a robot city on a frontier planet, is kept alive by round turquoise turbines like the
ones on Bolt's back. The violet swarm (Roiul) and its queen (Regina) choke the turbines, and the city goes dark district
by district. Bolt, a small stubborn robot-knight with huge fists and a turbine backpack, runs through it to stop them.
The further you run, the more is lost. The Guard blocks the city, the Weaver awaits in the ruins, the Hornet leads a three-phase blockade in the harbour storm, and the Smith drops his presses in the Foundry. The Queen waits last, in the Hive she built around the Great Turbine with the light the Swarm stole. When she falls, the light goes home.

**Pillars**
1. *Everything lands on the beat.* 1 beat = 8 world units = one road slab. Obstacles sit on beats.
2. *Hits feel physical.* A punched beetle flies forward and bowls over whatever is behind it. A parried shot returns to its shooter.
3. *One big moment.* The Raza (two-handed laser, long cooldown) wrecks a whole lane and is the only thing that breaks armoured Colossi. There is no meter to manage.
4. *Readable at a glance.* Shape and colour tell you what to do, not text.

**Look.** Tactile moulded toys: big rounded shapes, generous bevels, few large parts. Dark road, bright hero, warm
pools of light against cool indigo/teal shade, a hazier and softer background. Colour roles are exclusive: ivory robots
and city, turquoise robot energy, amber lamps, violet swarm with magenta for danger, gold collectibles, cyan-white
shots, and Bolt's scarf is the only red. Exact colours, materials and budgets are in [ART.md](ART.md), the art direction.

**Units.** three.js, Y up, player runs toward **-Z**, lane pitch 2.4, hero ≈ 1.9 tall.
Tech: Vite + TypeScript + three (see package.json). 60 fps on a laptop. No runtime network needed for keyboard play.
