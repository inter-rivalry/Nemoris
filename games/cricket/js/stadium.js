
import * as THREE from 'three';

export async function createStadium(scene) {

    // =========================
    // LIGHTING
    // =========================

    const ambient = new THREE.HemisphereLight(
        0xd9edff,
        0x40502d,
        2
    );

    scene.add(ambient);

    const sunlight = new THREE.DirectionalLight(
        0xffffff,
        2.5
    );

    sunlight.position.set(-80, 100, 40);
    sunlight.castShadow = true;

    sunlight.shadow.mapSize.set(2048, 2048);
    sunlight.shadow.camera.left = -120;
    sunlight.shadow.camera.right = 120;
    sunlight.shadow.camera.top = 120;
    sunlight.shadow.camera.bottom = -120;

    scene.add(sunlight);

    // =========================
    // MATERIALS
    // =========================

    const grassMaterial = new THREE.MeshStandardMaterial({
        color: 0x267c32,
        roughness: 1
    });

    const pitchMaterial = new THREE.MeshStandardMaterial({
        color: 0xb99b70,
        roughness: 1
    });

    const concreteMaterial = new THREE.MeshStandardMaterial({
        color: 0x777d85,
        roughness: 0.9
    });

    const standMaterial = new THREE.MeshStandardMaterial({
        color: 0x182638,
        roughness: 0.8
    });

    const seatMaterials = [
        new THREE.MeshStandardMaterial({ color: 0x0755a8 }),
        new THREE.MeshStandardMaterial({ color: 0x9d1728 }),
        new THREE.MeshStandardMaterial({ color: 0xd8dce3 })
    ];

    // =========================
    // MAIN GROUND
    // =========================

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(180, 180),
        grassMaterial
    );

    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // =========================
    // CRICKET FIELD
    // =========================

    const field = new THREE.Mesh(
        new THREE.CircleGeometry(48, 96),
        new THREE.MeshStandardMaterial({
            color: 0x368b38,
            roughness: 1
        })
    );

    field.rotation.x = -Math.PI / 2;
    field.position.y = 0.025;
    field.receiveShadow = true;
    scene.add(field);

    // =========================
    // CENTRAL PITCH
    // =========================

    const pitch = new THREE.Mesh(
        new THREE.BoxGeometry(3.05, 0.08, 20.12),
        pitchMaterial
    );

    pitch.position.set(0, 0.06, 0);
    pitch.castShadow = true;
    pitch.receiveShadow = true;
    scene.add(pitch);

    // Pitch markings
    const lineMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff
    });

    function addLine(x, z, width, depth) {
        const line = new THREE.Mesh(
            new THREE.BoxGeometry(width, 0.015, depth),
            lineMaterial
        );

        line.position.set(x, 0.11, z);
        scene.add(line);
    }

    addLine(0, -8.8, 3.05, 0.08);
    addLine(0, 8.8, 3.05, 0.08);

    // =========================
    // STUMPS
    // =========================

    const stumpMaterial = new THREE.MeshStandardMaterial({
        color: 0xf2f0dc
    });

    function createWicket(z) {
        for (let i = -1; i <= 1; i++) {
            const stump = new THREE.Mesh(
                new THREE.CylinderGeometry(
                    0.045,
                    0.045,
                    0.72,
                    12
                ),
                stumpMaterial
            );

            stump.position.set(i * 0.11, 0.47, z);
            stump.castShadow = true;
            scene.add(stump);
        }
    }

    createWicket(-9.5);
    createWicket(9.5);

    // =========================
    // BOUNDARY
    // =========================

    const boundaryMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff
    });

    const boundary = new THREE.Mesh(
        new THREE.TorusGeometry(47, 0.12, 8, 120),
        boundaryMaterial
    );

    boundary.rotation.x = Math.PI / 2;
    boundary.position.y = 0.15;
    scene.add(boundary);

    // =========================
    // STADIUM STANDS
    // =========================

    function createStand(width, depth, x, z, rotation) {

        const group = new THREE.Group();

        for (let row = 0; row < 14; row++) {

            const platform = new THREE.Mesh(
                new THREE.BoxGeometry(
                    width,
                    0.8,
                    depth
                ),
                standMaterial
            );

            platform.position.set(
                0,
                row * 0.65,
                row * 0.85
            );

            platform.castShadow = true;
            platform.receiveShadow = true;

            group.add(platform);

            const seatMaterial =
                seatMaterials[row % seatMaterials.length];

            const seats = new THREE.Mesh(
                new THREE.BoxGeometry(
                    width * 0.92,
                    0.35,
                    depth * 0.45
                ),
                seatMaterial
            );

            seats.position.set(
                0,
                row * 0.65 + 0.5,
                row * 0.85 - 0.15
            );

            group.add(seats);
        }

        group.position.set(x, 4, z);
        group.rotation.y = rotation;

        scene.add(group);
    }

    // North and south stands
    createStand(110, 1.8, 0, -65, 0);
    createStand(110, 1.8, 0, 65, Math.PI);

    // East and west stands
    createStand(110, 1.8, -65, 0, Math.PI / 2);
    createStand(110, 1.8, 65, 0, -Math.PI / 2);

    // =========================
    // FLOODLIGHT TOWERS
    // =========================

    function createFloodlight(x, z) {

        const poleMaterial = new THREE.MeshStandardMaterial({
            color: 0x737e8c,
            metalness: 0.65,
            roughness: 0.35
        });

        const pole = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.45,
                0.8,
                35,
                12
            ),
            poleMaterial
        );

        pole.position.set(x, 17.5, z);
        pole.castShadow = true;
        scene.add(pole);

        const lightPanel = new THREE.Mesh(
            new THREE.BoxGeometry(9, 3, 1),
            new THREE.MeshStandardMaterial({
                color: 0xffffff,
                emissive: 0xffffff,
                emissiveIntensity: 1.5
            })
        );

        lightPanel.position.set(x, 35, z);
        scene.add(lightPanel);

        const spot = new THREE.SpotLight(
            0xffffff,
            350,
            120,
            Math.PI / 4,
            0.5
        );

        spot.position.set(x, 34, z);

        const target = new THREE.Object3D();
        target.position.set(0, 0, 0);

        scene.add(target);
        spot.target = target;

        scene.add(spot);
    }

    createFloodlight(-52, -52);
    createFloodlight(52, -52);
    createFloodlight(-52, 52);
    createFloodlight(52, 52);

    // =========================
    // STADIUM SKY
    // =========================

    scene.background = new THREE.Color(0x87ceeb);

    // =========================
    // STADIUM READY
    // =========================

    console.log('PROJECT CRICKET: Stadium loaded.');
}
