
import * as THREE from 'three';
import { createStadium } from './stadium.js';
import { setupCamera } from './camera.js';
import { setupInput } from './input.js';
import { updateGame } from './game.js';
import { createBat } from '../batting/scripts/bat.js';
import { createCricketBall } from '../ball/scripts/ball.js';
import { setupBowling } from '../bowling/scripts/delivery.js';

const container = document.getElementById('game-container');
const loadingScreen = document.getElementById('loading-screen');
const loadingProgress = document.getElementById('loading-progress');
const startOverlay = document.getElementById('start-overlay');
const startButton = document.getElementById('start-button');
const gameHUD = document.getElementById('game-hud');

const scene = new THREE.Scene();

scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 120, 400);

const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

container.appendChild(renderer.domElement);

const clock = new THREE.Clock();

const gameState = {
    started: false,
    mode: 'batting',
    score: 0,
    wickets: 0,
    overs: 0,
    balls: 0,
    paused: false
};
window.cricketGameState = gameState;

async function initializeGame() {
    try {
        loadingProgress.style.width = '20%';

        // Stadium
        await createStadium(scene);

        loadingProgress.style.width = '65%';

        // First-person camera
        // First-person camera
setupCamera(camera);

// Add camera to scene so attached first-person objects render
scene.add(camera);

// Create first-person cricket bat
window.cricketBat = createBat(camera);

        // Cricket ball
window.cricketBall = createCricketBall(scene);

// Bowling controls
setupBowling(window.cricketBall, gameState);
        // Player input
        setupInput(camera, renderer.domElement, gameState);

        loadingProgress.style.width = '100%';

        await new Promise(resolve => setTimeout(resolve, 400));

        loadingScreen.style.opacity = '0';

        setTimeout(() => {
            loadingScreen.style.display = 'none';
        }, 500);

        startOverlay.style.display = 'flex';

    } catch (error) {
        console.error('Game initialization failed:', error);
        loadingScreen.innerHTML = `
            <div class="loading-title">GAME ERROR</div>
            <p style="margin-top:20px;color:white">
                Check the browser console for details.
            </p>
        `;
    }
}

startButton.addEventListener('click', async () => {
    gameState.started = true;

    startOverlay.style.display = 'none';
    gameHUD.style.opacity = '1';

    if (!matchMedia('(pointer: coarse)').matches) {
        try {
            await renderer.domElement.requestPointerLock();
        } catch (error) {
            console.warn('Mouse lock unavailable:', error);
        }
    }

    document.getElementById('game-status').textContent =
        'BATTING MODE — READY';
});

function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);

    if (gameState.started && !gameState.paused) {
    updateGame(delta, scene, camera, gameState);

    if (window.cricketBat) {
        window.cricketBat.update(delta);
    }
    if (window.cricketBall) {
        window.cricketBall.update(delta);
    }
}

    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

initializeGame();
animate();
