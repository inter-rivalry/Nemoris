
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

    const seamDetail = seam.clone();
    seamDetail.rotation.z = 0.35;
    ballGroup.add(seamDetail);

    scene.add(ballGroup);

    const state = {
        active: false,
        bounced: false,
        hit: false,
        velocity: new THREE.Vector3(),
        gravity: 9.81,
        bounce: 0.48
    };

    function deliver(options = {}) {

        const speed = options.speed ?? 24;
        const lateral = options.lateral ?? 0;

        // Starting point at the bowling end
        ballGroup.position.set(
            lateral,
            1.8,
            -20
        );

        // Travel towards the batter
        state.velocity.set(
            lateral * 0.15,
            -1,
            speed
        );

        state.active = true;
        state.bounced = false;
        state.hit = false;
    }

    function hit(direction, power = 20) {

        if (!state.active || state.hit) return false;

        const shotDirection = direction.clone().normalize();

        state.velocity.copy(
            shotDirection.multiplyScalar(power)
        );

        state.velocity.y = Math.max(state.velocity.y, 3);

        state.hit = true;
        state.bounced = false;

        return true;
    }

    function reset() {

        state.active = false;
        state.bounced = false;
        state.hit = false;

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

        // Pitch bounce only before the batter hits it
        if (
            !state.hit &&
            ballGroup.position.y <= ballRadius + 0.08
        ) {

            ballGroup.position.y = ballRadius + 0.08;

            if (!state.bounced) {

                state.velocity.y = Math.abs(
                    state.velocity.y * state.bounce
                );

                state.velocity.z *= 0.92;

                state.bounced = true;

            } else {
                reset();
                return;
            }
        }

        // Shot or delivery leaves playable area
        if (
            ballGroup.position.z > 45 ||
            ballGroup.position.z < -30 ||
            Math.abs(ballGroup.position.x) > 35 ||
            ballGroup.position.y < -2 ||
            ballGroup.position.y > 35
        ) {
            reset();
        }
    }

    reset();

    console.log('PROJECT CRICKET: Advanced ball physics loaded.');

    return {
        deliver,
        hit,
        update,
        reset,

        ballGroup,

        getPosition() {
            return ballGroup.position;
        },

        getVelocity() {
            return state.velocity;
        },

        get active() {
            return state.active;
        },

        get bounced() {
            return state.bounced;
        },

        get wasHit() {
            return state.hit;
        }
    };
}
