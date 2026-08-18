# HANDOFF — HTML5 Space Invaders (Kanban / Coder)

## Role
You are **Coder**. Implement and ship a playable game. Lead will verify and publish if needed.

## Workspace
`/opt/data/projects/html5-space-invaders`

## Preferred stack (coder profile)
1. Ensure Codex proxy: `curl -fsS -m 3 -H 'Authorization: Bearer local' http://127.0.0.1:8650/health` or `/opt/data/scripts/ensure-codex-openai-proxy.sh`
2. **Plan (optional short):** `aider --model openai/gpt-5.5 --yes-always` → write `PLAN.md` only if helpful (≤1 attempt, ≤3 min)
3. **Act/build:** Prefer `aider --model openai/glm-5.2 --yes-always` in **small steps** (files one cluster at a time). Fallback MiniMax: `openai/MiniMax-M2.7`.
4. Do **not** background long OpenCode runs. If Aider stalls >5 min with no files, write files yourself with tools.
5. Auto-commits OK. Do **not** `git push` / create GitHub repo — Lead publishes Pages.
6. Wrapper routes only on `--model` — never put provider names as the switch; model flag is enough.

## Product prompt (implement fully)

Create a fully functional, retro-style Space Invaders arcade clone using pure HTML5, CSS3, and modern Vanilla JavaScript (Canvas API), structured so it can be deployed directly to GitHub Pages with zero build steps.

### 1. Visual Style & Aesthetic
* Resolution & Canvas: Fixed retro aspect ratio (e.g., 800x600 px), centered on the screen with crisp pixel scaling (`image-rendering: pixelated`).
* Visual Theme: Classic 1978 arcade aesthetic—deep black background, glowing neon vector/pixel colors, scanline overlay effect using CSS, and retro CRT screen curvature/vignette.
* Sprite Design: Draw clean, 2D pixel-art sprites directly via Canvas paths/matrices or embedded SVGs:
  * Player Cannon: Green retro tank/turret.
  * Invaders: 3 distinct row types (Squid/Top - Magenta, Crab/Middle - Cyan, Octopus/Bottom - Yellow), each with a 2-frame animation toggle.
  * Mystery UFO: Red flying saucer passing horizontally across the top at random intervals.
  * Bunkers/Shields: 4 destructible green defense shields that degrade dynamically on projectile impact (pixel-level or multi-stage damage).
* Typography: Embed the Google Font 'Press Start 2P' for HUD elements, score tracking, wave indicators, and game-over states.

### 2. Core Game Mechanics & Logic
* Controls:
  * Left Arrow / A & Right Arrow / D: Move cannon horizontally.
  * Spacebar: Fire player missile (single-shot limit on screen at a time by default).
  * P or Escape: Pause / Resume game.
  * R: Restart game upon Game Over.
* Invader Movement:
  * Grid formation (5 rows × 11 columns) moves horizontally, drops down one step upon hitting canvas boundaries, and reverses direction.
  * Dynamic Speed-Up: Speed increases progressively as the total count of surviving invaders decreases.
* Enemy Attacks: Lower invaders randomly drop downward bombs at regular intervals.
* Bunker Degradation: Projectiles from both the player and invaders erode bunker pixels upon collision.
* Scoring & Progression:
  * Top Row: 30 pts | Middle Rows: 20 pts | Bottom Rows: 10 pts | UFO: 50–300 random bonus pts.
  * Wave loop: Clearing the screen resets invaders with slightly faster base speed and drops them closer to the player.
* Lives & Game Over: 3 player lives. Game over triggers if lives hit 0 or if any invader reaches bunker/player level. High score persisted via localStorage.
* Audio: Procedural Web Audio API sound effects (no external .mp3 files needed) for laser fire, alien step march tones, UFO siren, and pixel explosion.

### 3. File Structure & GitHub Pages Deployment
Structure as a self-contained static site, multi-file preferred:

```
index.html
css/style.css
js/main.js
js/game.js
js/entities.js
js/input.js
js/audio.js
js/render.js   (optional if merged)
README.md
.verify_space_invaders.py
```

No bundler. ES modules OK. Google Fonts link for Press Start 2P is allowed (per product prompt). No other CDNs/game libraries.

## Definition of done
1. `index.html` loads modules; canvas game is playable offline via simple static server.
2. All mechanics above present at a solid playable level (not stubs).
3. `.verify_space_invaders.py` exits 0: required files, syntax check JS via `node --check`, no unexpected game-engine CDNs, self-start HTTP serves index + main js.
4. `README.md` with controls.
5. `RESULT.md` with what you ran and evidence.
6. `hermes kanban request-review <task_id>` with summary.

## Constraints
- Work only under this workspace.
- Do not enable OpenCode MCP servers.
- Keep Telegram quiet.
