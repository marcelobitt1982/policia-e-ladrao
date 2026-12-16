// ... existing code ...
  // Ladrão que foge pelos andares e usa escadas/elevador para escapar até o tempo acabar
  const thief = {
    x: 420,
    y: FLOOR_Y[1],
    floorIdx: 1,
    dir: 1,
    speed: 175,
    animTime: 0,
    turnCooldown: 0,
    escapeCooldown: 0,
    ridingEscalator: null
  };

  const elevator = {
    x: 454,
    w: 52,
    h: 10,
    y: FLOOR_Y[1],
    dir: 1,
    doorOpenProgress: 0,
    doorTimer: 0,
    doorState: "closed" // "closed" | "opening" | "open" | "closing"
  };

  let obstacles = [];
// ... existing code ...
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
    elevator.dir = levelCfg.elevatorStartDir;
    elevator.doorOpenProgress = 0;
    elevator.doorTimer = 0;
    elevator.doorState = "closed";

    obstacles = [];
// ... existing code ...
    // Se o tempo acabar, o ladrão escapou: perde vida e permanece na mesma fase
    if (timeLeft <= 0) {
      lives = Math.max(1, lives - 1);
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
// ... existing code ...
    // Elevador central com ciclo de portas abrindo e fechando nos andares
    const nearFloor = FLOOR_Y.some((fy) => Math.abs(elevator.y - fy) < 6);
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
      } else if (nearFloor && Math.random() < dt * 1.4) {
        elevator.doorState = "opening";
        elevator.doorTimer = 0;
      }
    } else if (elevator.doorState === "opening") {
      elevator.doorOpenProgress = Math.min(1, elevator.doorOpenProgress + dt * 3.2);
      if (elevator.doorOpenProgress >= 1) {
        elevator.doorState = "open";
        elevator.doorTimer = 0.75;
      }
    } else if (elevator.doorState === "open") {
      elevator.doorTimer -= dt;
      if (elevator.doorTimer <= 0) {
        elevator.doorState = "closing";
      }
    } else if (elevator.doorState === "closing") {
      elevator.doorOpenProgress = Math.max(0, elevator.doorOpenProgress - dt * 3.2);
      if (elevator.doorOpenProgress <= 0) {
        elevator.doorState = "closed";
      }
    }
// ... existing code ...
    // Ladrão inteligente: foge para longe do policial, usa escadas e troca de andar para escapar
    if (thief.turnCooldown > 0) {
      thief.turnCooldown = Math.max(0, thief.turnCooldown - dt);
    }
    if (thief.escapeCooldown > 0) {
      thief.escapeCooldown = Math.max(0, thief.escapeCooldown - dt);
    }

    const sameFloorAsPlayer = Math.abs(player.y - thief.y) < 22;
    const distToPlayer = Math.abs(player.x - thief.x);

    if (thief.ridingEscalator) {
      const esc = thief.ridingEscalator;
      const height = esc.yBottom - esc.yTop;
      const dxEsc = esc.xEnd - esc.xStart;
      thief.x += esc.climbDir * (thief.speed * 0.85) * dt;
      const ratio = (thief.x - esc.xStart) / dxEsc;
      if (ratio >= 1) {
        thief.x = esc.xEnd + esc.climbDir * 12;
        thief.y = esc.yTop;
        thief.floorIdx = Math.min(FLOOR_Y.length - 1, esc.floorIdx + 1);
        thief.dir = player.x > thief.x ? -1 : 1;
        thief.ridingEscalator = null;
        thief.escapeCooldown = 1.6;
      } else {
        thief.y = esc.yBottom - Math.max(0, ratio) * height;
      }
    } else {
      // Quando o policial se aproxima, tenta fugir no sentido oposto ou buscar escada/andar
      if (sameFloorAsPlayer && distToPlayer < 220 && thief.turnCooldown <= 0) {
        if (thief.x < 140) {
          thief.dir = 1;
        } else if (thief.x > WORLD_WIDTH - 140) {
          thief.dir = -1;
        } else {
          thief.dir = player.x > thief.x ? -1 : 1;
        }
        thief.turnCooldown = 0.45;
      }

      // Tenta embarcar em escada próxima para mudar de andar e despistar o policial
      if (thief.escapeCooldown <= 0 && (sameFloorAsPlayer || Math.random() < dt * 0.6)) {
        const screenIdx = Math.max(0, Math.min(WORLD_SCREENS - 1, Math.floor(thief.x / canvas.width)));
        if (thief.floorIdx < FLOOR_Y.length - 1) {
          const upEsc = getEscalatorSegment(thief.floorIdx, screenIdx);
          if (Math.abs(thief.x - upEsc.xStart) < 34 && Math.abs(thief.y - upEsc.yBottom) < 8) {
            thief.ridingEscalator = upEsc;
          }
        }
      }

      if (!thief.ridingEscalator) {
        const boost = sameFloorAsPlayer && distToPlayer < 190 ? 1.14 : 1.0;
        thief.x += thief.dir * thief.speed * boost * dt;

        if (thief.x < 95) {
          thief.x = 95;
          thief.dir = 1;
          if (thief.escapeCooldown <= 0) {
            thief.floorIdx = (thief.floorIdx + 1) % FLOOR_Y.length;
            thief.escapeCooldown = 1.2;
          }
        } else if (thief.x > WORLD_WIDTH - 95) {
          thief.x = WORLD_WIDTH - 95;
          thief.dir = -1;
          if (thief.escapeCooldown <= 0) {
            thief.floorIdx = (thief.floorIdx + FLOOR_Y.length - 1) % FLOOR_Y.length;
            thief.escapeCooldown = 1.2;
          }
        }

        // Também pode pegar carona no elevador central quando as portas estão abertas
        if (
          elevator.doorOpenProgress > 0.55 &&
          Math.abs(thief.x - (elevator.x + elevator.w * 0.5)) < 26 &&
          Math.abs(thief.y - elevator.y) < 14 &&
          thief.escapeCooldown <= 0
        ) {
          thief.y = elevator.y;
          const nextFloor = Math.max(0, Math.min(FLOOR_Y.length - 1, thief.floorIdx + elevator.dir));
          if (nextFloor !== thief.floorIdx) {
            thief.floorIdx = nextFloor;
            thief.escapeCooldown = 1.5;
          }
        } else {
          thief.y = FLOOR_Y[thief.floorIdx];
        }
      }
    }

    thief.animTime += dt * 10;
// ... existing code ...
    // Elevador com portas deslizantes que abrem e fecham
    const centerX = elevator.x + elevator.w * 0.5;
    const halfDoor = (elevator.w * 0.5 - 3) * (1 - elevator.doorOpenProgress);
    ctx.fillStyle = "rgba(0, 245, 212, 0.16)";
    ctx.fillRect(elevator.x + 2, elevator.y - 26, elevator.w - 4, 24);
    ctx.fillStyle = t.accent;
    ctx.fillRect(elevator.x, elevator.y - 4, elevator.w, 8);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(centerX - halfDoor, elevator.y - 26, halfDoor, 22);
    ctx.fillRect(centerX, elevator.y - 26, halfDoor, 22);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(elevator.x, elevator.y - 4, elevator.w, 8);
// ... existing code ...