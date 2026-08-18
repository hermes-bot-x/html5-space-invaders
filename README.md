# Space Invaders (HTML5)

Retro 1978-style Space Invaders arcade clone — pure HTML5 Canvas + vanilla
JavaScript ES modules, zero build steps, deploys directly to GitHub Pages.

## Play

Open `index.html` in any modern browser, or serve the folder:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

Press **ENTER** (or click/tap the screen) to start.

## Controls

| Key | Action |
| --- | --- |
| ← / A | Move cannon left |
| → / D | Move cannon right |
| SPACE | Fire missile (one player shot on screen at a time) |
| P or ESC | Pause / resume |
| R | Restart (after game over) |
| M | Mute / unmute |
| ENTER | Start game from title screen |

## Features

- Classic 5×11 invader fleet — Squid (30 pts, magenta), Crab (20 pts, cyan),
  Octopus (10 pts, yellow), each with 2-frame march animation
- Mystery UFO crosses the top at random intervals for a 50–300 pt bonus,
  with a wobbling procedural siren
- 4 destructible bunkers with pixel-level erosion from both player shots
  and invader bombs
- Fleet speeds up as invaders die; waves restart faster and lower each time
- 3 lives; game ends at 0 lives or when invaders reach your line
- High score persisted in `localStorage`
- 100% procedural Web Audio sound (laser, four-note march, UFO siren,
  explosions) — no audio files
- CRT look: scanline overlay, vignette, subtle flicker + refresh band,
  `image-rendering: pixelated`, Press Start 2P font

## Files

```
index.html          markup + Google Font link
css/style.css       CRT cabinet styling (scanlines, vignette, glow)
js/main.js          bootstrap: loop, input wiring, audio unlock
js/game.js          state machine + simulation (update/collide/score)
js/entities.js      sprites, player, invaders, bombs, UFO, bunkers
js/input.js         keyboard handling (held + edge-triggered)
js/audio.js         procedural Web Audio SFX
js/render.js        canvas painting (sprites, HUD, overlays)
```

## Verify

```bash
python3 .verify_space_invaders.py
```

Checks required files, `node --check` on all JS, absence of game-engine
CDNs, self-started HTTP serving, and runs a headless logic harness of the
real game modules (fleet movement, scoring, bunker erosion, UFO, waves,
lives, persistence).

## License

MIT-style: free to use and modify.
