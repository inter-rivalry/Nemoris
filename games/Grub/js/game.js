import * as THREE from 'three';
import { CONFIG } from './js/config/settings.js';
import { Engine } from './js/core/engine.js';
import { Input } from './js/core/input.js';
import { Player } from './js/entities/player.js';
import { Food } from './js/entities/food.js';
import { Plate } from './js/entities/plate.js';
import { Trap } from './js/entities/trap.js';
import { Scoring } from './js/systems/scoring.js';
import { distXZ } from './js/utils/math.js';

const engine = new Engine(document.getElementById('game-root'));
const input = new Input();
const scene = engine.scene;

// Arena
const arena = new THREE.Mesh(
  new THREE.PlaneGeometry(CONFIG.ARENA_SIZE * 2, CONFIG.ARENA_SIZE * 2),
  new THREE.MeshBasicMaterial({ color: 0x2a2a4a })
);
arena.rotation.x = -Math.PI / 2;
scene.add(arena);

// Grid lines for depth (cheap)
const grid = new THREE.GridHelper(CONFIG.ARENA_SIZE * 2, 20, 0x444466, 0x333355);
grid.position.y = 0.01;
scene.add(grid);

// Players + plates
const players = [];
const plates = [];
const foodColors = [0xffe066, 0xff9f6b, 0xc8ff6b, 0x6bd5ff, 0xff6bd5];

for (let i = 0; i < CONFIG.PLAYERS; i++) {
  players.push(new Player(scene, i));

  const angle = (i / CONFIG.PLAYERS) * Math.PI * 2;
  const platePos = new THREE.Vector3(
    Math.cos(angle) * (CONFIG.ARENA_SIZE - 2),
    0,
    Math.sin(angle) * (CONFIG.ARENA_SIZE - 2)
  );
  plates.push(new Plate(scene, platePos, CONFIG.PLAYER_COLORS[i]));
}

// Food spawner
const foods = [];
function spawnFood() {
  if (foods.filter(f => !f.delivered).length >= CONFIG.FOOD_COUNT) return;
  const pos = new THREE.Vector3(
    (Math.random() * 2 - 1) * (CONFIG.ARENA_SIZE - 2),
    0,
    (Math.random() * 2 - 1) * (CONFIG.ARENA_SIZE - 2)
  );
  const color = foodColors[Math.floor(Math.random() * foodColors.length)];
  foods.push(new Food(scene, pos, color));
}

// Traps
const traps = [];

// Scoring + state
const scoring = new Scoring(CONFIG.PLAYERS);
let timeLeft = CONFIG.ROUND_TIME;
let state = 'menu'; // menu | playing | ended

// HUD refs
const timerEl = document.getElementById('timer');
const scoresEl = document.getElementById('scores');
const menuEl = document.getElementById('menu');
const winEl = document.getElementById('win-screen');
const winnerTextEl = document.getElementById('winner-text');

// Build score cards
players.forEach((p, i) => {
  const card = document.createElement('div');
  card.className = 'score-card';
  card.innerHTML = `<span class="dot" style="background:#${CONFIG.PLAYER_COLORS[i].toString(16).padStart(6,'0')}"></span><span id="score-${i}">0</span>`;
  scoresEl.appendChild(card);
});

function updateHUD() {
  const m = Math.floor(timeLeft / 60);
  const s = Math.floor(timeLeft % 60).toString().padStart(2, '0');
  timerEl.textContent = `${m}:${s}`;
  scoring.scores.forEach((v, i) => {
    const el = document.getElementById(`score-${i}`);
    if (el) el.textContent = v;
  });
}

function resetGame() {
  scoring.reset();
  timeLeft = CONFIG.ROUND_TIME;

  // clear food
  foods.forEach(f => { if (!f.delivered) f.destroy(); });
  foods.length = 0;
  for (let i = 0; i < CONFIG.FOOD_COUNT; i++) spawnFood();

  // clear traps
  traps.forEach(t => t.destroy());
  traps.length = 0;

  // reset players
  players.forEach((p, i) => {
    p.carrying = null;
    p.stunTimer = 0;
    p.dashTimer = 0;
    p.dashCooldown = 0;
    p.trapCooldown = 0;
    const angle = (i / CONFIG.PLAYERS) * Math.PI * 2;
    p.mesh.position.set(Math.cos(angle) * 6, 0.5, Math.sin(angle) * 6);
  });

  updateHUD();
}

