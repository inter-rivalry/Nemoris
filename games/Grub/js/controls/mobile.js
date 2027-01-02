
export class MobileControls {
  constructor() {
    this.joystick = document.getElementById('joystick');
    this.knob = document.getElementById('joystick-knob');

    this.x = 0;
    this.y = 0;
    this.active = false;

    this.joystick.addEventListener(
      'pointerdown', e => {
        this.active = true;
        this.joystick.setPointerCapture(e.pointerId);
        this.move(e);
      }
    );

    this.joystick.addEventListener(
      'pointermove', e => {
        if (this.active) this.move(e);
      }
    );

    const release = () => {
      this.active = false;
      this.x = 0;
      this.y = 0;
      this.knob.style.transform = 'translate(0px, 0px)';
    };

    this.joystick.addEventListener('pointerup', release);
    this.joystick.addEventListener('pointercancel', release);
  }

  move(e) {
    const rect = this.joystick.getBoundingClientRect();

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = e.clientX - centerX;
    let dy = e.clientY - centerY;

    const max = 35;
    const length = Math.hypot(dx, dy);

    if (length > max) {
      dx = dx / length * max;
      dy = dy / length * max;
    }

    this.x = dx / max;
    this.y = dy / max;

    this.knob.style.transform =
      `translate(${dx}px, ${dy}px)`;
  }

  getDirection() {
    return { x: this.x, z: this.y };
  }
}
