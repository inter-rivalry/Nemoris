import * as THREE from 'three';

export class Food {
  constructor(scene, position, color = 0xffe066) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 16),
      new THREE.MeshBasicMaterial({ color })
    );
    this.mesh.position.copy(position);
    this.mesh.position.y = 0.5;
    scene.add(this.mesh);
    this.carriedBy = null;
    this.delivered = false;
    this.scene = scene;
  }

  get position() { return this.mesh.position; }

  attachTo(player) {
    this.carriedBy = player;
    // reparent visually
    this.scene.remove(this.mesh);
    this.mesh.position.set(0, 1.5, 0);
    player.mesh.add(this.mesh);
  }

  detach() {
    if (this.carriedBy) {
      this.carriedBy.mesh.remove(this.mesh);
      this.scene.add(this.mesh);
    }
    this.carriedBy = null;
  }

  destroy() {
    this.detach();
    this.scene.remove(this.mesh);
    this.delivered = true;
  }
}
