#!/usr/bin/env python3
"""
.verify_space_invaders.py — self-contained verification for the HTML5
Space Invaders clone. Exits 0 when every gate passes.

Checks:
  1. Required files exist.
  2. JS syntax: node --check on every js/*.js file.
  3. index.html references local modules, Press Start 2P font,
     and no unexpected game-engine CDNs/libraries.
  4. Self-start HTTP server serves index.html + main JS with correct types.
  5. Headless logic harness: runs the real game modules under node with
     DOM/canvas stubs and simulates: start, fire, fleet step/drop/reverse,
     invader kill + scoring, bomb vs player death, bunker erosion,
     UFO spawn + kill, wave progression, game over, high-score persistence.
"""

import json
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FAILURES = []
PASSES = []

REQUIRED = [
    "index.html", "css/style.css", "README.md",
    "js/main.js", "js/game.js", "js/entities.js",
    "js/input.js", "js/audio.js", "js/render.js",
]

BANNED_SNIPPETS = [
    "cdn.jsdelivr.net", "unpkg.com", "cdnjs.cloudflare.com",
    "phaser", "three.js", "melonjs", "kaboom", "pixi.js",
    "howler", "babylon",
]


def check(name, ok, detail=""):
    (PASSES if ok else FAILURES).append(f"{name}{(' — ' + detail) if detail and not ok else ''}")
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" — {detail}" if detail and not ok else ""))
    return ok


# ------------------------------------------------------------------
# 1. files
# ------------------------------------------------------------------
def verify_files():
    print("[1] required files")
    for f in REQUIRED:
        check(f"exists {f}", (ROOT / f).is_file(), "missing")


# ------------------------------------------------------------------
# 2. node --check
# ------------------------------------------------------------------
def verify_syntax():
    print("[2] JS syntax (node --check)")
    js_files = sorted((ROOT / "js").glob("*.js"))
    check("js/*.js found", len(js_files) >= 6, f"only {len(js_files)}")
    for f in js_files:
        r = subprocess.run(["node", "--check", str(f)], capture_output=True, text=True)
        check(f"node --check {f.name}", r.returncode == 0, r.stderr.strip()[:200])


# ------------------------------------------------------------------
# 3. index.html sanity
# ------------------------------------------------------------------
def verify_html():
    print("[3] index.html content")
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    check("loads js/main.js as module", 'src="js/main.js"' in html and "type=\"module\"" in html)
    check("links css/style.css", 'href="css/style.css"' in html)
    check("Press Start 2P font", "Press+Start+2P" in html or "Press Start 2P" in html)
    check("canvas element", re.search(r"<canvas[^>]*id=\"game\"", html) is not None)

    all_text = html + (ROOT / "css" / "style.css").read_text(encoding="utf-8")
    for f in js_files_text():
        all_text += f
    for banned in BANNED_SNIPPETS:
        check(f"no '{banned}'", banned not in all_text.lower())


def js_files_text():
    out = []
    for f in sorted((ROOT / "js").glob("*.js")):
        out.append(f.read_text(encoding="utf-8"))
    return out


# ------------------------------------------------------------------
# 4. HTTP serve
# ------------------------------------------------------------------
def verify_http():
    print("[4] self-start HTTP server")
    import functools
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, *a, **k):  # silence request logging
            pass

    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = HTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        import urllib.request
        def get(path):
            with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=5) as r:
                return r.status, r.headers.get("Content-Type", ""), r.read()

        st, ct, body = get("/")
        check("GET / -> 200", st == 200)
        check("index served as text/html", "text/html" in ct)
        check("index mentions canvas", b"<canvas" in body)
        st, ct, body = get("/js/main.js")
        check("GET /js/main.js -> 200", st == 200)
        check("main.js served as JS", "javascript" in ct)
        st, ct, _ = get("/css/style.css")
        check("GET /css/style.css -> 200", st == 200)
        st, ct, _ = get("/js/game.js")
        check("GET /js/game.js -> 200", st == 200)
        st, ct, _ = get("/js/entities.js")
        check("GET /js/entities.js -> 200", st == 200)
    finally:
        srv.shutdown()


