# Sharks Fighter: Beermas IV Edition

A Street Fighter 2-style arcade ladder for phone browsers. You play **Lightweight**, the muscle man off the Mascot Light Lager can. You fight on a table at Sharks Club & Grill to become the best beer in Sharks Pub history.

**Play:** open `index.html` on a phone, in landscape. It's one self-contained file (~3.5 MB, most of it the music) with no network requests, so you can AirDrop it, attach it, or host it anywhere.

It's the fourth Beermas of the Fellowship of the Wings. You pick EASY or HARD, then an arcade-style story intro plays (scenes with typed narration, a lineup of the rivals, and Lightweight's name card), then a character select (15 beers, but only Lightweight is yours), and a Sharks Club & Grill floor-plan map that he flies across between fights, SF2-style.

Every match opens with Lightweight shaking inside his own can until the tab pops and he flips out onto the table. There's a story before and after every fight, plus epilogues for the whole cast at the end. The intro and the story wait for you: tap to advance, or tap SKIP ▶▶.

## Ladder

1. Zangief: slow, huge, Double Lariat, Spinning Piledriver
2. Wing Night (the chicken): fast and small, Egg Toss, Flutter Fury
3. Sharks: the bar's sign come to life, Dirty Draught (from the uncleaned taps), Breach, Feeding Frenzy
4. Bonus stage: break the Boneshaker can before time runs out
5. Akuma: Gou Hadouken, Gou Shoryuken, teleport, Shun Goku Satsu

## Controls

| Touch | Keys | Does |
|---|---|---|
| Left-thumb stick | WASD / arrows | Walk and jump. Hold back to block, down-back to block low |
| ATTACK | J | Keep tapping for the 5-hit auto-combo: each hit lunges in, ending in a leaping barbell slam |
| down + ATTACK | S+J | Keep tapping for the 4-hit crouch combo. All low, ends in a sweep |
| SPECIAL | K | Plate Toss: a 45 lb fireball |
| up + SPECIAL | W+K | SHORYUKEN: flaming uppercut, invincible start, anti-air |
| down + SPECIAL | S+K | Barbell Cyclone: a travelling, multi-hit spin kick (tatsu) |
| SPECIAL in the air | K while jumping | Air Cyclone: the tatsu in mid-air, once per jump |
| THROW | H | OVERHEAD PRESS: long reach, grabs blockers, two reps overhead, then over the shoulder |
| SUPER (glows when the meter is full) | L | LIGHT WEIGHT BABY! |
| II (bottom centre) | P / Esc | Pause, move list, quit |

`M` mutes. `F` or the corner-brackets button goes full screen (it also breaks out of the Claude artifact frame). Specials cancel out of any normal that connects.

## Run summary and achievements

When you lose a match, or after the credits, you get a summary: score, high score (saved on that phone), stats, and 25 achievements, the ones you earned listed first. It tells players to screenshot it for the group chat. Continuing resets the score, arcade-style. EASY fights are one round each; HARD fights are best of three, the CPU's level is doubled, you take 50% more damage, and every score is doubled.

The first 8 locked beers on the character select are the Fellowship's real entries; the other 6 are made up. Rename those to the Fellowship's real entries in `ROSTER` in `src/game.js`. The intro scenes and narration are `INTRO` in the same file.

## Building

```
src/sim.js        fight rules (pure, deterministic, also runs in node)
src/game.js       rendering, puppets, synth music/SFX, touch input, story screens
src/shell.html    page template
src/*.png|webp    source art (the attached images)
tools/build_sprites.py   cut/key the art -> src/atlas.png, src/atlas.json, src/stage.jpg  (needs numpy + pillow)
tools/build.py           inline everything -> index.html  (plain python3)
tools/serve.py           local test server on :8131 that turns off browser caching
tools/build_voices.mjs   record every spoken line with macOS `say` -> src/voices.json (rerun when lines change)
tools/sim-test.mjs       headless rule checks
```

```bash
python3 tools/build_sprites.py   # only when art changes
node tools/build_voices.mjs       # only when spoken lines change (macOS)
python3 tools/build.py
node tools/sim-test.mjs
```

Debug URL flags: `?touch` forces the touch controls on desktop. `?debug` lets the backtick key (`` ` ``) KO the opponent.

## Art notes

- **Lightweight** is a cut-out puppet made from the can art: the upper body with the barbell, plus two legs. He wears a Santa hat for Beermas.
- **Chicken, Sharks logo, Boneshaker can** come from the attached images.
- **Zangief and Akuma are drawn in code.** Spriters Resource blocks automated downloads, so the Zangief sheet couldn't be fetched. The attached Akuma sheet is downscaled to about 16×22 px per frame, which is unreadable at fighter size. To use a full-res Akuma sheet, replace `src/akuma.webp`, check the frame ids in `build_sprites.py`, and run with `AKUMA_SHEET=1`.
- **Music** is Guile's Theme from `src/guile.mp3`, inlined by the build. If that file is missing, the game falls back to its own synth track.
- **Voices** are pre-recorded on a Mac by `tools/build_voices.mjs` (Daniel for the British announcer, Reed for American Lightweight, Milena pitched down for Zangief, Junior sped up for the chicken, Zarvox for the Sharks sign) and bundled, so they work anywhere sound works, including inside a shared Claude artifact. Any line without a clip falls back to the phone's built-in speech, set to the deepest male English voice available and pitched per character. Zangief uses a Russian voice when the device has one and talks with a Russian accent, Wing Night clucks between words, and the Sharks sign talks like a robot (and uses Zarvox or Trinoids on Macs).

This is an internal Beermas party game. The characters and brands belong to their owners (Capcom, Mascot Brewing, Amsterdam Brewery, Sharks Club & Grill), so don't publish it publicly.
