
import * as THREE from 'three';

import { Engine } from './core/engine.js';
import { FollowCamera } from './core/camera.js';
import { Character } from './entities/character.js';
import { Keyboard } from './controls/keyboard.js';
import { MobileControls } from './controls/mobile.js';

const $ = id => document.getElementById(id);

// Engine
const engine = new Engine($('game-root'));
const scene = engine.scene;

// Arena floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(50, 50),
  new THREE.MeshStandardMaterial({
    color: 0x6678a5,
    roughness: 0.85
  })
);

floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Arena boundary
const grid = new THREE.GridHelper(
  50, 25, 0xffffff, 0x8492b9
);

grid.position.y = 0.02;
scene.add(grid);

// Decorative platforms
for (let i = 0; i < 8; i++) {
  const angle = i / 8 * Math.PI * 2;

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 0.5, 32),
    new THREE.MeshStandardMaterial({
      color: i % 2 ? 0xffce48 : 0x8d7aff
    })
  );

  platform.position.set(
    Math.cos(angle) * 12,
    0.25,
    Math.sin(angle) * 12
  );

  platform.castShadow = true;
  platform.receiveShadow = true;
  scene.add(platform);
}

// Player
const player = new Character(scene, 0xffce48);

// Camera
const followCamera = new FollowCamera(engine.camera);

// Controls
const keyboard = new Keyboard();
const mobile = new MobileControls();

// UI
const menu = $('main-menu');
const lobby = $('lobby-screen');
const hud = $('game-hud');
const mobileUI = $('mobile-controls');

let previewActive = false;

// Menu navigation
$('play-btn').addEventListener('click', () => {
  menu.classList.add('hidden');
  lobby.classList.remove('hidden');
});

$('back-btn').addEventListener('click', () => {
  lobby.classList.add('hidden');
  menu.classList.remove('hidden');
});

// Multiplayer placeholders until Phase 3
$('public-btn').addEventListener('click', () => {
  $('lobby-status').textContent =
    'Public matchmaking will be connected in Phase 3.';
});

$('private-btn').addEventListener('click', () => {
  $('lobby-status').textContent =
    'Private rooms will be connected in Phase 3.';
});

// Development preview
// This is only a visual test, not an offline game mode.
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && previewActive) {
    previewActive = false;
    hud.classList.add('hidden');
    mobileUI.classList.add('hidden');
    lobby.classList.remove('hidden');
  }
});

$('preview-btn').addEventListener('click', () => {
  lobby.classList.add('hidden');
  previewActive = true;

  hud.classList.remove('hidden');
  mobileUI.classList.remove('hidden');
});
// Animation
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  if (previewActive) {
    const key = keyboard.getDirection();
    const touch = mobile.getDirection();

    // Combine keyboard and touch movement.
    const direction = new THREE.Vector3(
      key.x + touch.x,
      0,
      key.z + touch.z
    );

    // Camera-relative movement
    const cameraForward = new THREE.Vector3();
    engine.camera.getWorldDirection(cameraForward);
    cameraForward.y = 0;
    cameraForward.normalize();

    const cameraRight = new THREE.Vector3()
      .crossVectors(cameraForward, new THREE.Vector3(0, 1, 0))
      .normalize();

    const movement = new THREE.Vector3();

    movement.addScaledVector(cameraRight, direction.x);
    movement.addScaledVector(cameraForward, -direction.z);

    player.update(dt, movement);

    // Keep player inside arena.
    player.group.position.x = THREE.MathUtils.clamp(
      player.group.position.x, -23, 23
    );

    player.group.position.z = THREE.MathUtils.clamp(
      player.group.position.z, -23, 23
    );

    followCamera.update(dt, player);
  }

  engine.render();
}

animate();

console.log('GRUB Phase 1 initialized successfully.');
