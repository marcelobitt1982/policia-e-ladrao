(() => {
  const TOTAL_LEVELS = 100;
  const INITIAL_LIVES = 50;
  const STORAGE_KEYS = {
    unlocked: "pk_100_unlocked_v15",
    highScore: "pk_100_highscore_v15"
  };

  const THEMES = [
    { name: "GALERIA CLÁSSICA", wall: "#1b2838", floor: "#5b6572", trim: "#94a3b8", accent: "#38bdf8", sign: "#e2e8f0" },
    { name: "NEON NOTURNO", wall: "#16122b", floor: "#382c5c", trim: "#ff006e", accent: "#00f5d4", sign: "#f5d0fe" },
    { name: "SUNSET TROPICAL", wall: "#2c1923", floor: "#6d3a46", trim: "#ff9f1c", accent: "#ffe66d", sign: "#fde68a" },
    { name: "CYBER ARCADE", wall: "#0c232d", floor: "#225363", trim: "#38bdf8", accent: "#facc15", sign: "#bae6fd" },
    { name: "LUXO ESMERALDA", wall: "#122922", floor: "#2c5e4f", trim: "#6ee7b7", accent: "#fde047", sign: "#d1fae5" },
    { name: "GALERIA RUBI", wall: "#29121a", floor: "#5e293b", trim: "#fb7185", accent: "#fda4af", sign: "#ffe4e6" },
    { name: "AÇO & OURO", wall: "#21262e", floor: "#4b5563", trim: "#facc15", accent: "#93c5fd", sign: "#fef08a" },
    { name: "ROXO CÓSMICO", wall: "#1e1236", floor: "#432c75", trim: "#c084fc", accent: "#67e8f9", sign: "#e9d5ff" },
    { name: "ALVORADA DOURADA", wall: "#2b1e10", floor: "#664a2b", trim: "#fbbf24", accent: "#fb923c", sign: "#fef3c7" },
    { name: "COBERTURA SUPREMA", wall: "#1f102b", floor: "#4a2769", trim: "#facc15", accent: "#f472b6", sign: "#fae8ff" }
  ];

  // Carrega o personagem personalizado do policial (policia.jpeg)
  const copImg = new Image();
  let copImgReady = false;
  copImg.onload = () => {
    copImgReady = true;
  };
  copImg.src = "policia.jpeg";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudScore = document.getElementById("hud-score");
  const hudHigh = document.getElementById("hud-high");
  const hudLives = document.getElementById("hud-lives");
  const hudTime = document.getElementById("hud-time");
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

  function playTone(freq, duration, type = "square", volume = 0.06, slideTo = null) {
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

  const FLOOR_Y = [428, 336, 244, 152];
  const RADAR_TOP = 454;
  const RADAR_HEIGHT = 74;
  const WORLD_SCREENS = 3;
  const WORLD_WIDTH = canvas.width * WORLD_SCREENS;

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function getLevelConfig(lvl) {
    const rand = seededRandom(lvl * 7919 + 104729);
    const themeIdx = Math.floor((lvl - 1) / 10) % THEMES.length;
    const progress = (lvl - 1) / (TOTAL_LEVELS - 1);
    const escalatorsOnRightAtBase = lvl % 2 === 1;

    const obstaclePatterns = [
      { label: "BOLAS & RÁDIOS", allowBall: true, allowRadio: true, allowCart: false },
      { label: "CARRINHOS & BOLAS", allowBall: true, allowRadio: false, allowCart: true },
      { label: "RÁDIOS & CARRINHOS", allowBall: false, allowRadio: true, allowCart: true },
      { label: "CAOS COMPLETO", allowBall: true, allowRadio: true, allowCart: true }
    ];
    const pattern = obstaclePatterns[(lvl - 1 + Math.floor(rand() * 2)) % obstaclePatterns.length];
    const timeLimit = Math.max(32, Math.round(54 - progress * 16 + (rand() * 4 - 2)));

    // Blocos azuis clássicos por andar e por tela (inspirado no Keystone Kapers)
    const floorBlocks = [];
    for (let f = 0; f < FLOOR_Y.length; f++) {
      const blocksInFloor = [];
      for (let s = 0; s < WORLD_SCREENS; s++) {
        const screenLeft = s * canvas.width;
        const count = f === 1 ? 3 : 2;
        for (let b = 0; b < count; b++) {
          const slot = (b + 0.5) / count;
          const jitter = (rand() - 0.5) * 90;
          const bx = Math.max(
            screenLeft + 90,
            Math.min(screenLeft + canvas.width - 150, screenLeft + slot * canvas.width - 36 + jitter)
          );
          blocksInFloor.push({
            x: bx,
            y: FLOOR_Y[f] - 32,
            w: 72,
            h: 22
          });
        }
      }
      floorBlocks.push(blocksInFloor);
    }

    return {
      level: lvl,
      theme: THEMES[themeIdx],
      patternLabel: pattern.label,
      allowBall: pattern.allowBall,
      allowRadio: pattern.allowRadio,
      allowCart: pattern.allowCart,
      escalatorsOnRightAtBase,
      floorBlocks,
      elevatorX: canvas.width + canvas.width * 0.5 - 38,
      elevatorStartRatio: 0.15 + rand() * 0.7,
      elevatorStartDir: rand() < 0.5 ? -1 : 1,
      thiefStartFloor: 1 + ((lvl + Math.floor(rand() * 3)) % 3),
      thiefStartX: 380 + Math.floor(rand() * (WORLD_WIDTH - 760)),
      playerSpeed: 245 + progress * 75,
      thiefSpeed: 185 + progress * 85,
      obstacleInterval: Math.max(1.1, 2.5 - progress * 1.15),
      obstacleSpeed: 145 + progress * 120,
      elevatorSpeed: 76 + progress * 48,
      escalatorClimbSpeed: 92 + progress * 32,
      timeLimit
    };
  }

  let currentLevel = 1;
  let score = 0;
  let lives = INITIAL_LIVES;
  let timeLeft = 50;
  let hudSyncTimer = 0;
  let cameraX = 0;
  let currentScreenIdx = 1;
  let screenTransitionCooldown = 0;
  let gameState = "playing";
  let introBannerTimer = 1.15;
  let introBannerText = "";
  let levelCfg = getLevelConfig(1);

  const player = {
    x: canvas.width + 440,
    y: FLOOR_Y[0],
    vx: 0,
    vy: 0,
    w: 22,
    h: 52,
    normalH: 52,
    duckH: 30,
    grounded: true,
    onElevator: false,
    ducking: false,
    facing: -1,
    animTime: 0,
    invuln: 1.0,
    ridingEscalator: null,
    escalatorExitCooldown: 0
  };

  const thief = {
    x: 420,
    y: FLOOR_Y[1],
    floorIdx: 1,
    dir: 1,
    speed: 185,
    animTime: 0,
    turnCooldown: 0,
    escapeCooldown: 1.2,
    ridingEscalator: null
  };

  const elevator = {
    x: canvas.width + canvas.width * 0.5 - 38,
    w: 76,
    h: 10,
    y: FLOOR_Y[1],
    prevY: FLOOR_Y[1],
    dir: 1,
    doorOpenProgress: 0,
    doorTimer: 0,
    doorState: "closed"
  };

  let obstacles = [];
  let lootItems = [];
  let obstacleTimer = 1.0;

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
    hudLives.textContent = String(lives);
    hudTime.textContent = `${String(Math.max(0, Math.ceil(timeLeft))).padStart(2, "0")}S`;
    if (themeBanner) {
      themeBanner.textContent = `FASE ${currentLevel} • TELA ${currentScreenIdx + 1}/${WORLD_SCREENS} • ${levelCfg.theme.name}`;
    }
  }

  function getEscalatorSegment(floorIdx, screenIdx) {
    const screenLeft = screenIdx * canvas.width;
    const goesRight = levelCfg.escalatorsOnRightAtBase ? floorIdx % 2 === 0 : floorIdx % 2 === 1;
    const yBottom = FLOOR_Y[floorIdx];
    const yTop = FLOOR_Y[floorIdx + 1];
    const spanX = 128;

    if (goesRight) {
      const xStart = screenLeft + canvas.width - 250;
      const xEnd = xStart + spanX;
      return { floorIdx, screenIdx, goesRight: true, climbDir: 1, xStart, xEnd, yBottom, yTop };
    } else {
      const xStart = screenLeft + 250;
      const xEnd = xStart - spanX;
      return { floorIdx, screenIdx, goesRight: false, climbDir: -1, xStart, xEnd, yBottom, yTop };
    }
  }

  function getAllEscalators() {
    const list = [];
    for (let s = 0; s < WORLD_SCREENS; s++) {
      for (let f = 0; f < FLOOR_Y.length - 1; f++) {
        list.push(getEscalatorSegment(f, s));
      }
    }
    return list;
  }

  function setupLevel(lvl, resetRunStats = false) {
    currentLevel = Math.min(TOTAL_LEVELS, Math.max(1, lvl));
    levelCfg = getLevelConfig(currentLevel);
    if (resetRunStats) {
      score = 0;
      lives = INITIAL_LIVES;
    }

    timeLeft = levelCfg.timeLimit;
    hudSyncTimer = 0;
    player.x = canvas.width + 440;
    player.y = FLOOR_Y[0];
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.onElevator = false;
    player.ducking = false;
    player.h = player.normalH;
    player.facing = -1;
    player.invuln = 0.85;
    player.ridingEscalator = null;
    player.escalatorExitCooldown = 0;

    currentScreenIdx = Math.max(0, Math.min(WORLD_SCREENS - 1, Math.floor(player.x / canvas.width)));
    cameraX = currentScreenIdx * canvas.width;
    screenTransitionCooldown = 0;

    thief.floorIdx = levelCfg.thiefStartFloor;
    thief.x = levelCfg.thiefStartX;
    thief.y = FLOOR_Y[thief.floorIdx];
    thief.dir = currentLevel % 2 === 0 ? -1 : 1;
    thief.speed = Math.max(levelCfg.thiefSpeed, levelCfg.playerSpeed * 0.88);
    thief.animTime = 0;
    thief.turnCooldown = 0;
    thief.escapeCooldown = 1.2;
    thief.ridingEscalator = null;

    elevator.x = levelCfg.elevatorX;
    const span = FLOOR_Y[0] - FLOOR_Y[3];
    elevator.y = FLOOR_Y[3] + span * levelCfg.elevatorStartRatio;
    elevator.prevY = elevator.y;
    elevator.dir = levelCfg.elevatorStartDir;
    elevator.doorOpenProgress = 0;
    elevator.doorTimer = 0;
    elevator.doorState = "closed";

    obstacles = [];
    obstacleTimer = 1.0;

    lootItems = [];
    const rand = seededRandom(currentLevel * 31337 + 99);
    for (let f = 1; f < FLOOR_Y.length; f++) {
      for (let m = 0; m < 6; m++) {
        const baseX = 220 + m * ((WORLD_WIDTH - 440) / 5);
        const jitterX = (rand() - 0.5) * 90;
        lootItems.push({
          x: Math.max(120, Math.min(WORLD_WIDTH - 120, baseX + jitterX)),
          y: FLOOR_Y[f] - 14,
          w: 22,
          h: 15,
          collected: false
        });
      }
    }

    updateHud();
  }

  function startLevel(lvl, resetRunStats = false, customBanner = "") {
    setupLevel(lvl, resetRunStats);
    statusOverlay.classList.add("hidden");
    levelsOverlay.classList.add("hidden");
    gameState = "playing";
    introBannerText = customBanner;
    introBannerTimer = customBanner ? 1.35 : 1.1;
    playTone(440, 0.11, "square", 0.06, 660);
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
    const startX = fromLeft ? cameraX - 36 : cameraX + canvas.width + 36;

    if (startX < 40 || startX > WORLD_WIDTH - 40) return;

    const choices = [];
    if (levelCfg.allowBall) choices.push("ball");
    if (levelCfg.allowRadio) choices.push("radio");
    if (levelCfg.allowCart) choices.push("cart");
    const kind = choices[Math.floor(Math.random() * choices.length)] || "ball";
    const speed = Math.min(levelCfg.obstacleSpeed, 210);

    if (kind === "ball") {
      const ballKinds = ["basketball", "volleyball", "soccer"];
      const ballKind = ballKinds[Math.floor(Math.random() * ballKinds.length)];
      obstacles.push({
        type: "ball",
        ballKind,
        x: startX,
        y: yFloor - 14,
        r: 13,
        angle: 0,
        vx: (fromLeft ? 1 : -1) * speed,
        vy: -150,
        floorY: yFloor
      });
    } else if (kind === "radio") {
      obstacles.push({
        type: "radio",
        x: startX,
        y: yFloor - 18,
        w: 28,
        h: 18,
        vx: (fromLeft ? 1 : -1) * (speed * 0.9),
        vy: 0,
        floorY: yFloor
      });
    } else {
      obstacles.push({
        type: "cart",
        x: startX,
        y: yFloor - 26,
        w: 40,
        h: 26,
        vx: (fromLeft ? 1 : -1) * speed,
        vy: 0,
        floorY: yFloor
      });
    }
  }

  function findEscalatorToBoard(px, py, wantsDown = false) {
    const escalators = getAllEscalators();
    for (const esc of escalators) {
      if (!wantsDown && Math.abs(py - esc.yBottom) <= 16 && Math.abs(px - esc.xStart) <= 34) {
        return { esc, mode: "up" };
      }
      if (wantsDown && Math.abs(py - esc.yTop) <= 16 && Math.abs(px - esc.xEnd) <= 34) {
        return { esc, mode: "down" };
      }
    }
    return null;
  }

  function handleObstacleHit(reasonText) {
    if (player.invuln > 0 || gameState !== "playing") return;
    lives -= 1;
    updateHud();
    playTone(185, 0.24, "sawtooth", 0.08, 80);

    if (lives <= 0) {
      lives = INITIAL_LIVES;
      updateHud();
      gameState = "game_over";
      showOverlay(
        "VOCÊ FOI ATINGIDO!",
        `Você esgotou as 50 vidas na Fase ${currentLevel}. ${reasonText}`,
        `Tentar Fase ${currentLevel} Novamente`,
        "retry_level"
      );
    } else {
      startLevel(currentLevel, false, `ATINGIDO! FASE ${currentLevel} REINICIADA!`);
    }
  }

  function update(dt) {
    if (gameState !== "playing") {
      keys.jumpPressed = false;
      return;
    }

    if (introBannerTimer > 0) {
      introBannerTimer = Math.max(0, introBannerTimer - dt);
    }

    if (screenTransitionCooldown > 0) {
      screenTransitionCooldown = Math.max(0, screenTransitionCooldown - dt);
    }

    if (player.invuln > 0) {
      player.invuln = Math.max(0, player.invuln - dt);
    }

    if (player.escalatorExitCooldown > 0) {
      player.escalatorExitCooldown = Math.max(0, player.escalatorExitCooldown - dt);
    }

    timeLeft -= dt;
    hudSyncTimer += dt;
    if (hudSyncTimer >= 0.12) {
      hudSyncTimer = 0;
      updateHud();
    }

    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      lives = Math.max(1, lives - 1);
      updateHud();
      playTone(180, 0.26, "sawtooth", 0.08, 75);
      gameState = "game_over";
      showOverlay(
        "O TEMPO ACABOU! O LADRÃO FUGIU!",
        `Você não alcançou o ladrão a tempo na Fase ${currentLevel}. Tente novamente na mesma fase!`,
        `Tentar Fase ${currentLevel} Novamente`,
        "retry_level"
      );
      return;
    }

    const moveLeft = keys.left || touchState.left;
    const moveRight = keys.right || touchState.right;
    const wantsDuck = keys.down || touchState.down;

    let dirX = 0;
    if (moveLeft) dirX -= 1;
    if (moveRight) dirX += 1;

    if (dirX !== 0) {
      player.facing = dirX;
    }

    elevator.prevY = elevator.y;
    const nearFloor = FLOOR_Y.some((fy) => Math.abs(elevator.y - fy) < 5);

    if (elevator.doorState === "closed") {
      elevator.y += elevator.dir * levelCfg.elevatorSpeed * dt;
      if (elevator.y <= FLOOR_Y[3]) {
        elevator.y = FLOOR_Y[3];
        elevator.dir = 1;
        elevator.doorState = "opening";
        elevator.doorTimer = 0;
      } else if (elevator.y >= FLOOR_Y[0]) {
        elevator.y = FLOOR_Y[0];
        elevator.dir = -1;
        elevator.doorState = "opening";
        elevator.doorTimer = 0;
      } else if (nearFloor && Math.random() < dt * 1.1) {
        elevator.doorState = "opening";
        elevator.doorTimer = 0;
      }
    } else if (elevator.doorState === "opening") {
      elevator.doorOpenProgress = Math.min(1, elevator.doorOpenProgress + dt * 3.4);
      if (elevator.doorOpenProgress >= 1) {
        elevator.doorState = "open";
        elevator.doorTimer = 0.85;
      }
    } else if (elevator.doorState === "open") {
      elevator.doorTimer -= dt;
      if (elevator.doorTimer <= 0) {
        elevator.doorState = "closing";
      }
    } else if (elevator.doorState === "closing") {
      elevator.doorOpenProgress = Math.max(0, elevator.doorOpenProgress - dt * 3.4);
      if (elevator.doorOpenProgress <= 0) {
        elevator.doorState = "closed";
      }
    }

    const elevatorDeltaY = elevator.y - elevator.prevY;

    if (player.ridingEscalator) {
      player.onElevator = false;
      const { esc, mode } = player.ridingEscalator;
      player.ducking = false;
      player.h = player.normalH;
      player.grounded = true;
      player.vy = 0;

      const height = esc.yBottom - esc.yTop;
      const dxEsc = esc.xEnd - esc.xStart;
      const moveSign = mode === "up" ? esc.climbDir : -esc.climbDir;
      const speedFactor = dirX === moveSign ? 1.25 : dirX === -moveSign ? 0.5 : 1.0;
      player.x += moveSign * levelCfg.escalatorClimbSpeed * speedFactor * dt;

      const ratio = (player.x - esc.xStart) / dxEsc;
      if (ratio >= 1) {
        player.x = esc.xEnd + esc.climbDir * 14;
        player.y = esc.yTop;
        player.ridingEscalator = null;
        player.escalatorExitCooldown = 0.35;
      } else if (ratio <= 0) {
        player.x = esc.xStart - esc.climbDir * 14;
        player.y = esc.yBottom;
        player.ridingEscalator = null;
        player.escalatorExitCooldown = 0.35;
      } else {
        player.y = esc.yBottom - ratio * height;
      }

      player.animTime += dt * 10;
    } else {
      if (player.onElevator) {
        const onCabX = Math.abs(player.x - (elevator.x + elevator.w * 0.5)) <= elevator.w * 0.52;
        if (onCabX && !wantsDuck) {
          player.y += elevatorDeltaY;
          player.vy = 0;
          player.grounded = true;
        } else {
          player.onElevator = false;
        }
      }

      player.ducking = wantsDuck && player.grounded;
      player.h = player.ducking ? player.duckH : player.normalH;

      if (dirX !== 0) {
        player.vx = dirX * levelCfg.playerSpeed * (player.ducking ? 0.65 : 1.0);
        player.animTime += dt * 11;
      } else {
        player.vx = 0;
        player.animTime = 0;
      }

      if (keys.jumpPressed) {
        keys.jumpPressed = false;
        if (player.grounded) {
          player.vy = -425;
          player.grounded = false;
          player.onElevator = false;
          player.ducking = false;
          player.h = player.normalH;
          playTone(320, 0.11, "square", 0.06, 620);
        }
      }

      player.x += player.vx * dt;
      player.x = Math.max(40, Math.min(WORLD_WIDTH - 40, player.x));

      const prevY = player.y;
      if (!player.onElevator) {
        player.vy += 1140 * dt;
        player.y += player.vy * dt;
      }

      let landed = player.onElevator;

      // O policial nunca atravessa os pisos para baixo: só desce pelas escadas ou elevador
      if (!player.onElevator && player.vy >= 0) {
        const overElevator = Math.abs(player.x - (elevator.x + elevator.w * 0.5)) <= elevator.w * 0.52;
        if (overElevator && prevY <= elevator.prevY + 12 && player.y >= elevator.y - 2) {
          player.y = elevator.y;
          player.vy = 0;
          player.onElevator = true;
          landed = true;
        }

        if (!landed) {
          for (let i = 0; i < FLOOR_Y.length; i++) {
            const fy = FLOOR_Y[i];
            if (prevY <= fy + 8 && player.y >= fy) {
              player.y = fy;
              player.vy = 0;
              landed = true;
              break;
            }
          }
        }
      }

      if (player.y > FLOOR_Y[0]) {
        player.y = FLOOR_Y[0];
        player.vy = 0;
        player.onElevator = false;
        landed = true;
      }

      player.grounded = landed;

      if (player.grounded && !player.onElevator && player.escalatorExitCooldown <= 0) {
        const boardUp = findEscalatorToBoard(player.x, player.y, false);
        const boardDown = wantsDuck ? findEscalatorToBoard(player.x, player.y, true) : null;
        if (boardDown) {
          player.ridingEscalator = boardDown;
          player.ducking = false;
          player.h = player.normalH;
        } else if (boardUp && (dirX === boardUp.esc.climbDir || dirX === 0)) {
          player.ridingEscalator = boardUp;
        }
      }
    }

    // Troca de tela estilo clássico: quando passa da borda da tela atual, troca para a tela do lado
    const screenLeft = currentScreenIdx * canvas.width;
    const screenRight = screenLeft + canvas.width;

    if (screenTransitionCooldown <= 0) {
      if (player.x > screenRight - 14 && currentScreenIdx < WORLD_SCREENS - 1) {
        currentScreenIdx += 1;
        cameraX = currentScreenIdx * canvas.width;
        player.x = Math.max(player.x, cameraX + 24);
        screenTransitionCooldown = 0.25;
        playTone(587, 0.06, "square", 0.04, 740);
        updateHud();
      } else if (player.x < screenLeft + 14 && currentScreenIdx > 0) {
        currentScreenIdx -= 1;
        cameraX = currentScreenIdx * canvas.width;
        player.x = Math.min(player.x, cameraX + canvas.width - 24);
        screenTransitionCooldown = 0.25;
        playTone(587, 0.06, "square", 0.04, 494);
        updateHud();
      }
    }

    // --- LÓGICA JUSTA DO LADRÃO (APENAS ESCADAS, SEM TELEPORTE NAS BORDAS OU ELEVADOR) ---
    if (thief.turnCooldown > 0) thief.turnCooldown = Math.max(0, thief.turnCooldown - dt);
    if (thief.escapeCooldown > 0) thief.escapeCooldown = Math.max(0, thief.escapeCooldown - dt);

    const sameFloorAsPlayer = Math.abs(player.y - thief.y) < 22;
    const distToPlayer = Math.abs(player.x - thief.x);

    if (thief.ridingEscalator) {
      const { esc, mode } = thief.ridingEscalator;
      const height = esc.yBottom - esc.yTop;
      const dxEsc = esc.xEnd - esc.xStart;
      const moveSign = mode === "up" ? esc.climbDir : -esc.climbDir;

      thief.x += moveSign * (thief.speed * 0.85) * dt;
      const ratio = (thief.x - esc.xStart) / dxEsc;

      if (mode === "up" && ratio >= 1) {
        thief.x = esc.xEnd + esc.climbDir * 12;
        thief.y = esc.yTop;
        thief.floorIdx = Math.min(FLOOR_Y.length - 1, esc.floorIdx + 1);
        thief.dir = player.x > thief.x ? -1 : 1;
        thief.ridingEscalator = null;
        thief.escapeCooldown = 1.4;
      } else if (mode === "down" && ratio <= 0) {
        thief.x = esc.xStart - esc.climbDir * 12;
        thief.y = esc.yBottom;
        thief.floorIdx = Math.max(0, esc.floorIdx);
        thief.dir = player.x > thief.x ? -1 : 1;
        thief.ridingEscalator = null;
        thief.escapeCooldown = 1.4;
      } else {
        const clampedRatio = Math.max(0, Math.min(1, ratio));
        thief.y = esc.yBottom - clampedRatio * height;
      }
    } else {
      // Se o policial estiver no mesmo andar e perto, o ladrão tenta fugir na direção oposta
      if (sameFloorAsPlayer && distToPlayer < 220 && thief.turnCooldown <= 0) {
        if (thief.x < 120) {
          thief.dir = 1;
        } else if (thief.x > WORLD_WIDTH - 120) {
          thief.dir = -1;
        } else {
          thief.dir = player.x > thief.x ? -1 : 1;
        }
        thief.turnCooldown = 0.45;
      }

      // Verifica se o ladrão passa por uma escada para subir ou descer
      if (thief.escapeCooldown <= 0) {
        const allEscalators = getAllEscalators();
        for (const esc of allEscalators) {
          const onBottomFloor =
            Math.abs(thief.y - esc.yBottom) <= 8 && Math.abs(thief.x - esc.xStart) <= 26;
          const onTopFloor =
            Math.abs(thief.y - esc.yTop) <= 8 && Math.abs(thief.x - esc.xEnd) <= 26;

          if (onBottomFloor && Math.random() < dt * 4.5) {
            thief.ridingEscalator = { esc, mode: "up" };
            break;
          }
          if (onTopFloor && Math.random() < dt * 3.5) {
            thief.ridingEscalator = { esc, mode: "down" };
            thief.floorIdx = esc.floorIdx;
            break;
          }
        }
      }

      if (!thief.ridingEscalator) {
        const boost = sameFloorAsPlayer && distToPlayer < 190 ? 1.14 : 1.0;
        thief.x += thief.dir * thief.speed * boost * dt;

        // Ao chegar nas bordas do mundo, apenas vira — nunca muda de andar sozinho
        if (thief.x < 60) {
          thief.x = 60;
          thief.dir = 1;
        } else if (thief.x > WORLD_WIDTH - 60) {
          thief.x = WORLD_WIDTH - 60;
          thief.dir = -1;
        }

        thief.y = FLOOR_Y[thief.floorIdx];
      }
    }

    thief.animTime += dt * 10;

    const pTop = player.y - player.h;
    const tTop = thief.y - 42;
    if (Math.abs(player.x - thief.x) < 22 && player.y > tTop + 8 && pTop < thief.y - 6) {
      const timeBonus = Math.ceil(timeLeft) * 50;
      score += 500 * currentLevel + timeBonus;
      if (currentLevel >= unlockedLevel && currentLevel < TOTAL_LEVELS) {
        unlockedLevel = currentLevel + 1;
        try {
          localStorage.setItem(STORAGE_KEYS.unlocked, String(unlockedLevel));
        } catch (_) {}
      }
      updateHud();
      playTone(523, 0.11, "square", 0.07, 784);

      if (currentLevel >= TOTAL_LEVELS) {
        gameState = "victory_100";
        showOverlay(
          "PARABÉNS! 100 FASES CONCLUÍDAS!",
          `Você capturou o ladrão em todas as 100 fases com ${score} pontos!`,
          "Jogar Novamente (Fase 1)",
          "restart_all"
        );
      } else {
        gameState = "level_clear";
        showOverlay(
          `FASE ${currentLevel} CONCLUÍDA!`,
          `Ladrão capturado! Bônus de tempo e fase: +${500 * currentLevel + timeBonus} pontos.`,
          `Ir para Fase ${currentLevel + 1}`,
          "next_level"
        );
      }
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
        ob.angle += (ob.vx * dt) / ob.r;
        ob.vy += 620 * dt;
        ob.y += ob.vy * dt;
        if (ob.y >= ob.floorY - ob.r) {
          ob.y = ob.floorY - ob.r;
          ob.vy = -205;
        }
      }

      const onScreen = ob.x > cameraX + 12 && ob.x < cameraX + canvas.width - 12;
      let hit = false;
      if (onScreen && player.invuln <= 0) {
        if (ob.type === "ball") {
          const closestX = Math.max(player.x - player.w / 2, Math.min(ob.x, player.x + player.w / 2));
          const closestY = Math.max(pTop, Math.min(ob.y, player.y));
          hit = (ob.x - closestX) ** 2 + (ob.y - closestY) ** 2 < (ob.r - 2) ** 2;
        } else {
          const obLeft = ob.x - ob.w / 2 + 4;
          const obRight = ob.x + ob.w / 2 - 4;
          const obTop = ob.y + 3;
          const obBottom = ob.y + ob.h;
          hit =
            player.x + player.w / 2 - 4 > obLeft &&
            player.x - player.w / 2 + 4 < obRight &&
            player.y > obTop &&
            pTop < obBottom - 3;
        }
      }

      if (hit) {
        obstacles.splice(i, 1);
        handleObstacleHit("Desvie ou pule sobre as bolas e carrinhos!");
        return;
      }

      if (ob.x < cameraX - 160 || ob.x > cameraX + canvas.width + 160) {
        obstacles.splice(i, 1);
      }
    }

    for (const item of lootItems) {
      if (item.collected) continue;
      const midPlayerY = player.y - player.h * 0.5;
      if (Math.abs(player.x - item.x) < 22 && Math.abs(midPlayerY - item.y) < 20) {
        item.collected = true;
        score += 100 * Math.max(1, Math.ceil(currentLevel / 10));
        updateHud();
        playTone(760, 0.07, "triangle", 0.05, 1020);
      }
    }
  }

  function drawBounceTrail(x, floorY, dir) {
    ctx.save();
    ctx.strokeStyle = "rgba(254, 240, 138, 0.68)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - dir * 22, floorY - 12);
    ctx.quadraticCurveTo(x - dir * 9, floorY - 3, x, floorY - 1);
    ctx.quadraticCurveTo(x + dir * 10, floorY - 4, x + dir * 20, floorY - 14);
    ctx.stroke();
    ctx.restore();
  }

  function drawBall(x, y, r, angle, kind, floorY, vx) {
    drawBounceTrail(x, floorY, vx >= 0 ? 1 : -1);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    if (kind === "basketball") {
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#1f1209";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-r * 0.65, 0, r * 0.72, -0.85, 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.65, 0, r * 0.72, Math.PI - 0.85, Math.PI + 0.85);
      ctx.stroke();
    } else if (kind === "volleyball") {
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#2563eb";
      ctx.beginPath();
      ctx.arc(0, 0, r, -0.35, 0.85);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(0, 0, r, 2.1, 3.25);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.quadraticCurveTo(0, -r * 0.4, r, 0);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
        const px = Math.cos(a) * (r * 0.38);
        const py = Math.sin(a) * (r * 0.38);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      for (let k = 0; k < 5; k++) {
        const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (r * 0.88), Math.sin(a) * (r * 0.88), r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-angle);
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.32, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawShoppingCart(x, y, w, h, dir) {
    ctx.save();
    ctx.translate(x, y);
    if (dir < 0) ctx.scale(-1, 1);

    const left = -w / 2;
    const bottom = h;

    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(left + 4, bottom - 6);
    ctx.lineTo(left + w - 4, bottom - 6);
    ctx.stroke();

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(left + 6, bottom - 6);
    ctx.lineTo(left + 2, 4);
    ctx.lineTo(left - 2, 2);
    ctx.stroke();

    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(left - 3, 2);
    ctx.lineTo(left + 5, 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(203, 213, 225, 0.25)";
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(left + 5, 5);
    ctx.lineTo(left + w - 2, 7);
    ctx.lineTo(left + w - 6, bottom - 8);
    ctx.lineTo(left + 8, bottom - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(226, 232, 240, 0.78)";
    ctx.lineWidth = 1;
    for (let gx = left + 11; gx < left + w - 6; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, 6);
      ctx.lineTo(gx, bottom - 8);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(left + 6, 11);
    ctx.lineTo(left + w - 4, 12);
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(left + 10, bottom - 3, 3.6, 0, Math.PI * 2);
    ctx.arc(left + w - 9, bottom - 3, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawBriefcase(ix, iy, w, h, pulse) {
    ctx.save();
    ctx.translate(ix, iy);

    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, h * 0.5 + 2, w * 0.52, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#5c3a21";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -h * 0.5, 5, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = "#8b5a2b";
    ctx.strokeStyle = "#3e2723";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#6d4420";
    ctx.fillRect(-w * 0.5 + 1, -1.5, w - 2, 3);

    ctx.fillStyle = "#facc15";
    ctx.fillRect(-5, -2.5, 2.5, 5);
    ctx.fillRect(2.5, -2.5, 2.5, 5);

    const starScale = 0.75 + Math.sin(pulse * 5) * 0.25;
    ctx.save();
    ctx.translate(w * 0.5 + 3, -h * 0.5 - 2);
    ctx.scale(starScale, starScale);
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(1.5, -1.5);
    ctx.lineTo(5, 0);
    ctx.lineTo(1.5, 1.5);
    ctx.lineTo(0, 5);
    ctx.lineTo(-1.5, 1.5);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-1.5, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawCopCharacter(screenX, y, h, facing, animTime, isDucking) {
    if (copImgReady) {
      ctx.save();
      ctx.translate(screenX, y);
      const bob = Math.abs(Math.sin(animTime)) * (isDucking ? 1.5 : 3.2);
      const drawH = isDucking ? 42 : 64;
      const ratio = (copImg.naturalWidth / (copImg.naturalHeight || 1)) * 0.82;
      const drawW = drawH * ratio;

      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      ctx.beginPath();
      ctx.ellipse(0, 1, drawW * 0.38, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.scale(facing, 1);
      ctx.drawImage(copImg, -drawW / 2, -drawH - bob, drawW, drawH);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(screenX, y);
    const swing = Math.sin(animTime) * (isDucking ? 3.5 : 8);
    const bodyOffsetY = isDucking ? 8 : -Math.abs(Math.cos(animTime)) * 2.5;

    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 1, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-3, -16 + bodyOffsetY);
    ctx.lineTo(-4 + swing, -6);
    ctx.moveTo(3, -16 + bodyOffsetY);
    ctx.lineTo(4 - swing, -6);
    ctx.stroke();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-4 + swing, -6);
    ctx.lineTo(-2 + swing * 1.15, 0);
    ctx.moveTo(4 - swing, -6);
    ctx.lineTo(6 - swing * 1.15, 0);
    ctx.stroke();

    ctx.strokeStyle = "#f1c29b";
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-facing * 2.5, -31 + bodyOffsetY);
    ctx.lineTo(-facing * (5.5 - swing * 0.7), -21 + bodyOffsetY);
    ctx.stroke();

    const torsoY = -34 + bodyOffsetY;
    ctx.fillStyle = "#1e3a5f";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-7, torsoY, 14, 19, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(-7.5, torsoY + 1, 15, 14, 3.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(facing * 3, torsoY + 5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#090d16";
    ctx.fillRect(-7, torsoY + 15, 14, 4);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(-2, torsoY + 15, 4, 4);

    ctx.strokeStyle = "#f1c29b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(facing * 2.5, -31 + bodyOffsetY);
    ctx.lineTo(facing * (7 + swing * 0.7), -22 + bodyOffsetY);
    ctx.stroke();

    const headY = -43 + bodyOffsetY;
    ctx.fillStyle = "#f1c29b";
    ctx.strokeStyle = "#3b2314";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, headY, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#2b1d14";
    ctx.beginPath();
    ctx.arc(0, headY - 2, 9.1, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();

    ctx.fillStyle = "#2b1d14";
    ctx.beginPath();
    ctx.arc(facing * 1.5, headY + 2, 6.8, 0.15, Math.PI * 0.85);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(facing * 4.2, headY - 1, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(facing * 4.9, headY - 1, 1.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawThiefCharacter(screenX, y, animTime, facing) {
    ctx.save();
    ctx.translate(screenX, y);

    const swing = Math.sin(animTime) * 7.5;
    const bounce = Math.abs(Math.cos(animTime)) * 2.5;

    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 1, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    const bagX = -facing * 13;
    const bagY = -17 - bounce + Math.sin(animTime * 0.8) * 1.5;
    ctx.fillStyle = "#deb887";
    ctx.strokeStyle = "#5c3c1e";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(bagX, bagY, 8.5, 9.5, -facing * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#c89d66";
    ctx.beginPath();
    ctx.moveTo(bagX - 4, bagY - 8);
    ctx.lineTo(bagX + 4, bagY - 8);
    ctx.lineTo(bagX + 6, bagY - 12);
    ctx.lineTo(bagX - 6, bagY - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#b91c1c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bagX - 4, bagY - 8);
    ctx.lineTo(bagX + 4, bagY - 8);
    ctx.stroke();

    ctx.lineCap = "round";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-3, -15 - bounce);
    ctx.lineTo(-4 + swing, -5);
    ctx.moveTo(3, -15 - bounce);
    ctx.lineTo(4 - swing, -5);
    ctx.stroke();

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-4 + swing, -5);
    ctx.lineTo(-2 + swing * 1.15, 0);
    ctx.moveTo(4 - swing, -5);
    ctx.lineTo(6 - swing * 1.15, 0);
    ctx.stroke();

    ctx.strokeStyle = "#ffcdb2";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-facing * 2, -29 - bounce);
    ctx.lineTo(-facing * (7 - swing * 0.65), -20 - bounce);
    ctx.stroke();

    const torsoY = -32 - bounce;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-9.5, torsoY, 19, 18, 5);
    ctx.clip();

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-10, torsoY, 20, 18);

    ctx.fillStyle = "#b91c4e";
    for (let sy = torsoY; sy < torsoY + 18; sy += 6) {
      ctx.fillRect(-10, sy, 20, 3);
    }
    ctx.restore();

    ctx.strokeStyle = "#4c1d2c";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-9.5, torsoY, 19, 18, 5);
    ctx.stroke();

    ctx.strokeStyle = "#ffcdb2";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(facing * 3, -29 - bounce);
    ctx.lineTo(facing * (8 + swing * 0.65), -21 - bounce);
    ctx.stroke();

    const headY = -41 - bounce;
    ctx.fillStyle = "#ffcdb2";
    ctx.strokeStyle = "#4a2e1b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, headY, 9.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#291d18";
    ctx.beginPath();
    ctx.arc(0, headY - 2, 9.5, Math.PI * 0.9, Math.PI * 2.05);
    ctx.fill();

    ctx.fillStyle = "#18181b";
    ctx.beginPath();
    ctx.roundRect(-9.5, headY - 3.5, 19, 6.2, 2.5);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-3.5 + facing * 1.5, headY - 0.5, 2.4, 0, Math.PI * 2);
    ctx.arc(3.5 + facing * 1.5, headY - 0.5, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#09090b";
    ctx.beginPath();
    ctx.arc(-3.5 + facing * 2.2, headY - 0.5, 1.15, 0, Math.PI * 2);
    ctx.arc(3.5 + facing * 2.2, headY - 0.5, 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawCharacter(screenX, y, h, facing, animTime, role, isDucking) {
    if (role === "cop") {
      drawCopCharacter(screenX, y, h, facing, animTime, isDucking);
    } else {
      drawThiefCharacter(screenX, y, animTime, facing);
    }
  }

  function drawMallBackground(t) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, RADAR_TOP);
    bgGrad.addColorStop(0, t.wall);
    bgGrad.addColorStop(0.55, "#1f2d42");
    bgGrad.addColorStop(1, "#0b1322");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, RADAR_TOP);

    // Faixa superior estilo clássico
    ctx.fillStyle = "#475569";
    ctx.fillRect(0, 0, canvas.width, 34);
    const rainbow = ["#38bdf8", "#a855f7", "#ef4444", "#f59e0b", "#22c55e"];
    for (let r = 0; r < rainbow.length; r++) {
      ctx.fillStyle = rainbow[r];
      ctx.fillRect(0, 22 + r * 2.5, canvas.width, 2.5);
    }

    const storeColors = [
      ["#38bdf8", "#cbd5e1"],
      ["#f59e0b", "#e2e8f0"],
      ["#ec4899", "#cbd5e1"],
      ["#34d399", "#e2e8f0"],
      ["#a78bfa", "#cbd5e1"]
    ];

    for (let floor = 0; floor < FLOOR_Y.length; floor++) {
      const fy = FLOOR_Y[floor];
      const topY = floor === 0 ? 36 : FLOOR_Y[floor - 1] + 9;
      const bandH = Math.max(24, fy - topY);

      const bayW = 148;
      const startBay = Math.floor(cameraX / bayW) * bayW;

      for (let bx = startBay; bx < cameraX + canvas.width + bayW; bx += bayW) {
        const sx = bx - cameraX;
        const idx = Math.abs(Math.floor(bx / bayW) + floor) % storeColors.length;
        const [bannerCol, glassCol] = storeColors[idx];

        ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
        ctx.fillRect(sx + 6, topY + 6, bayW - 14, bandH - 8);

        ctx.fillStyle = bannerCol;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(sx + 10, topY + 10, bayW - 22, 7);
        ctx.globalAlpha = 1;

        ctx.fillStyle = "rgba(186, 230, 253, 0.08)";
        ctx.fillRect(sx + 14, topY + 21, bayW - 30, Math.max(10, bandH - 36));

        ctx.strokeStyle = glassCol;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx + 14, topY + 21, bayW - 30, Math.max(10, bandH - 36));
        ctx.beginPath();
        ctx.moveTo(sx + bayW * 0.5, topY + 21);
        ctx.lineTo(sx + bayW * 0.5, fy - 12);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Blocos azuis clássicos do andar
      const blocks = (levelCfg.floorBlocks && levelCfg.floorBlocks[floor]) || [];
      for (const blk of blocks) {
        const bx = blk.x - cameraX;
        if (bx + blk.w < -20 || bx > canvas.width + 20) continue;
        ctx.fillStyle = "#2563eb";
        ctx.fillRect(bx, blk.y, blk.w, blk.h);
        ctx.fillStyle = "#60a5fa";
        ctx.fillRect(bx, blk.y, blk.w, 4);
        ctx.strokeStyle = "#1e3a8a";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, blk.y, blk.w, blk.h);
      }

      ctx.strokeStyle = "rgba(226, 232, 240, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, fy - 11);
      ctx.lineTo(canvas.width, fy - 11);
      ctx.stroke();
    }
  }

  function drawRadar() {
    ctx.save();
    ctx.fillStyle = "#060c18";
    ctx.fillRect(0, RADAR_TOP - 6, canvas.width, RADAR_HEIGHT + 12);

    const rx = 190;
    const ry = RADAR_TOP;
    const rw = canvas.width - 380;
    const rh = RADAR_HEIGHT;

    ctx.fillStyle = "rgba(11, 27, 51, 0.94)";
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 10);
    ctx.fill();

    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 10);
    ctx.stroke();
    ctx.shadowBlur = 0;

    const spanY = FLOOR_Y[0] - FLOOR_Y[3];
    const mapX = (wx) => rx + 10 + (wx / WORLD_WIDTH) * (rw - 20);
    const mapY = (wy) => ry + 12 + ((wy - FLOOR_Y[3]) / spanY) * (rh - 24);

    for (let i = 0; i < FLOOR_Y.length; i++) {
      const fyRadar = mapY(FLOOR_Y[i]);
      ctx.strokeStyle = "rgba(125, 211, 252, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx + 10, fyRadar);
      ctx.lineTo(rx + rw - 10, fyRadar);
      ctx.stroke();
    }

    const elevRadarX = mapX(elevator.x + elevator.w * 0.5);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    ctx.strokeRect(elevRadarX - 8, ry + 6, 16, rh - 12);

    const viewLeft = mapX(cameraX);
    const viewWidth = (canvas.width / WORLD_WIDTH) * (rw - 20);
    ctx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(viewLeft, ry + 5, viewWidth, rh - 10);

    ctx.fillStyle = "#facc15";
    for (const item of lootItems) {
      if (item.collected) continue;
      ctx.fillRect(mapX(item.x) - 2, mapY(item.y) - 2, 4, 4);
    }

    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(elevRadarX - 5, mapY(elevator.y) - 4, 10, 8);

    ctx.fillStyle = "#38bdf8";
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mapX(player.x), mapY(player.y - 10), 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ff006e";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(mapX(thief.x), mapY(thief.y - 10), 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawQuickBanner() {
    if (introBannerTimer <= 0) return;
    const alpha = Math.min(1, introBannerTimer / 0.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(7, 13, 25, 0.88)";
    ctx.beginPath();
    ctx.roundRect(canvas.width * 0.5 - 230, 40, 460, 44, 12);
    ctx.fill();
    ctx.strokeStyle = introBannerText ? "#ff006e" : levelCfg.theme.trim;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#facc15";
    ctx.font = "900 17px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      introBannerText || `FASE ${currentLevel} • TELA ${currentScreenIdx + 1}/${WORLD_SCREENS} • PEGUE O LADRÃO!`,
      canvas.width * 0.5,
      68
    );
    ctx.restore();
  }

  function drawScene() {
    const t = levelCfg.theme;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawMallBackground(t);

    const elevScreenX = elevator.x - cameraX;
    if (elevScreenX > -120 && elevScreenX < canvas.width + 120) {
      const shaftTop = FLOOR_Y[3] - 54;
      const shaftHeight = FLOOR_Y[0] - shaftTop + 8;
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(elevScreenX, shaftTop, elevator.w, shaftHeight);

      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 3;
      ctx.strokeRect(elevScreenX, shaftTop, elevator.w, shaftHeight);

      ctx.strokeStyle = "rgba(203, 213, 225, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(elevScreenX + 12, shaftTop);
      ctx.lineTo(elevScreenX + 12, shaftTop + shaftHeight);
      ctx.moveTo(elevScreenX + elevator.w - 12, shaftTop);
      ctx.lineTo(elevScreenX + elevator.w - 12, shaftTop + shaftHeight);
      ctx.stroke();

      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(elevScreenX + elevator.w * 0.5, shaftTop);
      ctx.lineTo(elevScreenX + elevator.w * 0.5, elevator.y - 46);
      ctx.stroke();

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "900 16px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("▲", elevScreenX + elevator.w * 0.5, FLOOR_Y[3] - 24);
      ctx.fillText("▼", elevScreenX + elevator.w * 0.5, FLOOR_Y[3] - 4);
      ctx.restore();
    }

    for (let i = 0; i < FLOOR_Y.length; i++) {
      const fy = FLOOR_Y[i];
      ctx.fillStyle = t.floor;
      ctx.fillRect(0, fy, canvas.width, 9);
      ctx.fillStyle = t.trim;
      ctx.fillRect(0, fy, canvas.width, 2.5);
    }

    const escalators = getAllEscalators();
    const stepPhase = (performance.now() * 0.022) % 14;
    for (const esc of escalators) {
      const x1 = esc.xStart - cameraX;
      const x2 = esc.xEnd - cameraX;
      if (Math.max(x1, x2) < -80 || Math.min(x1, x2) > canvas.width + 80) continue;

      ctx.save();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, esc.yBottom - 4);
      ctx.lineTo(x2, esc.yTop - 4);
      ctx.stroke();

      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x1, esc.yBottom - 12);
      ctx.lineTo(x2, esc.yTop - 12);
      ctx.stroke();

      ctx.strokeStyle = t.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, esc.yBottom);
      ctx.lineTo(x2, esc.yTop);
      ctx.stroke();

      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 2.2;
      const totalSteps = 8;
      for (let st = 0; st < totalSteps; st++) {
        const frac = ((st + stepPhase / 14) % totalSteps) / totalSteps;
        const sx = x1 + (x2 - x1) * frac;
        const sy = esc.yBottom - 6 + (esc.yTop - esc.yBottom) * frac;
        ctx.beginPath();
        ctx.moveTo(sx - 7, sy);
        ctx.lineTo(sx + 7, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (elevScreenX > -120 && elevScreenX < canvas.width + 120) {
      const cabTop = elevator.y - 46;
      const cabH = 46;
      const centerX = elevScreenX + elevator.w * 0.5;
      const halfDoor = (elevator.w * 0.5 - 5) * (1 - elevator.doorOpenProgress);

      ctx.save();
      ctx.fillStyle = "rgba(226, 232, 240, 0.2)";
      ctx.fillRect(elevScreenX + 3, cabTop, elevator.w - 6, cabH);

      ctx.fillStyle = "#0f172a";
      ctx.fillRect(elevScreenX + 12, cabTop - 9, elevator.w - 24, 7);
      ctx.fillStyle = player.onElevator ? "#facc15" : "#4ade80";
      ctx.fillRect(elevScreenX + 15, cabTop - 7.5, elevator.w - 30, 4);

      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.2;
      ctx.fillRect(centerX - halfDoor, cabTop + 2, halfDoor, cabH - 4);
      ctx.strokeRect(centerX - halfDoor, cabTop + 2, halfDoor, cabH - 4);
      ctx.fillRect(centerX, cabTop + 2, halfDoor, cabH - 4);
      ctx.strokeRect(centerX, cabTop + 2, halfDoor, cabH - 4);

      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(elevScreenX + elevator.w + 2, cabTop + 14, 5, 12);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(elevScreenX + elevator.w + 3, cabTop + 16, 3, 3);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(elevScreenX + elevator.w + 3, cabTop + 21, 3, 3);

      ctx.fillStyle = "#64748b";
      ctx.fillRect(elevScreenX - 2, elevator.y - 2, elevator.w + 4, 8);
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(elevScreenX - 2, elevator.y - 2, elevator.w + 4, 8);
      ctx.restore();
    }

    const pulseTime = performance.now() * 0.001;
    for (const item of lootItems) {
      if (item.collected) continue;
      const ix = item.x - cameraX;
      if (ix < -40 || ix > canvas.width + 40) continue;
      drawBriefcase(ix, item.y, item.w, item.h, pulseTime);
    }

    for (const ob of obstacles) {
      const ox = ob.x - cameraX;
      if (ox < -60 || ox > canvas.width + 60) continue;

      if (ob.type === "ball") {
        drawBall(ox, ob.y, ob.r, ob.angle || 0, ob.ballKind || "soccer", ob.floorY, ob.vx);
      } else if (ob.type === "radio") {
        ctx.save();
        ctx.fillStyle = "#c084fc";
        ctx.fillRect(ox - ob.w / 2, ob.y, ob.w, ob.h);
        ctx.strokeStyle = "#f3e8ff";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ox - ob.w / 2, ob.y, ob.w, ob.h);
        ctx.restore();
      } else if (ob.type === "cart") {
        drawShoppingCart(ox, ob.y, ob.w, ob.h, ob.vx >= 0 ? 1 : -1);
      }
    }

    drawCharacter(thief.x - cameraX, thief.y, 42, thief.dir, thief.animTime, "thief", false);

    if (player.invuln <= 0 || Math.floor(player.invuln * 16) % 2 === 0) {
      drawCharacter(
        player.x - cameraX,
        player.y,
        player.h,
        player.facing,
        player.animTime,
        "cop",
        player.ducking
      );
    }

    drawRadar();
    drawQuickBanner();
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
        startLevel(i, false);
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
    btnSound.textContent = soundEnabled ? "Som: ON" : "Som: OFF";
  });

  btnNextAction.addEventListener("click", () => {
    const act = btnNextAction.dataset.action;
    if (act === "next_level") {
      startLevel(currentLevel + 1, false);
    } else if (act === "retry_level") {
      startLevel(currentLevel, false);
    } else {
      startLevel(1, true);
    }
  });

  btnRestart.addEventListener("click", () => {
    startLevel(currentLevel, false);
  });

  let lastTime = performance.now();
  function loop(now) {
    try {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      update(dt);
      drawScene();
    } catch (_) {}
    requestAnimationFrame(loop);
  }

  setupLevel(1, true);
  requestAnimationFrame(loop);
})();