function startRound() {
  resetGame();
  menuEl.classList.add('hidden');
  winEl.classList.add('hidden');
  state = 'playing';
}

function endRound() {
  state = 'ended';
  winEl.classList.remove('hidden');
  if (scoring.winner !== null) {
    winnerTextEl.textContent = `Player ${scoring.winner + 1} Wins!`;
  } else {
    // highest score
    let best = 0, bestIdx = 0;
    scoring.scores.forEach((v, i) => { if (v > best) { best = v; bestIdx = i; } });
    winnerTextEl.textContent = `Player ${bestIdx + 1} Wins!`;
  }
}

document.getElementById('start-btn').addEventListener('click', startRound);
document.getElementById('again-btn').addEventListener('click', startRound);

// Core update
function update(dt) {
  if (state !== 'playing') return;

  timeLeft -= dt;
  if (timeLeft <= 0) { timeLeft = 0; updateHUD(); endRound(); return; }

  // Player updates
  players.forEach((p) => {
    const inp = input.getPlayerInput(p.index);
    p.update(dt, inp, CONFIG.ARENA_SIZE - 0.6);

    // GRAB action — pick up food OR drop current
    if (inp.grab) {
      if (!p.carrying) {
        // find nearest free food
        let nearest = null, nearestDist = CONFIG.PICKUP_RADIUS;
        for (const f of foods) {
          if (f.delivered || f.carriedBy) continue;
          const d = distXZ(p.position, f.position);
          if (d < nearestDist) { nearestDist = d; nearest = f; }
        }
        if (nearest) {
          nearest.attachTo(p);
          p.carrying = nearest;
        }
      }
    } else if (p.carrying && !p.carrying.carriedBy) {
      // release (if not carrying stays attached to player mesh) — no drop unless stolen
    }

    // DROP if carrying and dash? Keep simple: grab toggles pickup, delivery happens at plate.

    // TRAP action
    if (inp.trap && p.trapCooldown <= 0 && !p.carrying) {
      const forward = new THREE.Vector3(0, 0, 1);
      const trapPos = p.position.clone().add(forward.multiplyScalar(1.2));
      trapPos.y = 0;
      traps.push(new Trap(scene, trapPos, p));
      p.trapCooldown = CONFIG.TRAP_COOLDOWN;
    }
  });

  // Delivery check — carrying player near own plate
  players.forEach((p) => {
    if (!p.carrying) return;
    const plate = plates[p.index];
    const d = distXZ(p.position, plate.position);
    if (d < CONFIG.PLATE_RADIUS) {
      const food = p.carrying;
      p.carrying = null;
      food.destroy();
      scoring.addPoint(p.index);
      updateHUD();
      if (scoring.winner !== null) {
        endRound();
      }
    }
  });

  // Steal: if a player is stunned, anyone touching them steals their food
  // (handled in trap collision below — stun drops food, nearest player can pick up)

  // Trap collisions
  for (const trap of traps) {
    if (trap.triggered) continue;
    trap.update(dt);
    for (const p of players) {
      if (p.stunTimer > 0) continue;
      if (distXZ(p.position, trap.position) < 1.0) {
        p.stun(CONFIG.TRIP_STUN_TIME);
        if (p.carrying) {
          // drop the food at player position
          const dropped = p.carrying;
          p.carrying = null;
          dropped.detach();
          dropped.mesh.position.copy(p.position);
          dropped.mesh.position.y = 0.5;
        }
        trap.destroy();
        break;
      }
    }
  }
  // clean up triggered traps
  for (let i = traps.length - 1; i >= 0; i--) {
    if (traps[i].triggered) traps.splice(i, 1);
  }

  // Respawn food
  spawnFood();
}

// Loop
const clock = new THREE.Clock();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  engine.render();
  requestAnimationFrame(tick);
}

// Initialize menu state visuals
resetGame();
updateHUD();
tick();
