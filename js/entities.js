// ============================================================
// entities.js — sprites (pixel matrices), players, invaders,
// projectiles, UFO, bunkers, particles. Pure data + behavior.
// ============================================================

// ---------- pixel-art sprite matrices ----------
// Each sprite is an array of strings; '1' = lit pixel, '0'/'.' = empty.
// Width = row length; drawn scaled at render time.

export const SPRITES = {
  player: [
    '000001000000',
    '000001000000',
    '000111111000',
    '001111111100',
    '011111111110',
    '111111111111',
    '111111111111',
    '111111111111',
    '111000000111',
  ],
};

// Squid (top row) — magenta — 2 frames
SPRITES.squid = [
  [
    '00011000',
    '00111100',
    '01111110',
    '11011011',
    '11111111',
    '00100100',
    '01011010',
    '10100101',
  ],
  [
    '00011000',
    '00111100',
    '01111110',
    '11011011',
    '11111111',
    '01011010',
    '10000001',
    '01000010',
  ],
];

// Crab (middle rows) — cyan — 2 frames
SPRITES.crab = [
  [
    '00100000100',
    '00010001000',
    '00111111100',
    '01101110110',
    '11111111111',
    '10111111101',
    '10100000101',
    '00011011000',
  ],
  [
    '00100000100',
    '10010001001',
    '10111111101',
    '11101110111',
    '11111111111',
    '01111111110',
    '00100000100',
    '01000000010',
  ],
];

// Octopus (bottom rows) — yellow — 2 frames
SPRITES.octopus = [
  [
    '000011110000',
    '011111111110',
    '111111111111',
    '111001100111',
    '111111111111',
    '000110011000',
    '001101101100',
    '110000000011',
  ],
  [
    '000011110000',
    '011111111110',
    '111111111111',
    '111001100111',
    '111111111111',
    '001110011100',
    '011001100110',
    '001100001100',
  ],
];

// UFO — red saucer
SPRITES.ufo = [
  '0000111111000000',
  '0011111111110000',
  '0111111111111000',
  '1101101101101111',
  '1111111111111111',
  '0011100110011100',
  '0001000000001000',
];

export const TYPE_META = {
  squid:   { sprite: SPRITES.squid,   score: 30, color: '#ff00ff' },
  crab:    { sprite: SPRITES.crab,    score: 20, color: '#00e5ff' },
  octopus: { sprite: SPRITES.octopus, score: 10, color: '#ffe600' },
};

/** Invader type by row index (0 = top): 0 squid, 1-2 crab, 3-4 octopus. */
export function rowType(row) {
  return row === 0 ? 'squid' : row <= 2 ? 'crab' : 'octopus';
}

// ---------- geometry helpers ----------

export const px = (gridX, gridY) => ({ x: gridX, y: gridY });

/** Axis-aligned rect overlap. Rects: {x, y, w, h}. */
export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---------- Player ----------

export class Player {
  constructor(canvasW, y) {
    this.w = 12 * 3;   // sprite px * scale
    this.h = 9 * 3;
    this.canvasW = canvasW;
    this.x = canvasW / 2 - this.w / 2;
    this.y = y;
    this.speed = 300;            // px/s
    this.alive = true;
    this.deathTimer = 0;
  }

  /** dt in seconds; dir: -1 | 0 | 1 */
  update(dt, dir) {
    if (!this.alive) {
      this.deathTimer += dt;
      return;
    }
    this.x = Math.max(10, Math.min(this.canvasW - this.w - 10, this.x + dir * this.speed * dt));
  }

  kill() {
    if (this.alive) {
      this.alive = false;
      this.deathTimer = 0;
    }
  }

  get rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
}

// ---------- Projectile ----------

export class Projectile {
  /** vy < 0 = upward (player shot); vy > 0 = downward (invader bomb). */
  constructor(x, y, w, h, vy, color, isBomb = false) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.vy = vy;
    this.color = color;
    this.isBomb = isBomb;
    this.dead = false;
  }

  update(dt) {
    this.y += this.vy * dt;
    if (this.y + this.h < 0 || this.y > 620) this.dead = true;
  }

  get rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
}

// ---------- Particle (explosion pixels) ----------

export class Particle {
  constructor(x, y, vx, vy, color, life = 0.5, size = 3) {
    this.x = x; this.y = y;
    this.vx = vx; this.vy = vy;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.dead = false;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }
}

export function burstParticles(x, y, color, count = 14, speed = 160) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    parts.push(new Particle(x, y, Math.cos(ang) * v, Math.sin(ang) * v, color, 0.25 + Math.random() * 0.35));
  }
  return parts;
}

// ---------- UFO ----------

export const UFO_SCORES = [50, 100, 150, 200, 250, 300];

export class Ufo {
  constructor(canvasW, y) {
    this.w = 16 * 3;
    this.h = 7 * 3;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.x = this.dir === 1 ? -this.w - 5 : canvasW + 5;
    this.y = y;
    this.speed = 110;
    this.canvasW = canvasW;
    this.dead = false;
  }

  update(dt) {
    this.x += this.dir * this.speed * dt;
    if (this.x > this.canvasW + this.w + 10 || this.x < -this.w - 10) this.dead = true;
  }

  get rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
}

