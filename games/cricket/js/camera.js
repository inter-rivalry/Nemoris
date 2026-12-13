
import * as THREE from 'three';

export function setupCamera(camera) {
    // First-person starting position near the batting crease
    camera.position.set(0, 2.1, 8);

    camera.rotation.order = 'YXZ';

    camera.lookAt(
        new THREE.Vector3(0, 1.5, 0)
    );
}
