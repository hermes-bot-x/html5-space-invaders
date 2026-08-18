// ============================================================
// game.js — Game class: state machine + simulation loop.
// Canvas W/H = 800x600 logical. Fixed-timestep-free (dt-based).
// ============================================================

import {
  Player, Projectile, Particle, Ufo, Bunker, Invader,
  makeFleet, rowType, rectsOverlap, burstParticles,
  UFO_SCORES, TYPE_META,
} from './entities.js';
import * as R from './render.js';

const W = 800;
const H = 600;

const PLAYER_Y = H - 66;         // cannon top edge
const BUNKER_Y = H - 150;        // bunker top edge
const FLEET_TOP_BASE = 90;       // wave-1 fleet origin Y
const FLEET_DROP = 14;           // px the fleet descends each edge bump
const UFO_Y = 62;

const STATE = {
  START: 'START',
  PLAYING: 'PLAYING',
  PLAYER_DEATH: 'PLAYER_DEATH',
  WAVE_CLEAR: 'WAVE_CLEAR',
  GAME_OVER: 'GAME_OVER',
  PAUSED: 'PAUSED',
};

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('./audio.js').AudioFX} audio
   */
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.time = 0;              // total elapsed (for anims)
    this.state = STATE.START;
    this.stateTime = 0;         // time in current state

    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.highScore = this._loadHighScore();

    this.player = new Player(W, PLAYER_Y);
    this.shots = [];            // player missiles (max 1)
    this.bombs = [];            // invader bombs
    this.particles = [];
    this.floaters = [];         // floating score texts
    this.bunkers = this._makeBunkers();

    this.fleet = [];
    this.fleetDir = 1;
    this.fleetStepTimer = 0;    // seconds between steps
    this.fleetFrame = 0;
    this.bombTimer = 0;
    this.ufo = null;
    this.ufoTimer = this._nextUfoDelay();

    this._spawnFleet();

    // input handled externally; game exposes edge callbacks
    this.onPauseToggle = () => {};
    this.onStateChange = () => {};
  }

  // ---------- persistence ----------

  _loadHighScore() {
    try {
      return parseInt(localStorage.getItem('si-highscore') || '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore() {
    try {
      localStorage.setItem('si-highscore', String(this.highScore));
    } catch {
      /* storage unavailable — ignore */
    }
  }

  // ---------- setup helpers ----------

  _makeBunkers() {
    const positions = [0, 1, 2, 3].map((i) => 90 + i * 160); // 4 shields
    return positions.map((x) => new Bunker(x, BUNKER_Y));
  }

  _spawnFleet() {
    const originY = FLEET_TOP_BASE + Math.min(this.wave - 1, 5) * 16;
    this.fleet = makeFleet(64, originY);
    this.fleetDir = 1;
    this.fleetStepTimer = 0;
  }

  _stepInterval() {
    const alive = this.fleet.reduce((n, inv) => n + (inv.alive ? 1 : 0), 0);
    // 55 alive -> 0.75s ; 1 alive -> 0.06s (exponential ramp by wave)
    const base = 0.75 * Math.pow(0.935, 55 - alive);
    const waveFactor = Math.pow(0.93, this.wave - 1);
    return Math.max(0.055, base * waveFactor);
  }

  _nextUfoDelay() {
    return 14 + Math.random() * 12; // seconds
  }

  _setState(s) {
    this.state = s;
    this.stateTime = 0;
    this.onStateChange?.(s);
  }

  get playing() { return this.state === STATE.PLAYING; }

  // ---------- public edge actions (from Input) ----------

  startGame() {
    if (this.state !== STATE.START && this.state !== STATE.GAME_OVER) return;
    this.reset();
    this._setState(STATE.PLAYING);
  }

  restart() {
    if (this.state !== STATE.GAME_OVER && this.state !== STATE.PLAYING
        && this.state !== STATE.PAUSED && this.state !== STATE.START) return;
    this.reset();
    this._setState(STATE.PLAYING);
  }

  togglePause() {
    if (this.state === STATE.PLAYING) {
      this._setState(STATE.PAUSED);
      this.audio.ufoSirenStop();
    } else if (this.state === STATE.PAUSED) {
      this._setState(STATE.PLAYING);
    }
  }

  reset() {
    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.player = new Player(W, PLAYER_Y);
    this.shots = [];
    this.bombs = [];
    this.particles = [];
    this.floaters = [];
    this.bunkers = this._makeBunkers();
    this.ufo = null;
    this.audio.ufoSirenStop();
    this.ufoTimer = this._nextUfoDelay();
    this._spawnFleet();
  }

  fire() {
    if (this.state !== STATE.PLAYING || !this.player.alive) return;
    if (this.shots.length >= 1) return; // single-shot limit
    this.shots.push(new Projectile(
      this.player.x + this.player.w / 2 - 1.5,
      this.player.y - 10,
      3, 12,
      -520,
      '#eaffea',
    ));
    this.audio.laser();
  }

  // ---------- main loop ----------

  update(dt, input) {
    this.time += dt;
    this.stateTime += dt;

    switch (this.state) {
      case STATE.START:
      case STATE.GAME_OVER:
      case STATE.PAUSED:
        break;
      case STATE.PLAYING:
        this._updatePlaying(dt, input);
        break;
      case STATE.PLAYER_DEATH:
        this._updateDeath(dt);
        break;
      case STATE.WAVE_CLEAR:
        if (this.stateTime > 1.6) {
          this.wave++;
          this.bombs = [];
          this.shots = [];
          this._spawnFleet();
          this._setState(STATE.PLAYING);
        }
        break;
    }

    // particles/floaters always animate (even in menus, harmless)
    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter((p) => !p.dead);
    for (const f of this.floaters) {
      f.y -= 22 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  _updatePlaying(dt, input) {
    // player movement
    const dir = (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
    this.player.update(dt, dir);

    // player shots
    for (const s of this.shots) s.update(dt);
    this.shots = this.shots.filter((s) => !s.dead);

    // fleet stepping
    this.fleetStepTimer += dt;
    const interval = this._stepInterval();
    if (this.fleetStepTimer >= interval) {
      this.fleetStepTimer = 0;
      this._stepFleet();
    }

    // bombs
    this.bombTimer += dt;
    if (this.bombTimer >= this._bombInterval()) {
      this.bombTimer = 0;
      this._dropBomb();
    }
    for (const b of this.bombs) b.update(dt);

    // UFO
    this._updateUfo(dt);

    // collisions
    this._collideShots();
    this._collideBombs();

    // reached-the-ground check
    const lowest = this._lowestInvaderY();
    if (lowest >= PLAYER_Y - 10) {
      this._gameOver();
      return;
    }

    // wave clear?
    if (this.fleet.every((inv) => !inv.alive)) {
      this.audio.waveClear();
      this._setState(STATE.WAVE_CLEAR);
    }
  }

  _updateDeath(dt) {
    this.player.update(dt, 0);
    for (const b of this.bombs) b.update(dt);
    this.bombs = this.bombs.filter((b) => !b.dead);
    if (this.stateTime > 1.4) {
      if (this.lives <= 0) {
        this._gameOver();
      } else {
        this.player.alive = true;
        this.player.x = W / 2 - this.player.w / 2;
        this.bombs = []; // grace period
        this._setState(STATE.PLAYING);
      }
    }
  }

  // ---------- fleet ----------

  _stepFleet() {
    const alive = this.fleet.filter((inv) => inv.alive);
    if (alive.length === 0) return;

    const stepX = 10;
    let minX = Infinity, maxX = -Infinity;
    for (const inv of alive) {
      minX = Math.min(minX, inv.x);
      maxX = Math.max(maxX, inv.x + inv.w);
    }

    const atLeft = minX <= 16;
    const atRight = maxX >= W - 16;
    const mustDrop = (this.fleetDir === 1 && atRight) || (this.fleetDir === -1 && atLeft);

    if (mustDrop) {
      this.fleetDir *= -1;
      for (const inv of alive) inv.y += FLEET_DROP;
    } else {
      for (const inv of alive) inv.x += this.fleetDir * stepX;
    }

    for (const inv of alive) inv.toggleFrame();
    this.audio.march();
  }

  _lowestInvaderY() {
    let y = 0;
    for (const inv of this.fleet) {
      if (inv.alive) y = Math.max(y, inv.y + inv.h);
    }
    return y;
  }

  _bombInterval() {
    const alive = this.fleet.reduce((n, inv) => n + (inv.alive ? 1 : 0), 0);
    return Math.max(0.28, 1.1 - (55 - alive) * 0.012 - this.wave * 0.04);
  }

  _dropBomb() {
    // pick a random column that still has invaders; drop from its lowest one
    const alive = this.fleet.filter((inv) => inv.alive);
    if (alive.length === 0) return;
    const shooter = alive[Math.floor(Math.random() * alive.length)];
    const colors = ['#ff5a5a', '#ffb84d', '#ff5ad2'];
    this.bombs.push(new Projectile(
      shooter.x + shooter.w / 2 - 2,
      shooter.y + shooter.h + 2,
      4, 12,
      190 + Math.random() * 60 + this.wave * 8,
      colors[Math.floor(Math.random() * colors.length)],
      true,
    ));
  }

  // ---------- UFO ----------

  _updateUfo(dt) {
    if (this.ufo) {
      this.ufo.update(dt);
      if (this.ufo.dead) {
        this.ufo = null;
        this.audio.ufoSirenStop();
        this.ufoTimer = this._nextUfoDelay();
      }
      return;
    }
    this.ufoTimer -= dt;
    if (this.ufoTimer <= 0 && this.fleet.some((inv) => inv.alive)) {
      this.ufo = new Ufo(W, UFO_Y);
      this.audio.ufoSirenStart();
    }
  }

  // ---------- collisions ----------

  _collideShots() {
    for (const s of this.shots) {
      if (s.dead) continue;

      // vs UFO
      if (this.ufo && rectsOverlap(s.rect, this.ufo.rect)) {
        const bonus = UFO_SCORES[Math.floor(Math.random() * UFO_SCORES.length)];
        this._addScore(bonus);
        this.particles.push(...burstParticles(this.ufo.x + this.ufo.w / 2, this.ufo.y + this.ufo.h / 2, '#ff2d2d', 22, 200));
        this.floaters.push({ x: this.ufo.x + this.ufo.w / 2, y: this.ufo.y, text: String(bonus), color: '#ff2d2d', life: 1, maxLife: 1 });
        this.ufo = null;
        s.dead = true;
        this.audio.ufoSirenStop();
        this.audio.ufoHit();
        this.ufoTimer = this._nextUfoDelay();
        continue;
      }

      // vs invaders (first overlapping, topmost by y)
      let hit = null;
      for (const inv of this.fleet) {
        if (inv.alive && rectsOverlap(s.rect, inv.rect)) {
          if (!hit || inv.y < hit.y) hit = inv;
        }
      }
      if (hit) {
        hit.alive = false;
        this._addScore(hit.score);
        this.particles.push(...burstParticles(hit.x + hit.w / 2, hit.y + hit.h / 2, hit.color, 14, 160));
        s.dead = true;
        this.audio.invaderHit();
        continue;
      }

      // vs bunkers
      for (const b of this.bunkers) {
        const cell = b.hitsProjectile(s);
        if (cell) {
          b.blast(cell.cx, cell.cy, 2.4, false);
          s.dead = true;
          this.particles.push(...burstParticles(b.x + cell.cx * b.pixel, b.y + cell.cy * b.pixel, '#2bd42b', 8, 90));
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
  }

  _collideBombs() {
    for (const b of this.bombs) {
      if (b.dead) continue;

      // vs player
      if (this.player.alive && rectsOverlap(b.rect, this.player.rect)) {
        b.dead = true;
        this._killPlayer();
        continue;
      }

      // vs bunkers
      for (const bk of this.bunkers) {
        const cell = bk.hitsProjectile(b);
        if (cell) {
          bk.blast(cell.cx, cell.cy, 2.6, true);
          b.dead = true;
          this.particles.push(...burstParticles(bk.x + cell.cx * bk.pixel, bk.y + cell.cy * bk.pixel, '#2bd42b', 8, 90));
          break;
        }
      }

      // vs floor line
      if (!b.dead && b.y + b.h >= H - 34) {
        b.dead = true;
        this.particles.push(...burstParticles(b.x, H - 36, '#ff5a5a', 6, 80));
      }
    }
    this.bombs = this.bombs.filter((b) => !b.dead);

    // bombs can also shoot down player missiles (classic behavior)
    for (const s of this.shots) {
      for (const b of this.bombs) {
        if (!s.dead && !b.dead && rectsOverlap(s.rect, b.rect)) {
          s.dead = true;
          b.dead = true;
          this.particles.push(...burstParticles(s.x, s.y, '#eaffea', 8, 120));
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.dead);
    this.bombs = this.bombs.filter((b) => !b.dead);
  }

  // ---------- scoring / lives ----------

  _addScore(pts) {
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this._saveHighScore();
    }
  }

  _killPlayer() {
    this.player.kill();
    this.lives--;
    this.audio.playerDeath();
    this.particles.push(...burstParticles(this.player.x + this.player.w / 2, this.player.y + this.player.h / 2, '#39ff14', 26, 200));
    this.audio.ufoSirenStop();
    this._setState(STATE.PLAYER_DEATH);
  }

  _gameOver() {
    this.audio.ufoSirenStop();
    this.audio.gameOver();
    this._setState(STATE.GAME_OVER);
  }

  // ---------- render ----------

  render() {
    const ctx = this.ctx;
    R.drawBackground(ctx, W, H, this.time);

    if (this.state === STATE.START) {
      R.drawStartScreen(ctx, this, this.time);
      return;
    }

    R.drawBunkers(ctx, this.bunkers);
    for (const inv of this.fleet) {
      if (inv.alive) R.drawInvader(ctx, inv);
    }
    if (this.ufo) R.drawUfo(ctx, this.ufo, this.time);
    R.drawPlayer(ctx, this.player, this.time);
    R.drawProjectiles(ctx, this.shots, this.bombs);
    R.drawParticles(ctx, this.particles);
    R.drawFloatingScores(ctx, this.floaters);
    R.drawHud(ctx, this);

    if (this.state === STATE.WAVE_CLEAR) {
      R.drawWaveBanner(ctx, this.wave, this.stateTime);
    }
    if (this.state === STATE.PAUSED) {
      R.drawPauseOverlay(ctx);
    }
    if (this.state === STATE.GAME_OVER) {
      R.drawGameOver(ctx, this, this.time);
    }
  }
}

export { STATE };
