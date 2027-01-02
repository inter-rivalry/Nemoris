import { TouchControls } from './touch.js';

export class Input {
  constructor() {
    this.keys = {};
    this.touch = new TouchControls();

    window.addEventListener('keydown', e => { this.keys[e.code] = true; });
    window.addEventListener('keyup',   e => { this.keys[e.code] = false; });
  }

  getPlayerInput(playerIndex) {
    if (playerIndex === 0) {
      if (this.touch.enabled) {
        const t = this.touch.getInput();
        return { x: t.x, y: t.y, grab: t.grab, dash: t.dash, trap: t.trap };
      }
      return this._keyboardInput();
    }
    const pad = this._getGamepad(playerIndex - 1);
    if (pad) return this._gamepadInput(pad);
    return { x: 0, y: 0, grab: false, dash: false, trap: false };
  }

  _keyboardInput() {
    let x = 0, y = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft'])  x -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown'])  y -= 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp'])    y += 1;
    const len = Math.hypot(x, y) || 1;
    return {
      x: x / len, y: y / len,
      grab: !!this.keys['Space'],
      dash: !!this.keys['ShiftLeft'] || !!this.keys['ShiftRight'],
      trap: !!this.keys['KeyE'],
    };
  }

  _getGamepad(index) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    return pads[index] || null;
  }

  _gamepadInput(pad) {
    const ax = pad.axes[0] || 0;
    const ay = -(pad.axes[1] || 0);
    return {
      x: ax, y: ay,
      grab: pad.buttons[0]?.pressed || false,
      dash: pad.buttons[1]?.pressed || false,
      trap: pad.buttons[2]?.pressed || false,
    };
  }
}
