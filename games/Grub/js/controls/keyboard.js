
export class Keyboard {
  constructor() {
    this.keys = {};

    window.addEventListener('keydown', e => {
      this.keys[e.code] = true;
    });

    window.addEventListener('keyup', e => {
      this.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      this.keys = {};
    });
  }

  getDirection() {
    let x = 0;
    let z = 0;

    if (this.keys['KeyA'] || this.keys['ArrowLeft']) x--;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) x++;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) z--;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) z++;

    return { x, z };
  }
}