// ---------- Bunker (destructible pixel grid) ----------

export const BUNKER_COLS = 22;
export const BUNKER_ROWS = 16;
export const BUNKER_PIXEL = 3; // logical px per bunker cell

/**
 * Build one bunker's pixel mask in the classic arch shape:
 * solid rectangle with a notched bottom-center + rounded top corners.
 */
export function makeBunkerGrid() {
  const g = Array.from({ length: BUNKER_ROWS }, () => Array(BUNKER_COLS).fill(1));
  // rounded top corners (staircase cut)
  const cut = [5, 3, 2, 1];
  cut.forEach((c, i) => {
    for (let x = 0; x < c; x++) {
      g[i][x] = 0;
      g[i][BUNKER_COLS - 1 - x] = 0;
    }
  });
  // bottom-center notch (inverted arch)
  for (let y = 10; y < BUNKER_ROWS; y++) {
    const inset = (y - 10) * 2 + 3;
    for (let x = inset; x < BUNKER_COLS - inset; x++) g[y][x] = 0;
  }
  return g;
}

export class Bunker {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.grid = makeBunkerGrid();
    this.pixel = BUNKER_PIXEL;
    this.w = BUNKER_COLS * BUNKER_PIXEL;
    this.h = BUNKER_ROWS * BUNKER_PIXEL;
  }

  get rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }

  /** Grid coords for a world-space point; null when outside the bunker. */
  cellAt(px, py) {
    const cx = Math.floor((px - this.x) / this.pixel);
    const cy = Math.floor((py - this.y) / this.pixel);
    if (cx < 0 || cx >= BUNKER_COLS || cy < 0 || cy >= BUNKER_ROWS) return null;
    return { cx, cy };
  }

  /** Bunker rect clipped to rows/cols that still contain solid pixels. */
  solidBounds() {
    let minX = BUNKER_COLS, maxX = -1, minY = BUNKER_ROWS, maxY = -1;
    for (let y = 0; y < BUNKER_ROWS; y++) {
      for (let x = 0; x < BUNKER_COLS; x++) {
        if (this.grid[y][x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return {
      x: this.x + minX * this.pixel,
      y: this.y + minY * this.pixel,
      w: (maxX - minX + 1) * this.pixel,
      h: (maxY - minY + 1) * this.pixel,
    };
  }

  /**
   * Carve a ragged circular blast around (cx, cy) in grid space.
   * radius in cells; raggedness via per-cell random keep chance.
   */
  blast(cx, cy, radius = 2.2, upward = false) {
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || x >= BUNKER_COLS || y < 0 || y >= BUNKER_ROWS) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius) continue;
        // bombs carve slightly upward-biased holes, shots round ones
        const bias = upward ? dy : 0;
        if (Math.random() < 1 - (dist / radius) * 0.6 - Math.abs(bias) * 0.06) {
          this.grid[y][x] = 0;
        }
      }
    }
  }

  /** Does a projectile rect hit any solid pixel of this bunker? */
  hitsProjectile(proj) {
    const b = this.solidBounds();
    if (!b || !rectsOverlap(proj.rect, b)) return null;
    const pts = proj.isBomb
      ? [ // sample several points of the bomb head
          { x: proj.x + proj.w / 2, y: proj.y + proj.h }, // bottom tip for bombs
          { x: proj.x, y: proj.y + proj.h },
          { x: proj.x + proj.w, y: proj.y + proj.h },
        ]
      : [
          { x: proj.x + proj.w / 2, y: proj.y },          // top tip for shots
          { x: proj.x, y: proj.y },
          { x: proj.x + proj.w, y: proj.y },
        ];
    for (const p of pts) {
      const cell = this.cellAt(p.x, p.y);
      if (cell && this.grid[cell.cy][cell.cx]) return cell;
    }
    // fall back to scanning overlapping cells
    const c0 = this.cellAt(proj.x, proj.y);
    const c1 = this.cellAt(proj.x + proj.w, proj.y + proj.h);
    if (c0 && c1) {
      for (let y = Math.min(c0.cy, c1.cy); y <= Math.max(c0.cy, c1.cy); y++) {
        for (let x = Math.min(c0.cx, c1.cx); x <= Math.max(c0.cx, c1.cx); x++) {
          if (this.grid[y]?.[x]) return { cx: x, cy: y };
        }
      }
    }
    return null;
  }
}

// ---------- Invader ----------

export class Invader {
  constructor(col, row, x, y, scale = 3) {
    this.col = col;
    this.row = row;
    this.type = rowType(row);
    this.w = TYPE_META[this.type].sprite[0][0].length * scale;
    this.h = TYPE_META[this.type].sprite[0].length * scale;
    this.x = x;
    this.y = y;
    this.alive = true;
    this.frame = 0;
    this.score = TYPE_META[this.type].score;
    this.color = TYPE_META[this.type].color;
  }

  toggleFrame() { this.frame = 1 - this.frame; }

  get rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
}

/** Build the classic 5x11 fleet with spacing. */
export function makeFleet(originX, originY, spacingX = 54, spacingY = 44) {
  const fleet = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 11; col++) {
      fleet.push(new Invader(col, row, originX + col * spacingX, originY + row * spacingY));
    }
  }
  return fleet;
}
