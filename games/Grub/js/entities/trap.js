import * as THREE from 'three';
import { CONFIG } from '../config/settings.js';

export class Trap {
  constructor(scene, position, owner) {
    this.scene = scene;
    this.owner = owner;
    this.life = CONFIG.TRAP_LIFETIME;
    this.triggered = false;

    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.8, 0.05, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.mesh.position.copy(position);
    this.mesh.position.y = 0.03;
    scene.add(this.mesh);
  }

  get position() { return this.mesh.position; }

  update(dt) {
    this.life -= dt;
    if (this.life <= 0) this.destroy();
  }

  destroy() {
    this.scene.remove(this.mesh);
    this.triggered = true;
  }
}
