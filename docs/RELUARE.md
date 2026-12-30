# ROBOLT — punct de reluare din 27 decembrie 2026

Modificarile de mai jos, facute peste 7a16d34, au fost integrate in main pe 30 decembrie 2026, la cererea lui Vlad. Nu da reset, commit, push sau deploy fara cerere. Mesajele catre Vlad se scriu in romana fara diacritice; textele jocului pastreaza conventia existenta.

## Decizie: grafica ramane cea publicata

Vlad a vazut nivelul 1.5 Straja refacut dupa pachetele ROBOLT-1.5 si ROBOLT-Atelier-III si a preferat grafica de dinainte. Povestea cu Nit, cheia si firul nu avea sens pentru el. Au fost scoase: orasul la apus, poarta, intrarea noua a Strajei, sageata si valul modificate, modelele Atelier, camera Reginei. Nu le readuce fara cerere.

Copia variantei respinse e in shots/backup-straja-20261227 (ignorat de git): modificari.patch se aplica peste 7a16d34, fisiere-noi.tgz contine fisierele noi.

## Pastrat

- HUD: pe ecran lat, laserul si indicatiile stau in stanga jos. Insigna laserului dispare cand cade bosul. Vezi src/ui/ui.css si src/main.ts.
- Ruinele: cinci niveluri in loc de unul (confirmat de Vlad), cu progres, traduceri si migrare de scoruri. Vezi src/game/ruins.ts.
- Portul: cinci niveluri in loc de unul, cerut de Vlad: Curentii, Macaralele, Viespile, Fulgerele, Viespea. Vezi src/game/port.ts. Id-ul port ramane nivelul cu bosul, deci scorurile vechi se pastreaza. Lupta cu Viespea e neschimbata.
- Decorul vechi al Ruinelor si al Portului e distribuit pe cate cinci niveluri (themes.ts, world.ts). Orasul nu e afectat.
- Mesajele si exploziile intarziate respecta pauza si reluarea (later() in src/main.ts).

Controalele, sunetul si nivelurile Orasului in afara de 1.4 si 1.5 sunt neschimbate fata de 7a16d34. In sim.ts si tuning.ts s-au adaugat placile, lupta cu Faurarul si o regula: in faza care se termina doar cu pumn, laserul nu mai sterge plonjonul bosului.

Verificat: 117 teste, build, scripts/e2e.mjs (toate partile), scripts/city-study.mjs pe toate capitolele, scripts/boss-study.mjs. Grafica Orasului e practic identica cu versiunea publicata. 

## Plan: campanie 5x5

Tinta lui Vlad e cinci capitole a cate cinci niveluri. Nu exista in proiect o lista a celor 25 de niveluri.

- Capitolul 4, Turnatoria: gata, vezi mai jos.
- Capitolul 5, Stupul: gata, vezi mai jos. Campania 5x5 e completa.

## Regula de dificultate (de la Vlad, 27 decembrie 2026)

- In acelasi capitol, fiecare nivel e mai greu decat cel dinainte.
- Nivelul 1 al unui capitol e cam cat nivelul 2 al capitolului anterior. Poate fi putin mai greu, dar nu peste nivelul 3.

Se masoara in lovituri medii simulate, cu tot cu bos: Normal, assist 0, bot cu skill 0.5. Cele 40 de rulari din scripts/city-study.mjs sunt prea zgomotoase ca sa compari niveluri vecine; cifrele de mai jos sunt din 3000 de rulari (eroare circa 0.02).

| Capitol | 1 | 2 | 3 | 4 | Bos |
|---|---|---|---|---|---|
| Orasul | 0.45 | 0.96 | 1.29 | 1.36 | 1.44 |
| Ruinele | 1.13 | 1.25 | 1.45 | 1.47 | 1.94 |
| Portul | 1.19 | 1.42 | 1.66 | 1.83 | 2.10 |
| Turnatoria | 1.44 | 1.64 | 1.82 | 2.03 | 2.30 |
| Stupul | 1.66 | 1.84 | 2.09 | 2.22 | 2.53 |

- Au fost ajustate Portul intreg, nivelul 1.4 (city-raza) si traseul nivelului 1.5 (city, cerut de Vlad), nu si luptele cu bosii.
- Simularea vede doar greselile de ritm. Nu vede cat de greu se invata o miscare noua si nu greseste niciodata banda, deci containerele, stalpii si placile Faurarului par mai usoare decat sunt.

