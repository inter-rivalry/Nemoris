export class TouchControls {
  constructor() {
    this.state = { x: 0, y: 0, grab: false, dash: false, trap: false };
    this.enabled = matchMedia('(pointer: coarse)').matches;

    this.zone = document.getElementById('joystick-zone');
    this.knob = document.getElementById('joystick-knob');
    this.buttons = {
      grab: document.getElementById('btn-grab'),
      dash: document.getElementById('btn-dash'),
      trap: document.getElementById('btn-trap'),
    };

    if (this.enabled) this._bindJoystick();
    this._bindButtons();
  }

  _bindJoystick() {
    let activeId = null;
    let center = { x: 0, y: 0 };
    const maxR = 52;

    const onStart = (e) => {
      const t = e.changedTouches[0];
      activeId = t.identifier;
      const r = this.zone.getBoundingClientRect();
      center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      onMove(e);
    };

    const onMove = (e) => {
      if (activeId === null) return;
      const t = [...e.changedTouches].find(t => t.identifier === activeId);
      if (!t) return;
      let dx = t.clientX - center.x;
      let dy = t.clientY - center.y;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.state.x = dx / maxR;
      this.state.y = -dy / maxR;
    };

    const onEnd = (e) => {
      const t = [...e.changedTouches].find(t => t.identifier === activeId);
      if (!t) return;
      activeId = null;
      this.knob.style.transform = 'translate(0,0)';
      this.state.x = 0;
      this.state.y = 0;
    };

    this.zone.addEventListener('touchstart', onStart, { passive: false });
    this.zone.addEventListener('touchmove', onMove, { passive: false });
    this.zone.addEventListener('touchend', onEnd);
    this.zone.addEventListener('touchcancel', onEnd);
  }

  _bindButtons() {
    const hold = (el, key) => {
      if (!el) return;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); this.state[key] = true; }, { passive: false });
      el.addEventListener('touchend', () => { this.state[key] = false; });
      el.addEventListener('touchcancel', () => { this.state[key] = false; });
      el.addEventListener('mousedown', () => { this.state[key] = true; });
      el.addEventListener('mouseup', () => { this.state[key] = false; });
    };
    hold(this.buttons.grab, 'grab');
    hold(this.buttons.dash, 'dash');
    hold(this.buttons.trap, 'trap');
  }

  getInput() { return this.state; }
}
