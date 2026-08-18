// ============================================================
// main.js — bootstrap: canvas, input wiring, audio unlock, loop.
// ============================================================

import { Game } from './game.js';
import { Input } from './input.js';
import { AudioFX } from './audio.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('canvas #game not found');

const audio = new AudioFX();
const game = new Game(canvas, audio);

const input = new Input({
  fire: () => {
    audio.ensure();       // unlock audio on first gesture
    game.fire();
  },
  start: () => {
    audio.ensure();
    game.startGame();
  },
  pauseToggle: () => game.togglePause(),
  restart: () => {
    audio.ensure();
    game.restart();
  },
  mute: () => {
    audio.ensure();
    const muted = audio.toggleMute();
    if (muted) audio.ufoSirenStop();
  },
});

// Click/tap also unlocks audio + starts from the title screen
canvas.addEventListener('pointerdown', () => {
  audio.ensure();
  game.startGame();
});

let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); // clamp huge tab-switch gaps
  last = now;

  game.update(dt, input);
  game.render();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Expose for debugging (harmless in production)
window.__si = { game, input, audio };
