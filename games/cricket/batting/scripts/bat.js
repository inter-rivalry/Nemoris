
import * as THREE from 'three';

export function createBat(camera) {

    const batGroup = new THREE.Group();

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
    // BACKLIFT → FORWARD SWING → FOLLOW THROUGH
    // =================================

    let swinging = false;
    let swingTime = 0;

    const swingDuration = 0.65;

    const restingPosition = batGroup.position.clone();
    const restingRotation = batGroup.rotation.clone();

    const backliftPosition = restingPosition.clone().add(
        new THREE.Vector3(-0.12, 0.13, -0.12)
    );

    const backliftRotation = restingRotation.clone();
    backliftRotation.x -= 0.30;
    backliftRotation.z -= 0.18;

    const contactPosition = restingPosition.clone().add(
        new THREE.Vector3(0.02, -0.08, 0.48)
    );

    const contactRotation = restingRotation.clone();
    contactRotation.x += 0.85;
    contactRotation.z += 0.08;

    const followPosition = restingPosition.clone().add(
        new THREE.Vector3(0.08, 0.12, 0.35)
    );

    const followRotation = restingRotation.clone();
    followRotation.x += 1.15;
    followRotation.z += 0.15;

    function smoothStep(t) {
        return t * t * (3 - 2 * t);
    }

    function interpolateVector(a, b, t) {
        return a.clone().lerp(b, smoothStep(t));
    }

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

        if (progress < 0.28) {

            // Phase 1: Backlift
            const t = progress / 0.28;

            batGroup.position.copy(
                interpolateVector(restingPosition, backliftPosition, t)
            );

            batGroup.rotation.set(
                THREE.MathUtils.lerp(
                    restingRotation.x,
                    backliftRotation.x,
                    smoothStep(t)
                ),
                THREE.MathUtils.lerp(
                    restingRotation.y,
                    backliftRotation.y,
                    smoothStep(t)
                ),
                THREE.MathUtils.lerp(
                    restingRotation.z,
                    backliftRotation.z,
                    smoothStep(t)
                )
            );

        } else if (progress < 0.68) {

            // Phase 2: Forward downswing
            const t = (progress - 0.28) / 0.40;

            batGroup.position.copy(
                interpolateVector(backliftPosition, contactPosition, t)
            );

            batGroup.rotation.set(
                THREE.MathUtils.lerp(
                    backliftRotation.x,
                    contactRotation.x,
                    smoothStep(t)
                ),
                THREE.MathUtils.lerp(
                    backliftRotation.y,
                    contactRotation.y,
                    smoothStep(t)
                ),
                THREE.MathUtils.lerp(
                    backliftRotation.z,
                    contactRotation.z,
                    smoothStep(t)
                )
            );

        } else {

            // Phase 3: Follow-through
            const t = (progress - 0.68) / 0.32;

            batGroup.position.copy(
                interpolateVector(contactPosition, followPosition, t)
            );

            batGroup.rotation.set(
                THREE.MathUtils.lerp(
                    contactRotation.x,
                    followRotation.x,
                    smoothStep(t)
                ),
                THREE.MathUtils.lerp(
                    contactRotation.y,
                    followRotation.y,
                    smoothStep(t)
                ),
                THREE.MathUtils.lerp(
                    contactRotation.z,
                    followRotation.z,
                    smoothStep(t)
                )
            );
        }

        if (progress >= 1) {

            swinging = false;

            batGroup.position.copy(restingPosition);
            batGroup.rotation.copy(restingRotation);
        }
    }

    console.log('PROJECT CRICKET: Forward batting swing loaded.');

    return {
        update,
        swing,
        batGroup
    };
}
