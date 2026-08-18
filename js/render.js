// ============================================================
// render.js — Canvas painting: sprites, HUD, overlays, stars.
// Pure draw functions; no game logic here.
// ============================================================

import { SPRITES, TYPE_META, BUNKER_COLS, BUNKER_ROWS } from './entities.js';

const FONT = '"Press Start 2P", "Courier New", monospace';
const FONT_HUD = '13px ' + FONT;
const FONT_SMALL = '9px ' + FONT;
const FONT_BIG = '26px ' + FONT;

// ---------- starfield (fixed seed-ish, generated once) ----------

let stars = null;

function makeStars(w, h) {
  const out = [];
  for (let i = 0; i < 42; i++) {
    out.push({
      x: Math.random() * w,
      y: Math.random() * (h - 130),
      size: Math.random() < 0.75 ? 1 : 2,
      tw: Math.random() * Math.PI * 2,       // twinkle phase
      speed: 4 + Math.random() * 10,
    });
  }
  return out;
}

export function drawBackground(ctx, w, h, time) {
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, w, h);

  if (!stars) stars = makeStars(w, h);
  for (const s of stars) {
    const alpha = 0.35 + 0.3 * Math.sin(time * 1.7 + s.tw);
    ctx.globalAlpha = Math.max(0.08, alpha);
    ctx.fillStyle = s.size === 1 ? '#9fb8ff' : '#ffffff';
    const y = (s.y + time * s.speed) % (h - 130);
    ctx.fillRect(s.x, y, s.size, s.size);
  }
  ctx.globalAlpha = 1;
}

// ---------- pixel sprite drawing ----------

/**
 * Draw a pixel-matrix sprite with a neon glow.
 * @param {string[]} rows sprite rows ('1' = lit)
 */
export function drawSprite(ctx, rows, x, y, scale, color, glow = true) {
  ctx.save();
  ctx.fillStyle = color;
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 7;
  }
  for (let r = 0; r < rows.length; r++) {
    const rowStr = rows[r];
    for (let c = 0; c < rowStr.length; c++) {
      if (rowStr[c] === '1') {
        ctx.fillRect(x + c * scale, y + r * scale, scale, scale);
      }
    }
  }
  ctx.restore();
}

/** Invader by type + animation frame. */
export function drawInvader(ctx, invader) {
  const meta = TYPE_META[invader.type];
  const frame = meta.sprite[invader.frame];
  drawSprite(ctx, frame, invader.x, invader.y, 3, invader.color);
}

// ---------- entities ----------

export function drawPlayer(ctx, player, time) {
  if (!player.alive) {
    // death flicker
    if (Math.floor(time * 18) % 2 === 0) {
      drawSprite(ctx, SPRITES.player, player.x, player.y, 3, '#ff2d2d');
    }
    return;
  }
  drawSprite(ctx, SPRITES.player, player.x, player.y, 3, '#39ff14');
}

export function drawProjectiles(ctx, shots, bombs) {
  ctx.save();
  // player shots — thin bright slugs
  for (const s of shots) {
    ctx.shadowColor = '#eaffea';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#eaffea';
    ctx.fillRect(s.x, s.y, s.w, s.h);
  }
  // invader bombs — jagged neon squiggles
  for (const b of bombs) {
    ctx.shadowColor = '#ff5a5a';
    ctx.shadowBlur = 8;
    ctx.fillStyle = b.color;
    const seg = 5;
    const wobble = Math.sin(b.y * 0.35) * 2;
    for (let y = 0; y < b.h; y += seg) {
      const off = Math.sin((b.y + y) * 0.9) * wobble;
      ctx.fillRect(b.x + off, b.y + y, b.w, Math.min(seg, b.h - y));
    }
  }
  ctx.restore();
}

export function drawUfo(ctx, ufo, time) {
  const glow = 10 + Math.sin(time * 12) * 4;
  ctx.save();
  ctx.shadowColor = '#ff2d2d';
  ctx.shadowBlur = glow;
  drawSprite(ctx, SPRITES.ufo, ufo.x, ufo.y, 3, '#ff2d2d', false);
  ctx.restore();
}

export function drawBunkers(ctx, bunkers) {
  ctx.save();
  ctx.fillStyle = '#2bd42b';
  ctx.shadowColor = '#2bd42b';
  ctx.shadowBlur = 6;
  for (const b of bunkers) {
    for (let y = 0; y < BUNKER_ROWS; y++) {
      const rowStr = b.grid[y];
      for (let x = 0; x < BUNKER_COLS; x++) {
        if (rowStr[x]) {
          ctx.fillRect(b.x + x * b.pixel, b.y + y * b.pixel, b.pixel, b.pixel);
        }
      }
    }
  }
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.restore();
}

