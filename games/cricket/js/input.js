
import * as THREE from 'three';

export function setupInput(camera, canvas, gameState) {
    const keys = {};

    const sensitivity = 0.002;

    let yaw = 0;
    let pitch = 0;

    window.addEventListener('keydown', event => {
        keys[event.code] = true;
    });

    window.addEventListener('keyup', event => {
        keys[event.code] = false;
    });

    document.addEventListener('mousemove', event => {
        if (document.pointerLockElement !== canvas) return;

        yaw -= event.movementX * sensitivity;
        pitch -= event.movementY * sensitivity;

        pitch = THREE.MathUtils.clamp(
            pitch,
            -Math.PI / 2.2,
            Math.PI / 2.2
        );

        camera.rotation.order = 'YXZ';
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;
    });

    const direction = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();

    const speed = 5;

    window.cricketInput = {
        keys,
        update(delta) {
            if (!gameState.started || gameState.paused) return;

            forward.set(
                -Math.sin(yaw),
                0,
                -Math.cos(yaw)
            );

            right.set(
                Math.cos(yaw),
                0,
                -Math.sin(yaw)
            );

            direction.set(0, 0, 0);

            if (keys['KeyW']) direction.add(forward);
            if (keys['KeyS']) direction.sub(forward);
            if (keys['KeyD']) direction.add(right);
            if (keys['KeyA']) direction.sub(right);

            if (direction.lengthSq() > 0) {
                direction.normalize();
                camera.position.addScaledVector(
                    direction,
                    speed * delta
                );
            }

            // Keep camera at player eye height
            camera.position.y = 2.1;
        }
    };
}
