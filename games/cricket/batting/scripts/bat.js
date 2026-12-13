
import * as THREE from 'three';

export function createBat(camera) {

    const batGroup = new THREE.Group();

    // =================================
    // BAT BLADE
    // =================================

    const bladeShape = new THREE.Shape();

    bladeShape.moveTo(-0.10, -0.65);
    bladeShape.lineTo(0.10, -0.65);
    bladeShape.lineTo(0.13, -0.45);
    bladeShape.lineTo(0.11, 0.08);
    bladeShape.lineTo(-0.11, 0.08);
    bladeShape.lineTo(-0.13, -0.45);
    bladeShape.closePath();

    const bladeGeometry = new THREE.ExtrudeGeometry(
        bladeShape,
        {
            depth: 0.055,
            bevelEnabled: true,
            bevelSegments: 2,
            bevelSize: 0.012,
            bevelThickness: 0.012
        }
    );

    const blade = new THREE.Mesh(
        bladeGeometry,
        new THREE.MeshStandardMaterial({
            color: 0xd9ad68,
            roughness: 0.7
        })
    );

    blade.position.z = -0.025;
    blade.castShadow = true;
    batGroup.add(blade);

    // =================================
    // BAT HANDLE
    // =================================

    const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.48, 12),
        new THREE.MeshStandardMaterial({
            color: 0x26252b,
            roughness: 0.9
        })
    );

    handle.position.y = 0.31;
    batGroup.add(handle);

    // =================================
    // HANDLE GRIP
    // =================================

    const gripMaterial = new THREE.MeshStandardMaterial({
        color: 0x1689c9,
        roughness: 0.85
    });

    for (let i = 0; i < 5; i++) {

        const band = new THREE.Mesh(
            new THREE.TorusGeometry(0.035, 0.008, 6, 12),
            gripMaterial
        );

        band.rotation.x = Math.PI / 2;
        band.position.y = 0.15 + i * 0.055;

        batGroup.add(band);
    }

    // =================================
    // GLOVE MATERIALS
    // =================================

    const gloveMaterial = new THREE.MeshStandardMaterial({
        color: 0xf0f2f4,
        roughness: 0.9
    });

    const gloveAccent = new THREE.MeshStandardMaterial({
        color: 0x1689c9,
        roughness: 0.8
    });

    // =================================
    // CREATE BATTER GLOVES
    // =================================

    function createGlove(yPosition, flip = false) {

        const glove = new THREE.Group();

        const direction = flip ? -1 : 1;

        // Palm
        const palm = new THREE.Mesh(
            new THREE.SphereGeometry(0.105, 16, 12),
            gloveMaterial
        );

        palm.scale.set(1.05, 0.85, 0.65);
        palm.position.set(0.015 * direction, 0, 0.015);
        glove.add(palm);

        // Four fingers
        for (let i = 0; i < 4; i++) {

            const finger = new THREE.Mesh(
                new THREE.CapsuleGeometry(0.023, 0.075, 4, 8),
                gloveMaterial
            );

            finger.rotation.z = Math.PI / 2;
            finger.position.set(
                -0.065 * direction,
                0.045 - i * 0.04,
                -0.025
            );

            glove.add(finger);
        }

        // Thumb
        const thumb = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.025, 0.065, 4, 8),
            gloveMaterial
        );

        thumb.rotation.z = direction * -0.65;
        thumb.position.set(0.10 * direction, -0.015, 0.015);

        glove.add(thumb);

        // Wrist cuff
        const cuff = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, 0.065, 0.09),
            gloveAccent
        );

        cuff.position.y = -0.105;
        glove.add(cuff);

        // Small glove padding
        const padding = new THREE.Mesh(
            new THREE.BoxGeometry(0.10, 0.025, 0.025),
            gloveAccent
        );

        padding.position.set(0, 0.065, 0.065);
        glove.add(padding);

        glove.position.set(
            0,
            yPosition,
            0
        );

        glove.scale.setScalar(0.75);

        batGroup.add(glove);

        return glove;
    }

    // Two hands holding the handle
    const lowerHand = createGlove(0.20);
    const upperHand = createGlove(0.38, true);

    // =================================
    // FOREARM SLEEVES
    // =================================

    const sleeveMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9
    });

    function createSleeve(y) {

        const sleeve = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.065,
                0.085,
                0.22,
                12
            ),
            sleeveMaterial
        );

        sleeve.position.set(0, y, 0.025);
        sleeve.rotation.z = 0.08;

        batGroup.add(sleeve);
    }

    createSleeve(0.04);
    createSleeve(0.56);

    // =================================
    // FIRST-PERSON POSITION
    // =================================

    // Low cricket batting guard stance
batGroup.position.set(0.42, -0.55, -0.78);

batGroup.rotation.set(
    -0.18,
    -0.12,
    0.42
);

    camera.add(batGroup);

    // =================================
    // SWING ANIMATION
    // =================================

    let swinging = false;
    let swingTime = 0;

    const swingDuration = 0.38;

    const restingRotation = batGroup.rotation.clone();

    function swing() {

        if (swinging) return;

        swinging = true;
        swingTime = 0;
    }

    window.addEventListener('keydown', event => {

        if (
            event.code === 'Space' &&
            !event.repeat &&
            window.cricketGameState?.started
        ) {
            event.preventDefault();
            swing();
        }
    });

    window.addEventListener('mousedown', event => {

        if (
            event.button === 0 &&
            window.cricketGameState?.started
        ) {
            swing();
        }
    });

    function update(delta) {

        if (!swinging) return;

        swingTime += delta;

        const progress = Math.min(
            swingTime / swingDuration,
            1
        );

        const smooth = progress * progress * (3 - 2 * progress);
        const swingAngle = Math.sin(smooth * Math.PI);

        batGroup.rotation.z =
            restingRotation.z - swingAngle * 1.35;

        batGroup.rotation.x =
            restingRotation.x - swingAngle * 0.75;

        batGroup.rotation.y =
            restingRotation.y + swingAngle * 0.35;

        if (progress >= 1) {

            swinging = false;
            batGroup.rotation.copy(restingRotation);
        }
    }

    console.log('PROJECT CRICKET: Bat, gloves and batting stance loaded.');

    return {
        update,
        swing,
        batGroup
    };
}
