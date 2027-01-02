import * as THREE from 'three';
import { CONFIG } from '../config/settings.js';
import { clamp } from '../utils/math.js';

export class Player {
  constructor(scene, index) {
    this.index = index;
    this.color = CONFIG.PLAYER_COLORS[index];

    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: this.color })
    );
    this.mesh.position.y = 0.5;

    const angle = (index / CONFIG.PLAYERS) * Math.PI * 2;
    this.mesh.position.x = Math.cos(angle) * 6;
    this.mesh.position.z = Math.sin(angle) * 6;

    // carried-food indicator (small sphere on top)
    this.carryIndicator = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.carryIndicator.position.y = 1.1;
    this.carryIndicator.visible = false;
    this.mesh.add(this.carryIndicator);

    scene.add(this.mesh);

    this.carrying = null;
    this.stunTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.trapCooldown = 0;
  }

  get position() { return this.mesh.position; }

  update(dt, input, arenaHalf) {
    // timers
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.trapCooldown = Math.max(0, this.trapCooldown - dt);

    const stunned = this.stunTimer > 0;

    if (input.dash && this.dashCooldown <= 0 && !stunned) {
      this.dashTimer = CONFIG.DASH_DURATION;
      this.dashCooldown = CONFIG.DASH_COOLDOWN;
    }

    let speed = CONFIG.MOVE_SPEED;
    if (this.carrying) speed *= CONFIG.CARRY_SPEED_MULT;
    if (this.dashTimer > 0) speed = CONFIG.DASH_SPEED;
    if (stunned) speed = 0;

    this.mesh.position.x += input.x * speed * dt;
    this.mesh.position.z -= input.y * speed * dt;

    this.mesh.position.x = clamp(this.mesh.position.x, -arenaHalf, arenaHalf);
    this.mesh.position.z = clamp(this.mesh.position.z, -arenaHalf, arenaHalf);

    this.carryIndicator.visible = !!this.carrying;
  }

  stun(duration) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.carrying = null;
  }
}
