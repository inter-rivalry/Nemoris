
import * as THREE from 'three';

export class Character {
  constructor(scene, color = 0xffce48) {
    this.group = new THREE.Group();

    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.65
    });

    // Bean body
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 32, 32),
      material
    );

    body.scale.set(0.85, 1.15, 0.72);
    body.position.y = 1.15;
    body.castShadow = true;
    this.group.add(body);

    // Eyes
    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff
    });

    const pupilMaterial = new THREE.MeshStandardMaterial({
      color: 0x171727
    });

    this.addEye(-0.19, 1.45, 0.48, eyeMaterial, pupilMaterial);
    this.addEye(0.19, 1.45, 0.48, eyeMaterial, pupilMaterial);

    // Arms
    const armGeometry = new THREE.SphereGeometry(
      0.19, 16, 16
    );

    this.leftArm = new THREE.Mesh(
      armGeometry, material
    );

    this.rightArm = new THREE.Mesh(
      armGeometry, material
    );

    this.leftArm.position.set(-0.55, 1.05, 0);
    this.rightArm.position.set(0.55, 1.05, 0);

    this.group.add(this.leftArm, this.rightArm);

    // Feet
    const footGeometry = new THREE.SphereGeometry(
      0.23, 16, 16
    );

    this.leftFoot = new THREE.Mesh(
      footGeometry, material
    );

    this.rightFoot = new THREE.Mesh(
      footGeometry, material
    );

    this.leftFoot.scale.set(1, 0.65, 1.3);
    this.rightFoot.scale.set(1, 0.65, 1.3);

    this.leftFoot.position.set(-0.25, 0.22, 0.05);
    this.rightFoot.position.set(0.25, 0.22, 0.05);

    this.group.add(this.leftFoot, this.rightFoot);

    // Ground shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.8, 32),
      new THREE.MeshBasicMaterial({
        color: 0x26334a,
        transparent: true,
        opacity: 0.22
      })
    );

    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.group.add(shadow);

    scene.add(this.group);

    this.velocity = new THREE.Vector3();
    this.speed = 5;
    this.moving = false;
    this.walkTime = 0;
  }

  addEye(x, y, z, white, dark) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 20, 20),
      white
    );

    eye.position.set(x, y, z);
    this.group.add(eye);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 16, 16),
      dark
    );

    pupil.position.set(x, y, z + 0.085);
    this.group.add(pupil);
  }

  update(dt, direction) {
    this.moving = direction.lengthSq() > 0.001;

    if (this.moving) {
      const move = direction.clone().normalize();

      this.group.position.addScaledVector(
        move,
        this.speed * dt
      );

      this.group.rotation.y = Math.atan2(
        move.x,
        move.z
      );

      this.walkTime += dt * 10;

      this.leftFoot.position.y =
        0.22 + Math.max(0, Math.sin(this.walkTime)) * 0.12;

      this.rightFoot.position.y =
        0.22 + Math.max(0, Math.sin(this.walkTime + Math.PI)) * 0.12;

      this.leftArm.position.y =
        1.05 + Math.sin(this.walkTime + Math.PI) * 0.09;

      this.rightArm.position.y =
        1.05 + Math.sin(this.walkTime) * 0.09;

    } else {
      this.leftFoot.position.y = 0.22;
      this.rightFoot.position.y = 0.22;
      this.leftArm.position.y = 1.05;
      this.rightArm.position.y = 1.05;
    }

    // Gentle idle movement
    this.group.position.y =
      this.moving ? 0 : Math.sin(performance.now() * 0.002) * 0.035;
  }
}
