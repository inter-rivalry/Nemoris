
import * as THREE from 'three';

export class FollowCamera {
  constructor(camera) {
    this.camera = camera;

    // Fixed camera position behind the player
    this.offset = new THREE.Vector3(0, 5, 8);

    this.targetPosition = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();

    this.smoothness = 6;
  }

  update(dt, character) {
    const target = character.group.position;

    // DO NOT rotate camera around player
    this.targetPosition.copy(target).add(this.offset);

    this.lookTarget.copy(target);
    this.lookTarget.y += 1.1;

    const smooth = 1 - Math.exp(
      -this.smoothness * dt
    );

    this.camera.position.lerp(
      this.targetPosition,
      smooth
    );

    this.camera.lookAt(this.lookTarget);
  }
}
