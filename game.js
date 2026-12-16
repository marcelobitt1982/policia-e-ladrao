(() => {
  const TOTAL_LEVELS = 100;
  const STORAGE_KEYS = {
    unlocked: "pk_100_unlocked_v2",
    highScore: "pk_100_highscore_v2"
  };

  const THEMES = [
    { name: "SHOPPING CLÁSSICO", wall: "#172038", floor: "#3b4d7a", trim: "#ffbe0b", accent: "#00f5d4" },
    { name: "NEON NOTURNO", wall: "#120c26", floor: "#2d1b54", trim: "#ff006e", accent: "#00f5d4" },
    { name: "SUNSET TROPICAL", wall: "#2b1320", floor: "#6e2739", trim: "#ff9f1c", accent: "#ffe66d" },
    { name: "CYBER ARCADE", wall: "#081f24", floor: "#124e59", trim: "#00f5d4", accent: "#ffbe0b" },
    { name: "LUXO ESMERALDA", wall: "#0c241b", floor: "#1e5943", trim: "#52b788", accent: "#ffd166" },
    { name: "GALERIA RUBI", wall: "#240d14", floor: "#5c1b2d", trim: "#ff4d6d", accent: "#ffb3c1" },
    { name: "AÇO & OURO", wall: "#1c2026", floor: "#3d4654", trim: "#f4d35e", accent: "#90e0ef" },
    { name: "ROXO CÓSMICO", wall: "#180d2e", floor: "#3c1e73", trim: "#c77dff", accent: "#72efdd" },
    { name: "ALVORADA DOURADA", wall: "#291b0c", floor: "#69441e", trim: "#ffb703", accent: "#fb8500" },
    { name: "COBERTURA SUPREMA", wall: "#1a0b24", floor: "#47175c", trim: "#ffbe0b", accent: "#ff006e" }
  ];

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudScore = document.getElementById("hud-score");
  const hudHigh = document.getElementById("hud-high");
  const hudLives = document.getElementById("hud-lives");
  const themeBanner = document.getElementById("theme-banner");

  const statusOverlay = document.getElementById("status-overlay");
  const levelsOverlay = document.getElementById("levels-overlay");
  const statusTitle = document.getElementById("status-title");
  const statusDesc = document.getElementById("status-desc");
  const levelsGrid = document.getElementById("levels-grid");
  const unlockedLabel = document.getElementById("unlocked-label");

  const btnLevels = document.getElementById("btn-levels");
  const btnCloseLevels = document.getElementById("btn-close-levels");
  const btnSound = document.getElementById("btn-sound");
  const btnNextAction = document.getElementById("btn-next-action");
  const btnRestart = document.getElementById("btn-restart");

  const movePad = document.getElementById("move-pad");
  const btnLeft = document.getElementById("btn-left");
  const btnRight = document.getElementById("btn-right");
  const btnDuck = document.getElementById("btn-duck");
  const btnJump = document.getElementById("btn-jump");

  let audioCtx = null;
  let soundEnabled = true;

  function playTone(freq, duration, type = "square", volume = 0.07, slideTo = null) {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      const now = audioCtx.currentTime;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  }

  let unlockedLevel = 1;
  let highScore = 0;
  try {
    unlockedLevel = Math.min(
      TOTAL_LEVELS,
      Math.max(1, parseInt(localStorage.getItem(STORAGE_KEYS.unlocked) || "1", 10) || 1)
    );
    highScore = parseInt(localStorage.getItem(STORAGE_KEYS.highScore) || "0", 10) || 0;
  } catch (_) {}

  const FLOOR_Y = [465, 365, 265, 165];

  function getLevelConfig(lvl) {
    const themeIdx = Math.floor((lvl - 1) / 10) % THEMES.length;
    const progress = (lvl - 1) / (TOTAL_LEVELS - 1);
    const escalatorsOnLeft = Math.floor((lvl - 1) / 2) % 2 === 0;
    return {
      level: lvl,
      theme: THEMES[themeIdx],
      escalatorsOnLeft,
      thiefSpeed: 220 + progress * 95,
      copSpeed: 120 + progress * 120,
      obstacleInterval: Math.max(0.75, 2.15 - progress * 1.25),
      obstacleSpeed: 155 + progress * 185,
      elevatorSpeed: 115 + progress * 115
    };
  }

  let currentLevel = 1;
  let score = 0;
  let lives = 3;
  // Começa direto jogando ("playing"), sem tela de abertura bloqueando
  let gameState = "playing";
  let introLogoTimer = 1.35; // Logo rápida no topo/centro enquanto o jogo já roda
  let levelCfg = getLevelConfig(1);

  const player = {
    x: 480,
    y: FLOOR_Y[0],
    vx: 0,
    vy: 0,
    w: 28,
    h: 44,
    normalH: 44,
    duckH: 24,
    grounded: true,
    ducking: false,
    facing: 1,
    animTime: 0,
    invuln: 1.0
  };

  const cop = {
    x: 110,
    y: FLOOR_Y[0],
    vx: 0,
    vy: 0,
    w: 28,
    h: 44,
    facing: 1,
    animTime: 0
  };

  const elevator = {
    x: 455,
    w: 50,
    h: 18,
    y: FLOOR_Y[1],
    dir: 1
  };

  let obstacles = [];
  let coins = [];
  let obstacleTimer = 0.65;
  let exitDoor = { x: 845, y: FLOOR_Y[3] - 54, w: 46, h: 54 };

  const keys = { left: false, right: false, down: false, jumpPressed: false };
  const touchState = { left: false, right: false, down: false, jump: false };
  const touchPointers = new Map();

  function refreshTouchButtonsUI() {
    btnLeft.classList.toggle("active", touchState.left);
    btnRight.classList.toggle("active", touchState.right);
    btnDuck.classList.toggle("active", touchState.down);
    btnJump.classList.toggle("active", touchState.jump);
  }

  function triggerJumpInput() {
    if (gameState !== "playing") return;
    keys.jumpPressed = true;
  }

  function updateMovePadFromClientX(clientX) {
    const rect = movePad.getBoundingClientRect();
    const mid = rect.left + rect.width * 0.5;
    const deadzone = 12;
    if (clientX < mid - deadzone) {
      touchState.left = true;
      touchState.right = false;
    } else if (clientX > mid + deadzone) {
      touchState.right = true;
      touchState.left = false;
    } else {
      touchState.left = false;
      touchState.right = false;
    }
    refreshTouchButtonsUI();
  }

  movePad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    movePad.setPointerCapture(e.pointerId);
    touchPointers.set(e.pointerId, "move");
    updateMovePadFromClientX(e.clientX);
  });

  movePad.addEventListener("pointermove", (e) => {
    if (touchPointers.get(e.pointerId) !== "move") return;
    e.preventDefault();
    updateMovePadFromClientX(e.clientX);
  });

  function releasePointer(e) {
    const role = touchPointers.get(e.pointerId);
    if (!role) return;
    touchPointers.delete(e.pointerId);
    if (role === "move") {
      touchState.left = false;
      touchState.right = false;
    } else if (role === "duck") {
      touchState.down = false;
    } else if (role === "jump") {
      touchState.jump = false;
    }
    refreshTouchButtonsUI();
  }

  movePad.addEventListener("pointerup", releasePointer);
  movePad.addEventListener("pointercancel", releasePointer);

  btnDuck.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    btnDuck.setPointerCapture(e.pointerId);
    touchPointers.set(e.pointerId, "duck");
    touchState.down = true;
    refreshTouchButtonsUI();
  });
  btnDuck.addEventListener("pointerup", releasePointer);
  btnDuck.addEventListener("pointercancel", releasePointer);

  btnJump.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    btnJump.setPointerCapture(e.pointerId);
    touchPointers.set(e.pointerId, "jump");
    touchState.jump = true;
    triggerJumpInput();
    refreshTouchButtonsUI();
  });
  btnJump.addEventListener("pointerup", releasePointer);
  btnJump.addEventListener("pointercancel", releasePointer);

  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", " "].includes(e.key)) {
      if (gameState === "playing") e.preventDefault();
    }
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") keys.down = true;
    if ((e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.code === "Space") && !e.repeat) {
      triggerJumpInput();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") keys.down = false;
  });

  function updateHud() {
    hudLevel.textContent = `${currentLevel}/${TOTAL_LEVELS}`;
    hudScore.textContent = String(score).padStart(6, "0");
    if (score > highScore) {
      highScore = score;
      try {
        localStorage.setItem(STORAGE_KEYS.highScore, String(highScore));
      } catch (_) {}
    }
    hudHigh.textContent = String(highScore).padStart(6, "0");
    hudLives.textContent = lives > 0 ? "♥".repeat(lives) : "♡";
    themeBanner.textContent = `FASES ${
      Math.floor((currentLevel - 1) / 10) * 10 + 1
    }–${Math.min(TOTAL_LEVELS, Math.floor((currentLevel - 1) / 10) * 10 + 10)} • ${levelCfg.theme.name}`;
  }

  function setupLevel(lvl, keepScore = true) {
    currentLevel = Math.min(TOTAL_LEVELS, Math.max(1, lvl));
    levelCfg = getLevelConfig(currentLevel);
    if (!keepScore) {
      score = 0;
      lives = 3;
    }

    player.x = 480;
    player.y = FLOOR_Y[0];
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.ducking = false;
    player.invuln = 1.2;

    cop.x = levelCfg.escalatorsOnLeft ? 110 : 850;
    cop.y = FLOOR_Y[0];
    cop.vx = 0;
    cop.vy = 0;

    elevator.y = FLOOR_Y[1];
    elevator.dir = 1;

    exitDoor.x = levelCfg.escalatorsOnLeft ? 845 : 70;
    exitDoor.y = FLOOR_Y[3] - exitDoor.h;

    obstacles = [];
    obstacleTimer = 0.65;

    coins = [];
    for (let f = 1; f < FLOOR_Y.length; f++) {
      for (let c = 0; c < 3; c++) {
        coins.push({
          x: 240 + c * 220 + ((f + currentLevel) % 2) * 45,
          y: FLOOR_Y[f] - 26,
          r: 9,
          collected: false
        });
      }
    }

    updateHud();
  }

  function startLevel(lvl) {
    setupLevel(lvl, true);
    statusOverlay.classList.add("hidden");
    levelsOverlay.classList.add("hidden");
    gameState = "playing";
    introLogoTimer = 1.1;
    playTone(440, 0.12, "square", 0.06, 660);
  }

  function showOverlay(title, desc, nextLabel, nextActionType) {
    statusTitle.textContent = title;
    statusDesc.textContent = desc;
    btnNextAction.textContent = nextLabel;
    btnNextAction.dataset.action = nextActionType;
    statusOverlay.classList.remove("hidden");
  }

  function spawnObstacle() {
    const floorIdx = Math.floor(Math.random() * 3) + 1;
    const yFloor = FLOOR_Y[floorIdx];
    const fromLeft = Math.random() < 0.5;
    const kindRoll = Math.random();

    if (kindRoll < 0.42) {
      obstacles.push({
        type: "ball",
        x: fromLeft ? 45 : canvas.width - 45,
        y: yFloor - 14,
        r: 13,
        vx: (fromLeft ? 1 : -1) * levelCfg.obstacleSpeed,
        vy: -170,
        floorY: yFloor
      });
    } else if (kindRoll < 0.76) {
      obstacles.push({
        type: "cart",
        x: fromLeft ? 40 : canvas.width - 40,
        y: yFloor - 22,
        w: 34,
        h: 22,
        vx: (fromLeft ? 1 : -1) * (levelCfg.obstacleSpeed * 0.92),
        vy: 0,
        floorY: yFloor
      });
    } else {
      obstacles.push({
        type: "plane",
        x: fromLeft ? 40 : canvas.width - 40,
        y: yFloor - 38,
        w: 38,
        h: 16,
        vx: (fromLeft ? 1 : -1) * (levelCfg.obstacleSpeed * 1.15),
        vy: 0,
        floorY: yFloor
      });
    }
  }

  function getEscalatorRect(floorIdx) {
    const x = levelCfg.escalatorsOnLeft ? 75 : canvas.width - 145;
    const w = 70;
    const yBottom = FLOOR_Y[floorIdx];
    const yTop = FLOOR_Y[floorIdx + 1];
    return { x, w, yBottom, yTop };
  }

  function handleDamage(reasonText) {
    if (player.invuln > 0 || gameState !== "playing") return;
    lives -= 1;
    updateHud();
    playTone(180, 0.28, "sawtooth", 0.09, 75);

    if (lives <= 0) {
      gameState = "game_over";
      showOverlay(
        "VOCÊ FOI PEGO!",
        `Você chegou à Fase ${currentLevel} com ${score} pontos. ${reasonText}`,
        "Jogar da Fase 1",
        "restart_all"
      );
    } else {
      player.x = 480;
      player.y = FLOOR_Y[0];
      player.vx = 0;
      player.vy = 0;
      player.grounded = true;
      player.invuln = 1.6;
      cop.x = levelCfg.escalatorsOnLeft ? 110 : 850;
      cop.y = FLOOR_Y[0];
    }
  }

  function update(dt) {
    if (gameState !== "playing") return;

    if (introLogoTimer > 0) {
      introLogoTimer = Math.max(0, introLogoTimer - dt);
    }

    if (player.invuln > 0) {
      player.invuln = Math.max(0, player.invuln - dt);
    }

    const moveLeft = keys.left || touchState.left;
    const moveRight = keys.right || touchState.right;
    const wantsDuck = keys.down || touchState.down;

    player.ducking = wantsDuck && player.grounded;
    player.h = player.ducking ? player.duckH : player.normalH;

    let dirX = 0;
    if (moveLeft) dirX -= 1;
    if (moveRight) dirX += 1;

    if (dirX !== 0) {
      player.facing = dirX;
      player.vx = dirX * levelCfg.thiefSpeed * (player.ducking ? 0.65 : 1.0);
      player.animTime += dt * 11;
    } else {
      player.vx = 0;
      player.animTime = 0;
    }

    if (keys.jumpPressed) {
      keys.jumpPressed = false;
      if (player.grounded) {
        player.vy = -445;
        player.grounded = false;
        player.ducking = false;
        player.h = player.normalH;
        playTone(320, 0.12, "square", 0.06, 620);
      }
    }

    elevator.y += elevator.dir * levelCfg.elevatorSpeed * dt;
    if (elevator.y <= FLOOR_Y[3]) {
      elevator.y = FLOOR_Y[3];
      elevator.dir = 1;
    } else if (elevator.y >= FLOOR_Y[0]) {
      elevator.y = FLOOR_Y[0];
      elevator.dir = -1;
    }

    player.x += player.vx * dt;
    player.x = Math.max(36, Math.min(canvas.width - 36, player.x));

    const prevY = player.y;
    player.vy += 1120 * dt;
    player.y += player.vy * dt;

    let landed = false;

    if (player.vy >= 0) {
      for (let i = 0; i < FLOOR_Y.length; i++) {
        const fy = FLOOR_Y[i];
        const canDropThrough = i > 0 && wantsDuck;
        if (!canDropThrough && prevY <= fy + 8 && player.y >= fy) {
          player.y = fy;
          player.vy = 0;
          landed = true;
          break;
        }
      }
    }

    if (
      player.vy >= 0 &&
      Math.abs(player.x - (elevator.x + elevator.w / 2)) <= elevator.w * 0.65 &&
      prevY <= elevator.y + 10 &&
      player.y >= elevator.y
    ) {
      player.y = elevator.y;
      player.vy = 0;
      landed = true;
    }

    for (let f = 0; f < FLOOR_Y.length - 1; f++) {
      const esc = getEscalatorRect(f);
      if (
        player.x >= esc.x &&
        player.x <= esc.x + esc.w &&
        player.y <= esc.yBottom + 6 &&
        player.y >= esc.yTop - 10
      ) {
        player.y -= 135 * dt;
        player.vy = 0;
        landed = true;
        if (player.y <= esc.yTop) {
          player.y = esc.yTop;
        }
      }
    }

    if (player.y > FLOOR_Y[0]) {
      player.y = FLOOR_Y[0];
      player.vy = 0;
      landed = true;
    }

    player.grounded = landed;

    const dxCop = player.x - cop.x;
    const dyCop = player.y - cop.y;

    if (Math.abs(dyCop) > 18) {
      const escX = levelCfg.escalatorsOnLeft ? 110 : canvas.width - 110;
      const toEsc = escX - cop.x;
      if (Math.abs(toEsc) > 12) {
        cop.vx = Math.sign(toEsc) * levelCfg.copSpeed;
        cop.facing = Math.sign(toEsc);
      } else {
        cop.vx = 0;
        cop.y += Math.sign(dyCop) * (levelCfg.copSpeed * 0.85) * dt;
      }
    } else {
      if (Math.abs(dxCop) > 8) {
        cop.vx = Math.sign(dxCop) * levelCfg.copSpeed;
        cop.facing = Math.sign(dxCop);
      } else {
        cop.vx = 0;
      }
      cop.y += Math.sign(dyCop) * 60 * dt;
    }

    cop.x += cop.vx * dt;
    cop.x = Math.max(36, Math.min(canvas.width - 36, cop.x));
    if (Math.abs(cop.vx) > 1) {
      cop.animTime += dt * 10;
    }

    const pTop = player.y - player.h;
    const cTop = cop.y - cop.h;
    if (
      Math.abs(player.x - cop.x) < 24 &&
      player.y > cTop + 6 &&
      pTop < cop.y - 4
    ) {
      handleDamage("O policial alcançou você no shopping!");
      return;
    }

    obstacleTimer -= dt;
    if (obstacleTimer <= 0) {
      spawnObstacle();
      obstacleTimer = levelCfg.obstacleInterval;
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
      const ob = obstacles[i];
      ob.x += ob.vx * dt;

      if (ob.type === "ball") {
        ob.vy += 680 * dt;
        ob.y += ob.vy * dt;
        if (ob.y >= ob.floorY - ob.r) {
          ob.y = ob.floorY - ob.r;
          ob.vy = -245;
        }
      }

      let hit = false;
      if (ob.type === "ball") {
        const closestX = Math.max(player.x - player.w / 2, Math.min(ob.x, player.x + player.w / 2));
        const closestY = Math.max(pTop, Math.min(ob.y, player.y));
        const distSq = (ob.x - closestX) ** 2 + (ob.y - closestY) ** 2;
        hit = distSq < (ob.r - 2) ** 2;
      } else {
        const obLeft = ob.x - ob.w / 2 + 4;
        const obRight = ob.x + ob.w / 2 - 4;
        const obTop = ob.y;
        const obBottom = ob.y + ob.h;
        hit =
          player.x + player.w / 2 - 4 > obLeft &&
          player.x - player.w / 2 + 4 < obRight &&
          player.y > obTop + 3 &&
          pTop < obBottom - 3;
      }

      if (hit) {
        obstacles.splice(i, 1);
        handleDamage("Você colidiu com um obstáculo!");
        return;
      }

      if (ob.x < -80 || ob.x > canvas.width + 80) {
        obstacles.splice(i, 1);
      }
    }

    for (const coin of coins) {
      if (coin.collected) continue;
      const midPlayerY = player.y - player.h * 0.5;
      if (Math.hypot(player.x - coin.x, midPlayerY - coin.y) < coin.r + 18) {
        coin.collected = true;
        score += 100 * Math.max(1, Math.ceil(currentLevel / 10));
        updateHud();
        playTone(780, 0.08, "triangle", 0.06, 1040);
      }
    }

    if (
      Math.abs(player.x - (exitDoor.x + exitDoor.w / 2)) < 28 &&
      Math.abs(player.y - FLOOR_Y[3]) < 36
    ) {
      score += 500 * currentLevel;
      if (currentLevel >= unlockedLevel && currentLevel < TOTAL_LEVELS) {
        unlockedLevel = currentLevel + 1;
        try {
          localStorage.setItem(STORAGE_KEYS.unlocked, String(unlockedLevel));
        } catch (_) {}
      }
      updateHud();
      playTone(523, 0.12, "square", 0.07, 784);

      if (currentLevel >= TOTAL_LEVELS) {
        gameState = "victory_100";
        showOverlay(
          "PARABÉNS! 100 FASES ZERADAS!",
          `Você concluiu todas as 100 fases do Polícia e Ladrão com ${score} pontos!`,
          "Jogar Novamente (Fase 1)",
          "restart_all"
        );
      } else {
        gameState = "level_clear";
        showOverlay(
          `FASE ${currentLevel} CONCLUÍDA!`,
          `Bônus de fase: +${500 * currentLevel} pontos. Próxima: Fase ${currentLevel + 1}.`,
          `Ir para Fase ${currentLevel + 1}`,
          "next_level"
        );
      }
    }
  }

  function drawCharacter(x, y, h, facing, animTime, isCop, isDucking) {
    ctx.save();
    ctx.translate(x, y);

    const stride = Math.sin(animTime) * (isDucking ? 3 : 6);

    ctx.strokeStyle = isCop ? "#2563eb" : "#334155";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-5, -12);
    ctx.lineTo(-5 + stride, 0);
    ctx.moveTo(5, -12);
    ctx.lineTo(5 - stride, 0);
    ctx.stroke();

    const torsoTop = -h + 16;
    ctx.fillStyle = isCop ? "#1d4ed8" : "#ff006e";
    ctx.beginPath();
    ctx.roundRect(-11, torsoTop, 22, Math.max(10, -11 - torsoTop), 5);
    ctx.fill();

    if (!isCop && !isDucking) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-10, torsoTop + 5, 20, 3);
      ctx.fillRect(-10, torsoTop + 11, 20, 3);
    }

    const headRadius = 11;
    const headY = -h + 10;

    if (isCop) {
      ctx.fillStyle = "#fcd5ce";
      ctx.beginPath();
      ctx.arc(0, headY, headRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-12, headY - 12, 24, 6);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-3, headY - 11, 6, 4);
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(facing * 4, headY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Ladrão padrão estilizado
      ctx.fillStyle = "#ffcdb2";
      ctx.beginPath();
      ctx.arc(0, headY, headRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#141824";
      ctx.fillRect(-headRadius, headY - 2, headRadius * 2, 6);

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-4, headY + 1, 2.5, 0, Math.PI * 2);
      ctx.arc(4, headY + 1, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(-4 + facing * 0.8, headY + 1, 1.1, 0, Math.PI * 2);
      ctx.arc(4 + facing * 0.8, headY + 1, 1.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = levelCfg.theme.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, headY, headRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawQuickLogo() {
    if (introLogoTimer <= 0) return;
    const alpha = Math.min(1, introLogoTimer / 0.45);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(9, 13, 26, 0.78)";
    ctx.beginPath();
    ctx.roundRect(canvas.width * 0.5 - 210, 28, 420, 56, 14);
    ctx.fill();
    ctx.strokeStyle = levelCfg.theme.trim;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#ffbe0b";
    ctx.font = "900 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("POLÍCIA & LADRÃO • FASE " + currentLevel, canvas.width * 0.5, 63);
    ctx.restore();
  }

  function drawScene() {
    const t = levelCfg.theme;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, t.wall);
    bgGrad.addColorStop(1, "#070b14");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
    for (let px = 190; px < canvas.width; px += 220) {
      ctx.fillRect(px, 90, 26, canvas.height - 90);
    }

    for (let i = 0; i < FLOOR_Y.length; i++) {
      const fy = FLOOR_Y[i];
      ctx.fillStyle = t.floor;
      ctx.fillRect(24, fy, canvas.width - 48, 10);
      ctx.fillStyle = t.trim;
      ctx.fillRect(24, fy, canvas.width - 48, 3);
    }

    for (let f = 0; f < FLOOR_Y.length - 1; f++) {
      const esc = getEscalatorRect(f);
      ctx.save();
      ctx.fillStyle = "rgba(0, 245, 212, 0.14)";
      ctx.fillRect(esc.x, esc.yTop, esc.w, esc.yBottom - esc.yTop);
      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(esc.x, esc.yTop, esc.w, esc.yBottom - esc.yTop);

      const phase = (performance.now() * 0.06) % 16;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      for (let sy = esc.yBottom - phase; sy > esc.yTop + 4; sy -= 16) {
        ctx.beginPath();
        ctx.moveTo(esc.x + 6, sy);
        ctx.lineTo(esc.x + esc.w - 6, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.fillStyle = t.accent;
    ctx.fillRect(elevator.x, elevator.y - 4, elevator.w, 8);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(elevator.x, elevator.y - 4, elevator.w, 8);

    ctx.save();
    ctx.fillStyle = "#10b981";
    ctx.fillRect(exitDoor.x, exitDoor.y, exitDoor.w, exitDoor.h);
    ctx.strokeStyle = "#ecfdf5";
    ctx.lineWidth = 2;
    ctx.strokeRect(exitDoor.x, exitDoor.y, exitDoor.w, exitDoor.h);
    ctx.fillStyle = "#062e22";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAÍDA", exitDoor.x + exitDoor.w / 2, exitDoor.y + 15);
    ctx.restore();

    for (const coin of coins) {
      if (coin.collected) continue;
      ctx.save();
      ctx.fillStyle = "#ffbe0b";
      ctx.beginPath();
      ctx.arc(coin.x, coin.y, coin.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff3b0";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    for (const ob of obstacles) {
      ctx.save();
      if (ob.type === "ball") {
        ctx.fillStyle = "#ff595e";
        ctx.beginPath();
        ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (ob.type === "cart") {
        ctx.fillStyle = "#ffca3a";
        ctx.fillRect(ob.x - ob.w / 2, ob.y, ob.w, ob.h - 5);
        ctx.fillStyle = "#111";
        ctx.beginPath();
        ctx.arc(ob.x - 9, ob.y + ob.h - 3, 4, 0, Math.PI * 2);
        ctx.arc(ob.x + 9, ob.y + ob.h - 3, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (ob.type === "plane") {
        ctx.fillStyle = "#8ac926";
        ctx.beginPath();
        ctx.roundRect(ob.x - ob.w / 2, ob.y, ob.w, ob.h, 6);
        ctx.fill();
      }
      ctx.restore();
    }

    drawCharacter(cop.x, cop.y, cop.h, cop.facing, cop.animTime, true, false);

    if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
      drawCharacter(
        player.x,
        player.y,
        player.h,
        player.facing,
        player.animTime,
        false,
        player.ducking
      );
    }

    drawQuickLogo();
  }

  function buildLevelsGrid() {
    unlockedLabel.textContent = String(unlockedLevel);
    levelsGrid.innerHTML = "";
    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-btn";
      btn.textContent = String(i);
      if (i === currentLevel) btn.classList.add("current");
      if (i < unlockedLevel) btn.classList.add("cleared");
      btn.disabled = i > unlockedLevel;
      btn.addEventListener("click", () => {
        startLevel(i);
      });
      levelsGrid.appendChild(btn);
    }
  }

  btnLevels.addEventListener("click", () => {
    buildLevelsGrid();
    levelsOverlay.classList.remove("hidden");
  });
  btnCloseLevels.addEventListener("click", () => {
    levelsOverlay.classList.add("hidden");
  });

  btnSound.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnSound.textContent = soundEnabled ? "🔊 Som" : "🔇 Mudo";
  });

  btnNextAction.addEventListener("click", () => {
    const act = btnNextAction.dataset.action;
    if (act === "next_level") {
      startLevel(currentLevel + 1);
    } else {
      setupLevel(1, false);
      startLevel(1);
    }
  });

  btnRestart.addEventListener("click", () => {
    startLevel(currentLevel);
  });

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    drawScene();
    requestAnimationFrame(loop);
  }

  setupLevel(1, false);
  requestAnimationFrame(loop);
})();
