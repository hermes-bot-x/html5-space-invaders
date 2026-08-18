// ============================================================
// input.js — keyboard handling: held keys + edge-triggered actions
// ============================================================

const HELD_ACTIONS = new Set([
  'ArrowLeft', 'KeyA',   // move left
  'ArrowRight', 'KeyD',  // move right
]);

const PREVENT_DEFAULT = new Set([
  'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
]);

export class Input {
  /**
   * @param {Object} handlers - edge callbacks: { fire, start, pauseToggle, restart, mute }
   */
  constructor(handlers = {}) {
    this.keys = new Set();      // currently held KeyCodes
    this.handlers = handlers;
    this._enabled = true;

    this._onKeyDown = (e) => {
      if (PREVENT_DEFAULT.has(e.code)) e.preventDefault();
      if (!this._enabled) return;

      if (HELD_ACTIONS.has(e.code)) {
        this.keys.add(e.code);
        return;
      }
      if (e.repeat) return; // edge-triggered actions only

      switch (e.code) {
        case 'Space':
          this.handlers.fire?.();
          break;
        case 'Enter':
          this.handlers.start?.();
          break;
        case 'KeyP':
        case 'Escape':
          this.handlers.pauseToggle?.();
          break;
        case 'KeyR':
          this.handlers.restart?.();
          break;
        case 'KeyM':
          this.handlers.mute?.();
          break;
      }
    };

    this._onKeyUp = (e) => this.keys.delete(e.code);

    this._onBlur = () => this.keys.clear();

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  /** True while a left-move control is held. */
  get left()  { return this.keys.has('ArrowLeft') || this.keys.has('KeyA'); }

  /** True while a right-move control is held. */
  get right() { return this.keys.has('ArrowRight') || this.keys.has('KeyD'); }

  /** Used by the game to swallow edge actions while in states that ignore them. */
  set enabled(v) { this._enabled = v; }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.keys.clear();
  }
}