## Capitolul 4: Turnatoria

Cinci niveluri: foundry-press (Presa), foundry-molds (Matritele), foundry-hunt (Vanatoarea), foundry-blaze (Valvataia), foundry (Faurarul). Id-urile raman fixe, sunt folosite in scoruri. Se deschide dupa Viespea. Pagina de proba /dev/foundry.html a fost scoasa; se joaca cu ?level=foundry-press etc.

- Trasee: src/game/foundry.ts. Caracterele n (placa fixa) si N (placa ce urmareste) merg acum si pe traseu, nu doar la bos.
- Lupta: src/game/smith.ts, src/render/smith.ts. Placile: src/render/press.ts, o singura instanta, tinuta de actors.ts.
- Decor: tema foundry in themes.ts; lac, forja din departare, fum, scantei in src/render/foundry.ts; stari forge, furnace, afterglow in sky.ts. Modele: blender/foundry.py (cu foundry_road.py) si blender/smith.py -> public/models.
- Sunet: src/audio/foundry.ts, plus sunetele presei si ale Faurarului in sfx.ts. Mostra: shots/turnatoria-muzica.wav.
- Reguli de nivel: acoperisul sta doar in foundry-hunt, unde nu sunt ventilatoare; nicio placa in timpul unui zbor; doua randuri libere in jurul fiecarei placi.
- De urmarit la proba cu jucatori: lantul de placi din 4.2 (bataile 72-76), perechile 96-104, cele doua urmariri la rand din 4.3 (94, 99), sirul de patru scuturi din 4.4 (64-75). Simularea nu vede cat de greu se alege banda.
- Pe telefon real si cu camera fizica nu s-a verificat.

## Capitolul 5: Stupul

Cinci niveluri: hive-pulse (Pulsul), hive-eyes (Ochii), hive-tentacles (Tentaculele), hive-heart (Inima), hive (Regina). Se deschide dupa Faurarul. Fiecare dintre primele trei invata un atac al Reginei ca pe ceva ce face Stupul pe drum: valul (v), raza (r), maturarea (x). Dupa Regina, povestea se termina: rasarit, Turbina cea Mare porneste, robotii sunt liberi.

- Trasee: src/game/hive.ts. Lupta: QUEEN in src/game/level.ts, patru faze, 28 HP, circa 93 s curat pe Normal.
- Atacurile pe drum (glande, ochi, tentacule): src/render/organs.ts, modele din blender/hive_road.py. Regina: src/render/queen.ts si bossfx.ts.
- Decor: tema hive in themes.ts; abisul, Turbina, finalul in src/render/hive.ts; stari comb (doar nivelul 1), depths, throne, frenzy, sunrise in sky.ts. Modele: blender/hive.py.
- Sunet: src/audio/hive.ts, finalul Reginei in boss.ts, sunetele pulse, tentacle, eyeOpen, eyeBurn, queenRoar, queenRage, queenDie, freed. Mostra: shots/stup-muzica.wav.
- Reguli de nivel: v, r, x la cel putin 3 batai intre doua de acelasi fel; cel mult 3 raze vii odata (de la beat-3 la beat+1.6); niciuna in timpul unui zbor sau in ultimele 5 batai inainte de bos. Acoperis doar in hive-tentacles, unde nu sunt ventilatoare.
- Simularea nu simte valurile si razele, deci Pulsul si Ochii pot parea mai grele decat arata cifrele. Pe Usor, lupta cu Regina iese putin peste Normal din cauza modelului de greseala al robotului.
- De urmarit la proba cu jucatori: valurile duble din 5.1 (97-100, 116-119), perechile de raze din 5.2 (116-126), placa urmaritoare dupa zidul de laser in faza 3, lungimea luptei pentru cine joaca cu camera.

## Ramas

1. Proba cu camera, planuita de Vlad pentru 28 decembrie 2026: se teme ca poate fi prea greu asa. Cu tastele a jucat pe 27 decembrie: arata bine, muzica e ok. Telefonul real ramane neprobat.
2. Commit si publicare pentru modificari noi, doar la cerere. Un push pe main publica jocul pe Netlify.
