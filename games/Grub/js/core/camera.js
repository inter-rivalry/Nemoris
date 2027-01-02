
import * as THREE from 'three';

export class FollowCamera {
  constructor(camera) {
    this.camera = camera;

    this.offset = new THREE.Vector3(0, 5, 8);

    this.targetPosition = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();

    this.smoothness = 5;
  }

  update(dt, character) {
    const target = character.group.position;

    const rotatedOffset = this.offset.clone()
      .applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        character.group.rotation.y
      );

    this.targetPosition.copy(target).add(rotatedOffset);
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
