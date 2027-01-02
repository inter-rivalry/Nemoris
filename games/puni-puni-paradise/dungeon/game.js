(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const $ = id => document.getElementById(id);

  const TILE_W = 180, TILE_H = 96;
  const floors = window.DUNGEON_FLOORS;

  let mainData = DungeonSave.readMain();
  let save = DungeonSave.readDungeon();

  // Block entry if no sword or staff
  if (!mainData.hasSword && !mainData.hasStaff) {
    alert("You need a sword or magic staff to enter the dungeon!");
    try {
      const frame = window.parent.document.getElementById("dungeon-frame");
      if (frame) frame.style.display = "none";
    } catch (e) {
      window.location.href = "../index.html";
    }
    return;
  }

  function clampHealth(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 100;
  }

  mainData.inventory.health = clampHealth(mainData.inventory.health);
  DungeonSave.writeMain(mainData);

  function applyDamage(amount) {
    mainData = DungeonSave.readMain();
    mainData.inventory.health = clampHealth(mainData.inventory.health);

    let dmg = amount;
    if (mainData.equippedShield) dmg *= 0.90;
    if (mainData.equippedArmor || save.hasArmor) dmg *= 0.65;
    dmg = Math.max(1, Math.round(dmg));

    mainData.inventory.health = Math.max(0, mainData.inventory.health - dmg);
    DungeonSave.writeMain(mainData);
    updateHud();
    return mainData.inventory.health;
  }

  let isDead = false;

  function checkDeath() {
    mainData = DungeonSave.readMain();
    mainData.inventory.health = clampHealth(mainData.inventory.health);

    if (mainData.inventory.health <= 0 && !isDead) {
      isDead = true;
      showToast("You died! Returning to island...");
      saveAll();
      save.currentFloor = 1;
      DungeonSave.writeDungeon(save);

      setTimeout(() => {
        try {
          const frame = window.parent.document.getElementById("dungeon-frame");
          if (frame) {
            frame.style.display = "none";
            window.location.reload();
            return;
          }
        } catch (e) {}
        window.location.href = "../index.html";
      }, 1500);
      return true;
    }
    return isDead;
  }

  save.collectedBubbles = Array.isArray(save.collectedBubbles) ? save.collectedBubbles : [];
  save.collectedTreasures = Array.isArray(save.collectedTreasures) ? save.collectedTreasures : [];
  save.activatedSwitches = Array.isArray(save.activatedSwitches) ? save.activatedSwitches : [];
  save.completedFloors = Array.isArray(save.completedFloors) ? save.completedFloors : [];
  save.visitedFloors = Array.isArray(save.visitedFloors) && save.visitedFloors.length ? save.visitedFloors : [1];
  save.playerByFloor = save.playerByFloor || {};
  if (typeof save.hasArmor !== "boolean") save.hasArmor = false;

  save.unlockedFloor = Math.max(1, Math.min(floors.length, Number(save.unlockedFloor) || 1));
  save.currentFloor = Math.max(1, Math.min(save.unlockedFloor, Number(save.currentFloor) || 1));

  let floorIndex = save.currentFloor - 1;
  let floor = floors[floorIndex];

  const savedPosition = save.playerByFloor?.[floor.id];

  let player = {
    x: savedPosition?.x ?? floor.start[0],
    y: savedPosition?.y ?? floor.start[1],
    moving: false,
    frame: 0,
    dir: "down"
  };

  let target = null, lastTime = 0, toastTimer = 0, moveCooldown = -1000;
  let walkTimer = null;
  const bubblePops = new Map();
  let camera = { x: 0, y: 0 };
  let pendingTarget = null;

  let enemies = [];
  let lastEnemyMove = 0;

  function spawnEnemies() {
    enemies = [];

    if (floor.id === 2) {
      for (let i = 0; i < 8; i++) {
        let ex, ey, attempts = 0;
        do {
          ex = Math.floor(Math.random() * (floor.map[0].length - 4)) + 2;
          ey = Math.floor(Math.random() * (floor.map.length - 4)) + 2;
          attempts++;
        } while (
          (floor.map[ey][ex] === "#" ||
            floor.map[ey][ex] === "~" ||
            Math.abs(ex - player.x) < 3 ||
            Math.abs(ey - player.y) < 3) &&
          attempts < 200
        );
        if (floor.map[ey][ex] !== "#" && floor.map[ey][ex] !== "~") {
          enemies.push({ x: ex, y: ey, hp: 3, maxHp: 3, type: "slime" });
        }
      }
    } else if (floor.id === 3) {
      for (let i = 0; i < 10; i++) {
        let ex, ey, attempts = 0;
        do {
          ex = Math.floor(Math.random() * (floor.map[0].length - 4)) + 2;
          ey = Math.floor(Math.random() * (floor.map.length - 4)) + 2;
          attempts++;
        } while (
          (floor.map[ey][ex] === "#" ||
            floor.map[ey][ex] === "~" ||
            Math.abs(ex - player.x) < 3 ||
            Math.abs(ey - player.y) < 3) &&
          attempts < 200
        );
        if (floor.map[ey][ex] !== "#" && floor.map[ey][ex] !== "~") {
          enemies.push({ x: ex, y: ey, hp: 2, maxHp: 2, type: "water_slime" });
        }
      }
    } else if (floor.id === 4) {
      floor.switches.forEach(([sx, sy]) => {
        enemies.push({
          x: sx, y: sy, hp: 25, maxHp: 25,
          type: "library_guardian",
          isGuardian: true,
          homeX: sx, homeY: sy,
          guardRadius: 4
        });
      });
    }
  }

  function updateEnemies() {
    if (enemies.length === 0 || isDead) return;
    if (performance.now() - lastEnemyMove < 2000) return;
    lastEnemyMove = performance.now();

    enemies.forEach(e => {
      if (isDead) return;

      if (e.isGuardian) {
        const hx = e.homeX ?? e.x, hy = e.homeY ?? e.y;
        const r = e.guardRadius ?? 4;
        const distHome = Math.abs(e.x - hx) + Math.abs(e.y - hy);
        const distPlayer = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
        if (distPlayer > r && distHome > 0) {
          if (Math.abs(e.x - hx) > Math.abs(e.y - hy)) e.x += Math.sign(hx - e.x);
          else e.y += Math.sign(hy - e.y);
          return;
        }
      }

      const distX = Math.abs(e.x - player.x);
      const distY = Math.abs(e.y - player.y);

      if (distX + distY === 1) {
        const hp = applyDamage(e.isGuardian ? 20 : 10);
        showToast(e.isGuardian ? "Guardian attacked! -20 HP" : "Slime attacked! -10 HP");
        if (hp <= 0) { checkDeath(); return; }

        const kx = player.x + (player.x > e.x ? 1 : -1);
        const ky = player.y + (player.y > e.y ? 1 : -1);
        if (floor.map[ky]?.[kx] !== "#" && floor.map[ky]?.[kx] !== "~") {
          player.x = kx;
          player.y = ky;
        }
        return;
      }

      if (distX > distY) {
        if (e.x < player.x && floor.map[e.y][e.x + 1] !== "#") e.x++;
        else if (e.x > player.x && floor.map[e.y][e.x - 1] !== "#") e.x--;
      } else {
        if (e.y < player.y && floor.map[e.y + 1][e.x] !== "#") e.y++;
        else if (e.y > player.y && floor.map[e.y - 1][e.x] !== "#") e.y--;
      }
    });
  }

  const popSound = new Audio("../pop.mp3");
  popSound.volume = 0.5;

  const chestImage = new Image(); chestImage.src = "images/chest.png";
  const stairsImage = new Image(); stairsImage.src = "images/steps.png";
  const diamondImage = new Image(); diamondImage.src = "images/diamond.png";
  const slimeImage = new Image(); slimeImage.src = "images/boss-slime.png";

  let sprite = new Image();
  let walkSprites = [];
  const characterId = mainData.activeCharacter || "zen";

  sprite.src = `../images/${characterId}.png`;
  for (let i = 1; i <= 4; i++) {
    const img = new Image();
    img.src = `../images/${characterId}_walk_${i}.png`;
    walkSprites.push(img);
  }

  const tileAt = (x, y) => floor.map[y]?.[x] || "#";

  function isStartValid() {
    const t = tileAt(player.x, player.y);
    return t !== "#" && t !== "~";
  }

  if (!isStartValid()) {
    player.x = floor.start[0];
    player.y = floor.start[1];
  }

  const collected = (kind, id) =>
    (kind === "bubble" ? save.collectedBubbles : save.collectedTreasures)
      .includes(`${floor.id}:${id}`);

  const keyFor = (kind, id) => `${floor.id}:${id}`;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", () => setTimeout(resize, 120));
  resize();

  function iso(x, y, z = 0) {
    return { x: (x - y) * TILE_W / 2, y: (x + y) * TILE_H / 2 - z };
  }

  function worldSize() {
    return { w: canvas.clientWidth, h: canvas.clientHeight };
  }

  function cameraOffset() {
    const p = iso(player.x + .5, player.y + .5, 0);
    const s = worldSize();
    camera.x = s.w / 2 - p.x;
    camera.y = s.h / 2 - p.y + 20;
  }

  function screenPoint(x, y, z = 0) {
    const p = iso(x, y, z);
    return { x: p.x + camera.x, y: p.y + camera.y };
  }

  function polygon(points, fill, stroke = null, lineWidth = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function tileDiamond(p, halfW, halfH, fill, stroke = null) {
    polygon([
      { x: p.x, y: p.y - halfH },
      { x: p.x + halfW, y: p.y },
      { x: p.x, y: p.y + halfH },
      { x: p.x - halfW, y: p.y }
    ], fill, stroke, 1);
  }

  function drawTile(x, y, type) {
    const p = screenPoint(x + .5, y + .5);
    const halfW = TILE_W / 2 - 1;
    const halfH = TILE_H / 2 - 1;
    const palette = floor.palette || {};

    const ground = ((x + y) % 2 === 0)
      ? (palette.ground || "#617d68")
      : (palette.groundAlt || palette.ground || "#6d8b72");

    if (type === "#" || type === "O") {
      if (floor.id === 4 && type === "#") {
        const depth = 62;
        polygon([
          { x: p.x - halfW, y: p.y },
          { x: p.x, y: p.y + halfH },
          { x: p.x, y: p.y + halfH - depth },
          { x: p.x - halfW, y: p.y - depth }
        ], "#5c3a21", "#3e2715");

        polygon([
          { x: p.x, y: p.y + halfH },
          { x: p.x + halfW, y: p.y },
          { x: p.x + halfW, y: p.y - depth },
          { x: p.x, y: p.y + halfH - depth }
        ], "#472c18", "#33200f");

        tileDiamond({ x: p.x, y: p.y - depth }, halfW, halfH, "#7a4e2d", "#3e2715");

        polygon([
          { x: p.x - halfW + 14, y: p.y - 6 },
          { x: p.x - 6, y: p.y + halfH - 12 },
          { x: p.x - 6, y: p.y + halfH - depth + 12 },
          { x: p.x - halfW + 14, y: p.y - depth + 6 }
        ], "#2d1a0c", "#1a0f06");

        polygon([
          { x: p.x + 6, y: p.y + halfH - 12 },
          { x: p.x + halfW - 14, y: p.y - 6 },
          { x: p.x + halfW - 14, y: p.y - depth + 6 },
          { x: p.x + 6, y: p.y + halfH - depth + 12 }
        ], "#241309", "#1a0f06");

        ctx.strokeStyle = "#3b2412";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - halfW + 16, p.y - 20);
        ctx.lineTo(p.x - 8, p.y + halfH - 26);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x + 8, p.y + halfH - 26);
        ctx.lineTo(p.x + halfW - 16, p.y - 20);
        ctx.stroke();
        return;
      }

      const depth = 80;
      polygon([
        { x: p.x - halfW, y: p.y },
        { x: p.x, y: p.y + halfH },
        { x: p.x, y: p.y + halfH - depth },
        { x: p.x - halfW, y: p.y - depth }
      ], "#4a4e69", "#22223b");

      polygon([
        { x: p.x, y: p.y + halfH },
        { x: p.x + halfW, y: p.y },
        { x: p.x + halfW, y: p.y - depth },
        { x: p.x, y: p.y + halfH - depth }
      ], "#3a3e59", "#1a1a2b");

      tileDiamond({ x: p.x, y: p.y - depth }, halfW, halfH, "#6a6e89", "#22223b");
      return;
    }

    const depth = 22;
    const sideA = palette.wallTop || "#6b9e46";
    const sideB = palette.wall    || "#538236";

    polygon([
      { x: p.x - halfW, y: p.y },
      { x: p.x, y: p.y + halfH },
      { x: p.x, y: p.y + halfH + depth },
      { x: p.x - halfW, y: p.y + depth }
    ], sideA, "rgba(0,0,0,0.25)");

    polygon([
      { x: p.x, y: p.y + halfH },
      { x: p.x + halfW, y: p.y },
      { x: p.x + halfW, y: p.y + depth },
      { x: p.x, y: p.y + halfH + depth }
    ], sideB, "rgba(0,0,0,0.3)");

    tileDiamond(p, halfW, halfH, ground, "rgba(0,0,0,0.1)");

    ctx.strokeStyle = palette.accent || "#9ee076";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x - halfW + 6, p.y + 2);
    ctx.lineTo(p.x - 25, p.y + halfH - 4);
    ctx.lineTo(p.x, p.y + halfH - 2);
    ctx.lineTo(p.x + 25, p.y + halfH - 4);
    ctx.lineTo(p.x + halfW - 6, p.y + 2);
    ctx.stroke();

    if (type === "~") {
      tileDiamond(p, halfW, halfH, "#4a3b5a", "rgba(190,240,255,.22)");
    } else if (type === "=") {
      tileDiamond(p, halfW, halfH, "#92734e", "#c8a878");
    } else if (type === "^") {
      tileDiamond(p, halfW, halfH, "#555", "#333");
      ctx.fillStyle = "#ccc";
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(p.x + i * 10, p.y - 5);
        ctx.lineTo(p.x + i * 10 + 5, p.y + 10);
        ctx.lineTo(p.x + i * 10 - 5, p.y + 10);
        ctx.fill();
      }
    }
  }

  function drawStairs(x, y) {
    if (enemies.length > 0) {
      ctx.fillStyle = "#ff6b6b";
      ctx.font = "bold 14px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("Defeat all monsters first!", x, y - 80);
      return;
    }

    if (stairsImage.complete && stairsImage.naturalWidth) {
      const w = 120, h = 120;
      ctx.drawImage(stairsImage, x - w / 2, y - h + 30, w, h);
    } else {
      ctx.save();
      ctx.translate(x, y - 3);
      ctx.fillStyle = "#d9c49a";
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(-48 + i * 5, -i * 12, 96 - i * 10, 12);
        ctx.fillStyle = "#fff0bd";
      }
      ctx.restore();
    }

    ctx.fillStyle = "#fff0b8";
    ctx.font = "bold 14px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("NEXT FLOOR", x, y - 80);
  }

    function drawSwitch(x, y) {
    const p = screenPoint(x - 0.5, y - 0.5);
    const halfW = TILE_W / 2 - 1;
    const halfH = TILE_H / 2 - 1;
    // Black switch tile with bright border
    tileDiamond(p, halfW, halfH, "#000000", "#c9b3ff");

    // Tall glowing purple beacon so it's visible over shelves
    ctx.save();
    ctx.translate(x, y - 20);
    const grad = ctx.createLinearGradient(0, -60, 0, 20);
    grad.addColorStop(0, "rgba(201, 179, 255, 0)");
    grad.addColorStop(1, "rgba(201, 179, 255, 0.85)");
    ctx.fillStyle = grad;
    ctx.fillRect(-10, -60, 20, 70);

    ctx.fillStyle = "#c9b3ff";
    ctx.shadowColor = "#b9a3ff";
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
  function drawBubble(p, z = {}) {
    const radius = TILE_W / 2 - 35;
    const progress = z.popping ? Math.min(1, (performance.now() - (z.popAt || 0)) / 500) : 0;
    let scaleX = 1, scaleY = 1;

    if (z.popping) {
      if (progress < .2) {
        scaleX = 1 + progress * 1.5;
        scaleY = 1 - progress * .5;
      } else {
        scaleX = Math.max(0, 1.3 * (1 - (progress - .2) / .8));
        scaleY = Math.max(0, .9 * (1 - (progress - .2) / .8));
      }
    }

    ctx.save();
    ctx.translate(p.x, p.y - radius * .5 - 8);
    ctx.scale(scaleX, scaleY);

    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI, 0);
    ctx.lineTo(radius, radius * .4);
    ctx.ellipse(0, radius * .4, radius, radius * .4, 0, 0, Math.PI, false);
    ctx.lineTo(-radius, 0);
    ctx.closePath();

    const glassGrad = ctx.createLinearGradient(-radius, -radius, radius, 0);
    glassGrad.addColorStop(0, "rgba(255,255,255,.42)");
    glassGrad.addColorStop(.5, "rgba(200,255,255,.13)");
    glassGrad.addColorStop(1, "rgba(150,220,255,.22)");
    ctx.fillStyle = glassGrad;
    ctx.fill();

    if (diamondImage.complete && diamondImage.naturalWidth) {
      const diamondSize = radius * .9;
      ctx.save();
      ctx.globalAlpha = z.popping ? Math.max(0, 1 - progress) : 1;
      ctx.shadowColor = "#9ffcff";
      ctx.shadowBlur = 15;
      ctx.drawImage(diamondImage, -diamondSize / 2, -diamondSize / 2 + radius * .1, diamondSize, diamondSize);
      ctx.restore();
    }

    ctx.strokeStyle = "rgba(255,255,255,.95)";
    ctx.lineWidth = 3;
    ctx.stroke();

    if (!z.popping) {
      ctx.beginPath();
      ctx.ellipse(-radius * .4, -radius * .5, radius * .25, radius * .15, -.4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPopBurst(p, z) {
    const t = Math.min(1, (performance.now() - (z.popAt || 0)) / 500);
    if (t >= 1) return;
    const N = 30;
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2;
      const speed = 60 + (i % 5) * 18;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed * .6 - 50;
      const px = p.x + vx * t;
      const py = p.y - 40 + vy * t + 120 * t * t;
      const r = (1 - t) * 5 + 1;
      const hue = (i * 15 + t * 300) % 360;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = `hsl(${hue},100%,75%)`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawTreasure(x, y, id) {
    if (collected("treasure", id)) return;
    const p = screenPoint(x + .5, y + .5, 5);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (chestImage.complete && chestImage.naturalWidth) {
      const w = 80, h = 80;
      ctx.drawImage(chestImage, -w / 2, -h + 20, w, h);
    } else {
      ctx.fillStyle = "#b97845";
      ctx.strokeStyle = "#ffe5a2";
      ctx.lineWidth = 2;
      ctx.fillRect(-24, -25, 48, 35);
      ctx.fillStyle = "#e8b65e";
      ctx.fillRect(-26, -36, 52, 14);
      ctx.fillStyle = "#fff0a8";
      ctx.fillRect(-4, -22, 8, 13);
    }
    ctx.restore();
  }

  function drawDecor() {
    floor.decor.forEach(([x, y, type]) => {
      const p = screenPoint(x + .5, y + .5, 3);
      ctx.save();
      ctx.translate(p.x, p.y);
      if (type === "crystal") {
        if (diamondImage.complete && diamondImage.naturalWidth) {
          ctx.drawImage(diamondImage, -20, -30, 40, 40);
        }
      } else {
        ctx.fillStyle = type === "flower" ? "#ffd9e8" : type === "mushroom" ? "#f2c4a4" : "#8fc7a1";
        ctx.beginPath();
        ctx.ellipse(0, -4, 6, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawEnemies() {
    enemies.forEach(e => {
      const p = screenPoint(e.x + .5, e.y + .5, 5);
      ctx.save();
      ctx.translate(p.x, p.y);

      if (slimeImage.complete && slimeImage.naturalWidth > 0) {
        const w = e.isGuardian ? 130 : 100, h = e.isGuardian ? 130 : 100;
        ctx.drawImage(slimeImage, -w / 2, -h + 20, w, h);
      } else {
        ctx.fillStyle = e.type === "water_slime" ? "#3498db" : e.isGuardian ? "#e67e22" : "#9b59b6";
        ctx.beginPath();
        ctx.ellipse(0, 10, e.isGuardian ? 38 : 30, e.isGuardian ? 26 : 20, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = e.type === "water_slime" ? "#2980b9" : e.isGuardian ? "#d35400" : "#8e44ad";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(-8, -2, 5, 0, Math.PI * 2);
        ctx.arc(8, -2, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#000";
        ctx.beginPath();
        ctx.arc(-8, -2, 2, 0, Math.PI * 2);
        ctx.arc(8, -2, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      const barW = e.isGuardian ? 60 : 40;
      ctx.fillStyle = "#e74c3c";
      ctx.fillRect(-barW / 2, -30, barW, 6);
      ctx.fillStyle = "#2ecc71";
      ctx.fillRect(-barW / 2, -30, barW * (e.hp / e.maxHp), 6);
      ctx.restore();
    });
  }

  function drawPlayer() {
    const p = screenPoint(player.x + .5, player.y + .5, 0);
    let img = sprite;

    if (player.moving) {
      const frame = Math.floor(performance.now() / 130) % walkSprites.length;
      if (walkSprites[frame]?.complete && walkSprites[frame].naturalWidth) {
        img = walkSprites[frame];
      }
    }

    ctx.save();
    ctx.fillStyle = "#10152b55";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 22, 28, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    if (img.complete && img.naturalWidth) {
      const h = 260, w = 220;
      ctx.drawImage(img, p.x - w / 2, p.y - h + 2, w, h);
    } else {
      ctx.fillStyle = "#f3c7b8";
      ctx.beginPath();
      ctx.arc(p.x, p.y - 62, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = characterId === "luna" ? "#e875aa" : "#5d9be9";
      ctx.beginPath();
      ctx.roundRect(p.x - 19, p.y - 48, 38, 54, 12);
      ctx.fill();
      ctx.fillStyle = "#f3c7b8";
      ctx.fillRect(p.x - 25, p.y - 34, 9, 30);
      ctx.fillRect(p.x + 16, p.y - 34, 9, 30);
      ctx.fillStyle = "#29314b";
      ctx.fillRect(p.x - 14, p.y + 4, 12, 18);
      ctx.fillRect(p.x + 2, p.y + 4, 12, 18);
    }

    if (save.hasArmor) {
      ctx.save();
      ctx.translate(p.x + 30, p.y - 40);
      ctx.fillStyle = "#8feaff";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(9, -5);
      ctx.lineTo(9, 6);
      ctx.lineTo(0, 12);
      ctx.lineTo(-9, 6);
      ctx.lineTo(-9, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function draw() {
    if (isDead) return;
    const s = worldSize();
    ctx.clearRect(0, 0, s.w, s.h);

    const bg = ctx.createRadialGradient(
      s.w * .5, s.h * .42, 20,
      s.w * .5, s.h * .5, Math.max(s.w, s.h) * .8
    );
    bg.addColorStop(0, "#41566a");
    bg.addColorStop(1, "#11172c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s.w, s.h);

    cameraOffset();

    const rows = floor.map.length;
    const cols = floor.map[0]?.length || 0;

    for (let sum = 0; sum < rows + cols - 1; sum++) {
      for (let x = 0; x < cols; x++) {
        const y = sum - x;
        if (y < 0 || y >= rows) continue;

        const type = tileAt(x, y);
        drawTile(x, y, type);

        if (type === "S") {
          const p = screenPoint(x + .5, y + .5, 8);
          drawStairs(p.x, p.y);
        }

        if (type === "X") {
          const p = screenPoint(x + .5, y + .5, 12);
          drawSwitch(p.x, p.y);
        }

        floor.bubbles.forEach(([bx, by], i) => {
          if (bx === x && by === y && !collected("bubble", i)) {
            const p = screenPoint(bx + .5, by + .5, 20);
            const pop = bubblePops.get(`${floor.id}:${i}`);
            drawBubble(p, pop || {});

            if (pop) {
              drawPopBurst({
                x: p.x,
                y: p.y - (TILE_W / 2 - 35) * .5 - 8
              }, pop);

              if (performance.now() - (pop.popAt || 0) >= 500) {
                finishBubblePop(i, floor.id);
              }
            }
          }
        });

        floor.treasures.forEach(([tx, ty], i) => {
          if (tx === x && ty === y) drawTreasure(tx, ty, i);
        });

        if (player.x === x && player.y === y) drawPlayer();
      }
    }

    if (floor.id === 4 && !save.hasArmor) {
      const ap = screenPoint(2 + .5, 22 + .5, 5);
      ctx.save();
      ctx.translate(ap.x, ap.y - 10);
      ctx.shadowColor = "#8feaff";
      ctx.shadowBlur = 15;
      ctx.fillStyle = "#8feaff";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(14, -8);
      ctx.lineTo(14, 10);
      ctx.lineTo(0, 20);
      ctx.lineTo(-14, 10);
      ctx.lineTo(-14, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawEnemies();
    updateEnemies();
    drawDecor();

    const v = ctx.createRadialGradient(
      s.w / 2, s.h / 2, Math.min(s.w, s.h) * .2,
      s.w / 2, s.h / 2, Math.max(s.w, s.h) * .72
    );
    v.addColorStop(0, "#00000000");
    v.addColorStop(1, "#070b1d88");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, s.w, s.h);

    requestAnimationFrame(draw);
  }

  function showToast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 1700);
  }

  function updateHud() {
    mainData = DungeonSave.readMain();
    mainData.inventory.health = clampHealth(mainData.inventory.health);

    $("health").textContent = mainData.inventory.health;
    lastDisplayedHealth = mainData.inventory.health;

    $("crystal").textContent = mainData.inventory.crystal || 0;
    $("floor-name").textContent = `${floor.name} · Floor ${floor.id}`;
    $("floor-progress-label").textContent = `FLOOR ${floor.id} / ${floors.length}`;
    $("progress-fill").style.width = `${floor.id / floors.length * 100}%`;
    $("objective").textContent = floor.description;
  }

  let lastDisplayedHealth = null;

  function syncSharedHealth() {
    const latest = DungeonSave.readMain();
    const health = clampHealth(latest.inventory.health);
    if (health !== lastDisplayedHealth) {
      mainData = latest;
      mainData.inventory.health = health;
      $("health").textContent = health;
      lastDisplayedHealth = health;
    }
  }

  setInterval(syncSharedHealth, 500);

  function saveAll() {
    save.currentFloor = floor.id;
    save.visitedFloors = [...new Set([...(save.visitedFloors || []), floor.id])];
    save.completedFloors = save.completedFloors || [];
    save.playerByFloor = save.playerByFloor || {};
    save.playerByFloor[floor.id] = { x: player.x, y: player.y };
    DungeonSave.writeDungeon(save);
  }

  function isWalkable(x, y) {
    const t = tileAt(x, y);
    return t !== "#" && t !== "~";
  }

  function finishBubblePop(index, floorId) {
    const popKey = `${floorId}:${index}`;
    if (!bubblePops.has(popKey)) return;
    bubblePops.delete(popKey);
    const collectedKey = `${floorId}:${index}`;
    if (!save.collectedBubbles.includes(collectedKey)) {
      save.collectedBubbles.push(collectedKey);
      DungeonSave.addCrystals(5);
      showToast("Bubble popped! +5 crystals");
      saveAll();
      updateHud();
    }
  }

  function startBubblePop(index) {
    const popKey = `${floor.id}:${index}`;
    if (collected("bubble", index) || bubblePops.has(popKey)) return;
    popSound.currentTime = 0;
    popSound.play().catch(e => console.log("Audio play blocked:", e));
    bubblePops.set(popKey, { popping: true, popAt: performance.now() });
  }

  function collectAt() {
    floor.bubbles.forEach(([x, y], i) => {
      if (player.x === x && player.y === y && !collected("bubble", i)) {
        startBubblePop(i);
      }
    });

    floor.treasures.forEach(([x, y], i) => {
      if (player.x === x && player.y === y && !collected("treasure", i)) {
        save.collectedTreasures.push(keyFor("treasure", i));
        DungeonSave.addCrystals(15);
        showToast("Hidden treasure found! +15 crystals");
      }
    });

    floor.switches.forEach(([x, y], i) => {
      if (player.x === x && player.y === y && !save.activatedSwitches.includes(keyFor("switch", i))) {
        save.activatedSwitches.push(keyFor("switch", i));
        showToast("Ancient switch awakened!");
      }
    });

    if (floor.id === 4 && !save.hasArmor && player.x === 2 && player.y === 22) {
      save.hasArmor = true;
      showToast("Ancient Armor obtained! Damage reduced by 35%.");
      saveAll();
      updateHud();
    }

    if (player.x === floor.stairs[0] && player.y === floor.stairs[1]) {
      if (enemies.length > 0) {
        showToast("Defeat all monsters first!");
        return;
      }

      if (floor.id === 3 || floor.id === 4) {
        const neededSwitches = floor.id === 3 ? 2 : 3;
        const pressed = floor.switches.filter(([x, y], i) =>
          save.activatedSwitches.includes(keyFor("switch", i))
        ).length;

        if (pressed < neededSwitches) {
          showToast(floor.id === 3
            ? "You must press both switches first!"
            : `Activate all 3 black switches first! ${pressed}/3`);
          return;
        }
      }

      if (floor.id === 4 && !save.hasArmor) {
        showToast("The stairs are sealed — find the Ancient Armor first!");
        return;
      }

      const completedId = floor.id;
      if (!save.completedFloors.includes(completedId)) {
        save.completedFloors.push(completedId);
      }

      if (completedId < floors.length) {
        save.unlockedFloor = Math.max(Number(save.unlockedFloor) || 1, completedId + 1);
        save.unlockedFloor = Math.min(save.unlockedFloor, floors.length);
        saveAll();
        showToast(`Floor ${completedId + 1} unlocked!`);
        changeFloor(completedId + 1);
        return;
      } else {
        saveAll();
        showFloorCard("The dungeon heart stirs", "You reached the heart of the Forgotten Sprout.");
      }
    }

    saveAll();
    updateHud();
  }

  canvas.addEventListener("pointerdown", e => {
    if (isDead) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    for (let i = floor.bubbles.length - 1; i >= 0; i--) {
      const [bx, by] = floor.bubbles[i];
      if (collected("bubble", i) || bubblePops.has(`${floor.id}:${i}`)) continue;

      const p = screenPoint(bx + .5, by + .5, 20);
      const r = TILE_W / 2 - 35;
      const cx = p.x;
      const cy = p.y - r * .5 - 8;
      const dx = (px - cx) / (r * 1.12);
      const dy = (py - cy) / (r * 1.05);

      if (dx * dx + dy * dy <= 1) {
        e.preventDefault();
        startBubblePop(i);
        pendingTarget = { x: bx, y: by };
        return;
      }
    }

    for (let i = floor.switches.length - 1; i >= 0; i--) {
      const [sx, sy] = floor.switches[i];
      if (save.activatedSwitches.includes(keyFor("switch", i))) continue;
      const p = screenPoint(sx + .5, sy + .5, 12);
      const dist = Math.hypot(px - p.x, py - p.y);
      if (dist < 40) {
        e.preventDefault();
        save.activatedSwitches.push(keyFor("switch", i));
        showToast("Ancient switch awakened!");
        saveAll();
        updateHud();
        return;
      }
    }

    let best = null, bd = Infinity;
    for (let y = 0; y < floor.map.length; y++) {
      for (let x = 0; x < floor.map[0].length; x++) {
        const p = screenPoint(x, y);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < bd) {
          bd = d;
          best = { x, y };
        }
      }
    }

    if (best && bd < 90) {
      const dx = best.x - player.x;
      const dy = best.y - player.y;
      if (Math.abs(dx) + Math.abs(dy) === 1) {
        move(dx, dy);
      } else {
        pendingTarget = { x: best.x, y: best.y };
        if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx), 0);
        else move(0, Math.sign(dy));
      }
    }
  }, { passive: false });

  function move(dx, dy) {
    if (isDead || checkDeath()) return;
    const now = performance.now();
    if (now - moveCooldown < 95) return;
    moveCooldown = now;

    const nx = player.x + dx;
    const ny = player.y + dy;

    if (nx < 0 || ny < 0 || ny >= floor.map.length || nx >= floor.map[0].length) {
      player.moving = false;
      return;
    }

    const tile = tileAt(nx, ny);

    if (tile === "~") {
      player.x = floor.start[0];
      player.y = floor.start[1];
      const hp = applyDamage(20);
      showToast("You fell in the water! -20 HP");
      if (hp <= 0) checkDeath();
      return;
    }

    if (tile === "^") {
      const hp = applyDamage(15);
      showToast("Ouch! Spikes! -15 HP");
      const kx = player.x - dx;
      const ky = player.y - dy;
      if (floor.map[ky]?.[kx] !== "#" && floor.map[ky]?.[kx] !== "~") {
        player.x = kx;
        player.y = ky;
      }
      if (hp <= 0) checkDeath();
      return;
    }

    if (tile === "O") {
      floor.map[ny] = floor.map[ny].substring(0, nx) + "." + floor.map[ny].substring(nx + 1);
      showToast("Secret passage discovered!");
      saveAll();
      return;
    }

    if (!isWalkable(nx, ny)) {
      player.moving = false;
      pendingTarget = null;
      return;
    }

    const enemy = enemies.find(e => e.x === nx && e.y === ny);
    if (enemy) {
      const atk = (mainData.equippedWeapon === "staff" || mainData.hasStaff) ? 1.12 : 1;
      enemy.hp -= atk;
      showToast(enemy.isGuardian
        ? `Hit guardian! ${Math.max(0, enemy.hp.toFixed(1))}/${enemy.maxHp} HP left`
        : "Hit slime! -1 HP");

      if (enemy.hp <= 0) {
        enemies = enemies.filter(e => e !== enemy);
        const reward = enemy.isGuardian ? 10 : 2;
        DungeonSave.addCrystals(reward);
        showToast(enemy.isGuardian
          ? `Guardian defeated! +${reward} crystals`
          : `Slime defeated! +${reward} crystals`);
        updateHud();
      }
      return;
    }

    player.x = nx;
    player.y = ny;
    player.moving = true;

    clearTimeout(walkTimer);
    walkTimer = setTimeout(() => { player.moving = false; }, 150);

    player.dir = dx < 0 ? "left" : dx > 0 ? "right" : dy < 0 ? "up" : "down";

    collectAt();
    saveAll();
    checkDeath();
  }

  function changeFloor(id) {
    id = Number(id);
    if (!Number.isInteger(id) || id < 1 || id > floors.length || id > save.unlockedFloor) {
      showToast("That floor is still locked!");
      return false;
    }
    const next = floors[id - 1];
    if (!next) return false;

    save.playerByFloor = save.playerByFloor || {};
    save.playerByFloor[floor.id] = { x: player.x, y: player.y };

    floorIndex = id - 1;
    floor = next;

    const pos = save.playerByFloor[id];
    player.x = pos?.x ?? next.start[0];
    player.y = pos?.y ?? next.start[1];
    player.moving = false;

    save.currentFloor = id;
    save.visitedFloors = [...new Set([...(save.visitedFloors || []), id])];

    spawnEnemies();
    saveAll();
    updateHud();

    showFloorCard(`Floor ${id}: ${next.name}`, next.subtitle);
    return true;
  }

  function showFloorCard(title, copy) {
    $("card-title").textContent = title;
    $("card-copy").textContent = copy;
    $("floor-card").hidden = false;
  }

  $("card-close").addEventListener("click", () => {
    $("floor-card").hidden = true;
  });

  $("exit-button").addEventListener("click", () => {
    saveAll();
    try {
      if (window.parent && window.parent !== window) {
        const frame = window.parent.document.getElementById("dungeon-frame");
        if (frame) {
          frame.style.display = "none";
          return;
        }
      }
    } catch (e) {}
    window.location.href = "../index.html";
  });

  window.addEventListener("keydown", e => {
    if (isDead) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const keys = {
      ArrowUp: [0, -1], w: [0, -1],
      ArrowDown: [0, 1], s: [0, 1],
      ArrowLeft: [-1, 0], a: [-1, 0],
      ArrowRight: [1, 0], d: [1, 0]
    };
    if (keys[key]) {
      e.preventDefault();
      move(...keys[key]);
    }
  });

  document.querySelectorAll("[data-dir]").forEach(button => {
    const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    let repeat = null, pointerUsed = false;

    const start = e => {
      e.preventDefault();
      pointerUsed = true;
      try { button.setPointerCapture(e.pointerId); } catch (_) {}
      move(...dirs[button.dataset.dir]);
      clearInterval(repeat);
      repeat = setInterval(() => { move(...dirs[button.dataset.dir]); }, 145);
    };

    const stop = () => { clearInterval(repeat); repeat = null; };

    button.addEventListener("pointerdown", start);
    button.addEventListener("pointerup", stop);
    button.addEventListener("pointercancel", stop);
    window.addEventListener("pointerup", stop);

    button.addEventListener("click", e => {
      if (pointerUsed) { pointerUsed = false; return; }
      e.preventDefault();
      move(...dirs[button.dataset.dir]);
    });
  });

  $("btn-back-floor").addEventListener("click", () => {
    const list = $("floor-menu-list");
    list.innerHTML = "";
    const unlocked = Math.max(1, Math.min(floors.length, Number(save.unlockedFloor) || 1));

    for (let floorNum = 1; floorNum <= unlocked; floorNum++) {
      const floorData = floors[floorNum - 1];
      if (!floorData) continue;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = `Floor ${floorNum}: ${floorData.name}` + (floor.id === floorNum ? " (Current)" : "");
      btn.style.cssText = "border:2px solid #fff;padding:15px;border-radius:12px;background:#2c3e50;color:#fff;font-weight:bold;cursor:pointer;width:100%;text-align:left;margin-bottom:8px;font-size:16px;";

      if (floor.id === floorNum) {
        btn.style.background = "#8d78d2";
        btn.style.borderColor = "#ff9cce";
      }

      btn.addEventListener("click", () => {
        if (floor.id !== floorNum) {
          const changed = changeFloor(floorNum);
          if (changed) showToast(`Returned to Floor ${floorNum}`);
        }
        $("floor-menu").hidden = true;
      });

      list.appendChild(btn);
    }

    $("floor-menu").hidden = false;
  });

  $("close-floor-menu").addEventListener("click", () => {
    $("floor-menu").hidden = true;
  });

  $("floor-menu").addEventListener("click", e => {
    if (e.target === $("floor-menu")) {
      $("floor-menu").hidden = true;
    }
  });

  updateHud();

  if (!save.visitedFloors.includes(floor.id)) {
    showFloorCard(`Welcome to ${floor.name}`, floor.subtitle);
  }

  spawnEnemies();
  saveAll();
  requestAnimationFrame(draw);
})();
