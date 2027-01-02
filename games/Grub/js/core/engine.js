
import * as THREE from 'three';

export class Engine {
  constructor(container) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9edbff);

    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );

    this.camera.position.set(0, 6, 10);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 2)
    );

    this.renderer.setSize(
      window.innerWidth,
      window.innerHeight
    );

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    const ambient = new THREE.HemisphereLight(
      0xffffff,
      0x64708b,
      2
    );

    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(
      0xffffff,
      2.5
    );

    sun.position.set(8, 15, 8);
    sun.castShadow = true;
    this.scene.add(sun);

    window.addEventListener('resize', () => {
      this.camera.aspect =
        window.innerWidth / window.innerHeight;

      this.camera.updateProjectionMatrix();

      this.renderer.setSize(
        window.innerWidth,
        window.innerHeight
      );
    });
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
