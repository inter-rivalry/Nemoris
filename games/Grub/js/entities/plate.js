import * as THREE from 'three';

export class Plate {
  constructor(scene, position, color) {
    this.mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 0.15, 24),
      new THREE.MeshBasicMaterial({ color })
    );
    this.mesh.position.copy(position);
    this.mesh.position.y = 0.08;
    scene.add(this.mesh);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.7, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.copy(this.mesh.position);
    this.ring.position.y = 0.02;
    scene.add(this.ring);
  }

  get position() { return this.mesh.position; }
}