/** Small floating score text (e.g. UFO bonus). */
export function drawFloatingScores(ctx, floaters) {
  ctx.save();
  ctx.font = FONT_SMALL;
  ctx.textAlign = 'center';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

// ---------- HUD & overlays ----------

function hudText(ctx, text, x, y, color = '#ffffff', align = 'left', font = FONT_HUD) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawHud(ctx, state) {
  // top line: SCORE<1> / HI-SCORE
  hudText(ctx, 'SCORE', 24, 32, '#ffffff');
  hudText(ctx, String(state.score).padStart(5, '0'), 24, 56, '#2bd42b');
  hudText(ctx, 'HI-SCORE', 560, 32, '#ffffff');
  hudText(ctx, String(state.highScore).padStart(5, '0'), 560, 56, '#2bd42b');
  hudText(ctx, 'WAVE ' + state.wave, 322, 32, '#00e5ff', 'center');

  // baseline (green floor line)
  ctx.save();
  ctx.strokeStyle = '#2bd42b';
  ctx.shadowColor = '#2bd42b';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(12, 566);
  ctx.lineTo(788, 566);
  ctx.stroke();
  ctx.restore();

  // lives: cannon icons + count
  drawSprite(ctx, SPRITES.player, 24, 578, 2, '#39ff14', false);
  hudText(ctx, String(state.lives), 56, 592, '#39ff14');
  for (let i = 1; i < state.lives; i++) {
    drawSprite(ctx, SPRITES.player, 70 + (i - 1) * 34, 578, 2, '#39ff14', false);
  }

  // credit stamp, classic arcade flavor
  hudText(ctx, 'CREDIT 00', 700, 592, '#ffffff', 'left', FONT_SMALL);
}

export function drawTouchHint(ctx) {
  // shown briefly at wave start
  hudText(ctx, 'PRESS SPACE TO FIRE', 400, 130, '#9fb8ff', 'center', FONT_SMALL);
}

export function drawStartScreen(ctx, state, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(0, 0, 800, 600);

  const colors = ['#ff00ff', '#00e5ff', '#ffe600'];
  const names = ['SQUID  = 30 PTS', 'CRAB   = 20 PTS', 'OCTOPUS = 10 PTS'];

  hudText(ctx, 'SPACE  INVADERS', 400, 130, '#39ff14', 'center', FONT_BIG);
  hudText(ctx, 'RETRO ARCADE CLONE', 400, 165, '#9fb8ff', 'center', FONT_SMALL);

  // score table with sprite previews
  const sprites = [SPRITES.squid[0], SPRITES.crab[0], SPRITES.octopus[0]];
  for (let i = 0; i < 3; i++) {
    const y = 235 + i * 46;
    drawSprite(ctx, sprites[i], 250, y, 2.5, colors[i]);
    hudText(ctx, names[i], 300, y + 20, colors[i], 'left', FONT_SMALL);
  }
  hudText(ctx, '??? MYSTERY = 50-300 PTS', 300, 235 + 3 * 46 + 20, '#ff2d2d', 'left', FONT_SMALL);

  if (Math.floor(time * 2) % 2 === 0) {
    hudText(ctx, 'PRESS ENTER TO PLAY', 400, 460, '#ffffff', 'center', FONT_SMALL);
  }
  hudText(ctx, 'ARROWS/AD MOVE  SPACE FIRE', 400, 500, '#6f7f9f', 'center', FONT_SMALL);
  hudText(ctx, 'P PAUSE  R RESTART  M MUTE', 400, 520, '#6f7f9f', 'center', FONT_SMALL);

  if (state.highScore > 0) {
    hudText(ctx, 'HI-SCORE ' + String(state.highScore).padStart(5, '0'), 400, 560, '#2bd42b', 'center', FONT_SMALL);
  }
}

export function drawPauseOverlay(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.66)';
  ctx.fillRect(0, 0, 800, 600);
  hudText(ctx, 'PAUSED', 400, 290, '#ffffff', 'center', FONT_BIG);
  hudText(ctx, 'P OR ESC TO RESUME', 400, 330, '#9fb8ff', 'center', FONT_SMALL);
}

export function drawGameOver(ctx, state, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(0, 0, 800, 600);
  hudText(ctx, 'GAME OVER', 400, 250, '#ff2d2d', 'center', FONT_BIG);
  hudText(ctx, 'SCORE  ' + String(state.score).padStart(5, '0'), 400, 310, '#ffffff', 'center', FONT_SMALL);
  if (state.score >= state.highScore && state.score > 0) {
    if (Math.floor(time * 3) % 2 === 0) {
      hudText(ctx, 'NEW HIGH SCORE!', 400, 345, '#ffe600', 'center', FONT_SMALL);
    }
  }
  if (Math.floor(time * 2) % 2 === 0) {
    hudText(ctx, 'PRESS R TO RESTART', 400, 420, '#ffffff', 'center', FONT_SMALL);
  }
}

export function drawWaveBanner(ctx, wave, time) {
  const alpha = Math.max(0, 1 - time / 2);   // fade over ~2s
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  hudText(ctx, 'WAVE ' + wave, 400, 280, '#00e5ff', 'center', FONT_BIG);
  ctx.restore();
}
