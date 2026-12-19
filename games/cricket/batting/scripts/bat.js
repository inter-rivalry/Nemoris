
import * as THREE from 'three';

export function createBat(camera) {

    const batGroup = new THREE.Group();
    const bladePivot = new THREE.Group();
    batGroup.add(bladePivot);

    const woodMaterial = new THREE.MeshStandardMaterial({
        color: 0xd9ad68,
        roughness: 0.7
    });

    const handleMaterial = new THREE.MeshStandardMaterial({
        color: 0x26252b,
        roughness: 0.9
    });

    const gripMaterial = new THREE.MeshStandardMaterial({
        color: 0x1689c9,
        roughness: 0.85
    });

    const gloveMaterial = new THREE.MeshStandardMaterial({
        color: 0xf0f2f4,
        roughness: 0.9
    });

    const gloveAccent = new THREE.MeshStandardMaterial({
        color: 0x1689c9,
        roughness: 0.8
    });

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
        woodMaterial
    );

    blade.position.z = -0.025;
    blade.castShadow = true;

    batGroup.add(blade);
    bladePivot.add(blade);
    bladePivot.position.set(0, 0.08, 0);

    // =================================
    // HANDLE - ABOVE THE BLADE
    // =================================

    const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.035,
            0.035,
            0.48,
            16
        ),
        handleMaterial
    );

    handle.position.set(0, 0.31, 0);
    batGroup.add(handle);

    // =================================
    // GRIP
    // =================================

    for (let i = 0; i < 5; i++) {

        const band = new THREE.Mesh(
            new THREE.TorusGeometry(
                0.035,
                0.008,
                6,
                16
            ),
            gripMaterial
        );

        band.rotation.x = Math.PI / 2;
        band.position.y = 0.15 + i * 0.055;

        batGroup.add(band);
    }

    // =================================
    // GLOVES
    // =================================

    function createGlove(yPosition, flip = false) {

        const glove = new THREE.Group();
        const direction = flip ? -1 : 1;

        const palm = new THREE.Mesh(
            new THREE.SphereGeometry(0.105, 16, 12),
            gloveMaterial
        );

        palm.scale.set(1.05, 0.85, 0.65);
        palm.position.set(0.015 * direction, 0, 0.015);

        glove.add(palm);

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

        const thumb = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.025, 0.065, 4, 8),
            gloveMaterial
        );

        thumb.rotation.z = direction * -0.65;
        thumb.position.set(0.10 * direction, -0.015, 0.015);

        glove.add(thumb);

        const cuff = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, 0.065, 0.09),
            gloveAccent
        );

        cuff.position.y = -0.105;
        glove.add(cuff);

        const padding = new THREE.Mesh(
            new THREE.BoxGeometry(0.10, 0.025, 0.025),
            gloveAccent
        );

        padding.position.set(0, 0.065, 0.065);
        glove.add(padding);

        glove.position.set(0, yPosition, 0);
        glove.scale.setScalar(0.75);

        batGroup.add(glove);

        return glove;
    }

    // Hands close together around handle
    createGlove(0.20);
    createGlove(0.38, true);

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
    // FIRST PERSON POSITION
    // =================================

    batGroup.position.set(
        0.42,
        -0.55,
        -0.78
    );

    // Blade down, handle above
    batGroup.rotation.set(
        -0.18,
        -0.12,
        0.42
    );

    camera.add(batGroup);

    // =================================
    // SWING ANIMATION
    // =================================

    // =================================
    // WRIST-DRIVEN BAT SWING
    // =================================

    let swinging = false;
    let swingTime = 0;

    const swingDuration = 0.42;

    const restingBladeRotation = bladePivot.rotation.clone();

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

        const swingAmount = Math.sin(progress * Math.PI);

        // Rotate blade forward around wrist pivot
        bladePivot.rotation.x =
            restingBladeRotation.x + swingAmount * 1.25;

        bladePivot.rotation.z =
            restingBladeRotation.z - swingAmount * 0.12;

        if (progress >= 1) {
            swinging = false;
            bladePivot.rotation.copy(restingBladeRotation);
        }
    }

    console.log('PROJECT CRICKET: Wrist-driven bat swing loaded.');

    return {
        update,
        swing,
        batGroup,
        bladePivot
    };
}