# ------------------------------------------------------------------
# 5. headless logic harness (real modules under node)
# ------------------------------------------------------------------
HARNESS = r"""
// headless simulation: stub browser globals, import the real modules,
// drive the Game through its full state machine.
const stubs = [];
function throwMissing(name) {
  return new Proxy(function(){}, {
    get: () => throwMissing(name + '.'), // any canvas call is fine (noop-ish)
    apply: () => undefined,
    set: () => true,
  });
}

const ctxStub = new Proxy({}, {
  get(t, prop) {
    if (prop === 'measureText') return () => ({ width: 10 });
    if (prop === 'createLinearGradient' || prop === 'createRadialGradient')
      return () => ({ addColorStop: () => {} });
    if (typeof prop === 'string') {
      // properties like fillStyle are get/set; return a function for methods
      if (!(prop in t)) t[prop] = (...a) => undefined;
      return t[prop];
    }
    return undefined;
  },
  set() { return true; },
});

globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.requestAnimationFrame = () => 0;
globalThis.localStorage = (() => {
  let store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
})();
globalThis.document = {
  getElementById: () => ({ getContext: () => ctxStub, addEventListener: () => {} }),
  addEventListener: () => {},
};

const { Game } = await import('./js/game.js');
const { AudioFX } = await import('./js/audio.js');
const { Bunker, makeFleet, rectsOverlap, UFO_SCORES } = await import('./js/entities.js');

const audio = new AudioFX(); // no ctx -> all SFX safely no-op
const game = new Game({ getContext: () => ctxStub }, audio);

const assert = (cond, msg) => {
  if (!cond) { console.error('ASSERT FAIL: ' + msg); process.exit(1); }
};

// --- start screen -> playing
assert(game.state === 'START', 'begins on START screen');
game.startGame();
assert(game.state === 'PLAYING', 'Enter starts game');
assert(game.fleet.length === 55, '55 invaders (5x11)');
assert(game.lives === 3, '3 lives');

// --- fleet composition/scoring
const rows = {};
for (const inv of game.fleet) rows[inv.row] = inv.type;
assert(rows[0] === 'squid' && rows[1] === 'crab' && rows[2] === 'crab'
    && rows[3] === 'octopus' && rows[4] === 'octopus', 'row types correct');
assert(game.fleet[0].score === 30 && game.fleet[11].score === 20
    && game.fleet[44].score === 10, 'scores 30/20/10 by row');

// --- firing: single-shot limit
game.fire();
assert(game.shots.length === 1, 'fire creates one shot');
game.fire();
assert(game.shots.length === 1, 'single-shot limit enforced');

// --- shot flies, hits and kills the invader it overlaps
const shot = game.shots[0];
const target = game.fleet.find(i => i.alive);
shot.x = target.x + target.w / 2;
shot.y = target.y + 6;
game.update(0.016, {});
assert(game.shots.length === 0, 'shot consumed on hit');
assert(!target.alive, 'overlapped invader killed');
assert(game.score === target.score, 'score awarded');

// --- fleet steps: horizontal march, edge drop + reverse
const alive0 = game.fleet.filter(i => i.alive);
const x0 = alive0.map(i => i.x);
game._stepFleet();
const x1 = game.fleet.filter(i => i.alive).map(i => i.x);
assert(x1.every((v, i) => Math.abs(v - x0[i]) === 10), 'fleet steps 10px');
// force to right edge -> drop + reverse
for (const inv of game.fleet) if (inv.alive) inv.x = 800 - inv.w - 5;
const probe = game.fleet.find(i => i.alive);
const yBefore = probe.y;
game._stepFleet();
assert(probe.y === yBefore + 14, 'fleet drops 14px at edge');
assert(game.fleetDir === -1, 'fleet reverses at edge');

// --- bombs: dropped over time, kill the player, cost a life
game.state = 'PLAYING';
game.player.alive = true;
const livesBefore = game.lives;
game.bombs.push({ x: game.player.x + 2, y: game.player.y, w: 4, h: 12,
  vy: 200, color: '#f00', isBomb: true, dead: false,
  rect: { x: game.player.x + 2, y: game.player.y, w: 4, h: 12 },
  update(p) { this.y += this.vy * p; this.rect.y = this.y; } });
game.update(0.016, {});
assert(game.lives === livesBefore - 1, 'bomb hit costs a life');
assert(game.state === 'PLAYER_DEATH', 'death state entered');

// --- respawn after death timer
for (let i = 0; i < 120; i++) game.update(0.05, {});
assert(game.state === 'PLAYING', 'respawn returns to PLAYING');
assert(game.player.alive, 'player revived');

// --- bunker erosion: projectile carves pixels
const bunker = game.bunkers[0];
const solidBefore = bunker.grid.flat().reduce((a, b) => a + b, 0);
const fakeShot = { x: bunker.x + bunker.w / 2, y: bunker.y - 5, w: 3, h: 12,
  isBomb: false, dead: false, rect: null,
  update() {} };
fakeShot.rect = { x: fakeShot.x, y: fakeShot.y, w: fakeShot.w, h: fakeShot.h };
// move it inside the bunker so the tip lands on a solid cell
fakeShot.y = bunker.y + 2;
fakeShot.rect.y = fakeShot.y;
const cell = bunker.hitsProjectile(fakeShot);
assert(cell !== null, 'bunker detects projectile hit');
bunker.blast(cell.cx, cell.cy, 2.4, false);
const solidAfter = bunker.grid.flat().reduce((a, b) => a + b, 0);
assert(solidAfter < solidBefore, 'blast erodes bunker pixels');

// --- UFO: spawns after timer, killable, awards 50-300
game.ufo = null;
game.ufoTimer = 0.01;
game.state = 'PLAYING';
game.update(0.05, {});
assert(game.ufo !== null, 'UFO spawns on timer');
game.shots.push({ x: game.ufo.x + 4, y: game.ufo.y + 4, w: 3, h: 12, vy: -500,
  color: '#fff', isBomb: false, dead: false, rect: null, update() {} });
game.shots[0].rect = { x: game.shots[0].x, y: game.shots[0].y, w: 3, h: 12 };
const scoreBeforeUfo = game.score;
game.update(0.016, {});
assert(game.ufo === null, 'UFO destroyed by shot');
assert(game.score - scoreBeforeUfo >= 50 && game.score - scoreBeforeUfo <= 300,
  'UFO bonus in 50..300');

// --- wave progression: clear fleet -> WAVE_CLEAR -> next wave
for (const inv of game.fleet) inv.alive = false;
game.state = 'PLAYING';
game.update(0.016, {});
assert(game.state === 'WAVE_CLEAR', 'clearing fleet enters WAVE_CLEAR');
const waveBefore = game.wave;
for (let i = 0; i < 50; i++) game.update(0.05, {});
assert(game.wave === waveBefore + 1, 'wave increments');
assert(game.state === 'PLAYING', 'next wave playing');
assert(game.fleet.every(i => i.alive), 'new fleet spawned');

// --- game over on 0 lives + high score persistence
game.lives = 0;
game.state = 'PLAYER_DEATH';
for (let i = 0; i < 40; i++) game.update(0.05, {});
assert(game.state === 'GAME_OVER', 'game over on 0 lives');
assert(game.highScore >= game.score, 'high score tracked');
assert(localStorage.getItem('si-highscore') === String(game.highScore),
  'high score persisted to localStorage');

// --- restart
game.restart();
assert(game.state === 'PLAYING' && game.lives === 3 && game.score === 0,
  'R restarts clean');

// --- invaders reaching player level = game over
game.fleet[54].alive = true;
game.fleet[54].y = game.player.y - 5;
game.state = 'PLAYING';
game.update(0.016, {});
assert(game.state === 'GAME_OVER', 'invader reaching player line ends game');

// --- pure-module sanity
const f2 = makeFleet(0, 0);
assert(f2.length === 55, 'makeFleet builds 55');
const b2 = new Bunker(0, 0);
assert(b2.grid.length === 16 && b2.grid[0].length === 22, 'bunker 22x16 grid');
assert(UFO_SCORES.length === 6 && UFO_SCORES[0] === 50 && UFO_SCORES[5] === 300,
  'UFO score table 50..300');
assert(rectsOverlap({x:0,y:0,w:5,h:5},{x:4,y:4,w:5,h:5}), 'rect overlap works');

console.log('HARNESS_OK');
"""


def verify_logic():
    print("[5] headless logic harness")
    with tempfile.NamedTemporaryFile(
        "w", suffix=".mjs", dir=str(ROOT), delete=False, encoding="utf-8"
    ) as fh:
        fh.write(HARNESS)
        harness_path = Path(fh.name)
    try:
        r = subprocess.run(
            ["node", str(harness_path)], capture_output=True, text=True,
            cwd=str(ROOT), timeout=60,
        )
        out = (r.stdout or "") + (r.stderr or "")
        check("harness exits 0", r.returncode == 0, out.strip()[-400:])
        check("HARNESS_OK marker", "HARNESS_OK" in (r.stdout or ""))
    finally:
        harness_path.unlink(missing_ok=True)


def main():
    print(f"Verifying Space Invaders at {ROOT}\n")
    verify_files()
    verify_syntax()
    verify_html()
    verify_http()
    verify_logic()
    print(f"\n{len(PASSES)} passed, {len(FAILURES)} failed")
    if FAILURES:
        print("\nFAILURES:")
        for f in FAILURES:
            print("  -", f)
        sys.exit(1)
    print("ALL CHECKS PASSED")
    sys.exit(0)


if __name__ == "__main__":
    main()
