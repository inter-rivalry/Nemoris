
import * as THREE from 'three';

export function createCricketBall(scene) {

    const ballGroup = new THREE.Group();

    const ballRadius = 0.115;

    // Red leather cricket ball
    const ball = new THREE.Mesh(
        new THREE.SphereGeometry(ballRadius, 32, 24),
        new THREE.MeshStandardMaterial({
            color: 0x9f1018,
            roughness: 0.48,
            metalness: 0
        })
    );

    ball.castShadow = true;
    ball.receiveShadow = true;
    ballGroup.add(ball);

    // White seam
    const seam = new THREE.Mesh(
        new THREE.TorusGeometry(0.085, 0.006, 8, 48),
        new THREE.MeshStandardMaterial({
            color: 0xf4e8d0,
            roughness: 0.8
        })
    );

    seam.rotation.x = Math.PI / 2;
    seam.rotation.y = 0.35;
    ballGroup.add(seam);

    // Second seam detail
    const seamDetail = seam.clone();
    seamDetail.rotation.z = 0.35;
    ballGroup.add(seamDetail);

    scene.add(ballGroup);

    const state = {
        active: false,
        bounced: false,
        velocity: new THREE.Vector3(),
        gravity: 9.81,
        bounce: 0.48
    };

    function deliver(options = {}) {

        const speed = options.speed ?? 24;
        const lateral = options.lateral ?? 0;

        ballGroup.position.set(
            0,
            1.8,
            -20
        );

        state.velocity.set(
            lateral,
            -1,
            speed
        );

        state.active = true;
        state.bounced = false;
    }

    function reset() {
        state.active = false;
        ballGroup.position.set(0, -10, -20);
        state.velocity.set(0, 0, 0);
    }

    function update(delta) {

        if (!state.active) return;

        state.velocity.y -= state.gravity * delta;

        ballGroup.position.addScaledVector(
            state.velocity,
            delta
        );

        // Ball rotation
        ballGroup.rotation.x += state.velocity.z * delta * 0.8;
        ballGroup.rotation.z += state.velocity.x * delta * 0.8;

        // Pitch bounce
        if (ballGroup.position.y <= ballRadius + 0.08) {

            ballGroup.position.y = ballRadius + 0.08;

            if (!state.bounced) {

                state.velocity.y = Math.abs(
                    state.velocity.y * state.bounce
                );

                state.velocity.z *= 0.92;
                state.bounced = true;

            } else {
                reset();
            }
        }

        // Safety boundary
        if (ballGroup.position.z > 15) {
            reset();
        }
    }

    reset();

    console.log('PROJECT CRICKET: Cricket ball loaded.');

    return {
        deliver,
        update,
        reset,
        ballGroup,
        get active() {
            return state.active;
        }
    };
}
