
import * as THREE from 'three';

export function createBat(camera) {

    const batGroup = new THREE.Group();

    // Bat blade shape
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

    const bladeMaterial = new THREE.MeshStandardMaterial({
        color: 0xd9ad68,
        roughness: 0.7
    });

    const blade = new THREE.Mesh(
        bladeGeometry,
        bladeMaterial
    );

    blade.position.z = -0.025;
    blade.castShadow = true;

    batGroup.add(blade);

    // Bat handle
    const handleGeometry = new THREE.CylinderGeometry(
        0.035,
        0.035,
        0.48,
        12
    );

    const handleMaterial = new THREE.MeshStandardMaterial({
        color: 0x26252b,
        roughness: 0.9
    });

    const handle = new THREE.Mesh(
        handleGeometry,
        handleMaterial
    );

    handle.position.y = 0.31;
    handle.castShadow = true;

    batGroup.add(handle);

    // Grip bands
    const gripMaterial = new THREE.MeshStandardMaterial({
        color: 0x1689c9,
        roughness: 0.85
    });

    for (let i = 0; i < 5; i++) {
        const gripBand = new THREE.Mesh(
            new THREE.TorusGeometry(0.035, 0.008, 6, 12),
            gripMaterial
        );

        gripBand.rotation.x = Math.PI / 2;
        gripBand.position.y = 0.15 + i * 0.055;

        batGroup.add(gripBand);
    }

    // Position bat in first-person view
    batGroup.position.set(0.48, -0.43, -0.85);
    batGroup.rotation.set(-0.12, -0.15, -0.20);

    camera.add(batGroup);

    // Swing animation state
    let swinging = false;
    let swingTime = 0;

    const swingDuration = 0.38;

    const restingRotation = batGroup.rotation.clone();

    function swing() {
        if (swinging) return;

        swinging = true;
        swingTime = 0;
    }

    // Keyboard and mouse controls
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

        // Smooth swing movement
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

    console.log('PROJECT CRICKET: Batting system loaded.');

    return { update, swing };
}
