// ... existing code ...
      function spawnObstacle() {
        const floorIdx = Math.floor(Math.random() * 3) + 1;
        const yFloor = FLOOR_Y[floorIdx];
        const screenIdx = Math.max(0, Math.min(WORLD_SCREENS - 1, Math.floor(player.x / canvas.width)));
        const screenLeft = screenIdx * canvas.width;
        const fromLeft = Math.random() < 0.5;
        // Nasce fora da borda visível da tela para entrar suavemente sem "pipocar" na tela
        const startX = fromLeft ? screenLeft - 36 : screenLeft + canvas.width + 36;

        const choices = [];
        if (levelCfg.allowBall) choices.push("ball");
        if (levelCfg.allowRadio) choices.push("radio");
        if (levelCfg.allowCart) choices.push("cart");
        const kind = choices[Math.floor(Math.random() * choices.length)] || "ball";
        const speed = Math.min(levelCfg.obstacleSpeed, 215);

        if (kind === "ball") {
          obstacles.push({
            type: "ball",
            x: startX,
            y: yFloor - 13,
            r: 12,
            vx: (fromLeft ? 1 : -1) * speed,
            vy: -135,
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
            y: yFloor - 20,
            w: 32,
            h: 20,
            vx: (fromLeft ? 1 : -1) * speed,
            vy: 0,
            floorY: yFloor
          });
        }
      }

      function findEscalatorToBoard(px, py, wantsDown = false) {
        const escalators = getAllEscalators();
        for (const esc of escalators) {
          // Subir pela base da escada com tolerância ampla
          if (!wantsDown && Math.abs(py - esc.yBottom) <= 16 && Math.abs(px - esc.xStart) <= 34) {
            return { esc, mode: "up" };
          }
          // Descer pelo topo da escada ao segurar para baixo ou encostar no topo
          if (wantsDown && Math.abs(py - esc.yTop) <= 16 && Math.abs(px - esc.xEnd) <= 34) {
            return { esc, mode: "down" };
          }
        }
        return null;
      }

      function handleObstacleHit(reasonText) {
// ... existing code ...
        if (player.ridingEscalator) {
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
              player.vy = -420;
              player.grounded = false;
              player.ducking = false;
              player.h = player.normalH;
              playTone(320, 0.11, "square", 0.06, 620);
            }
          } else {
            keys.jumpPressed = false;
          }

          player.x += player.vx * dt;
          player.x = Math.max(40, Math.min(WORLD_WIDTH - 40, player.x));

          const prevY = player.y;
          player.vy += 1140 * dt;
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

          if (player.y > FLOOR_Y[0]) {
            player.y = FLOOR_Y[0];
            player.vy = 0;
            landed = true;
          }

          player.grounded = landed;

          if (player.grounded && player.escalatorExitCooldown <= 0) {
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
// ... existing code ...
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const ob = obstacles[i];
          ob.x += ob.vx * dt;

          if (ob.type === "ball") {
            ob.vy += 620 * dt;
            ob.y += ob.vy * dt;
            if (ob.y >= ob.floorY - ob.r) {
              ob.y = ob.floorY - ob.r;
              ob.vy = -190;
            }
          }

          // Só causa dano quando o obstáculo já entrou na área visível da tela
          const onScreen = ob.x > cameraX + 8 && ob.x < cameraX + canvas.width - 8;
          let hit = false;
          if (onScreen) {
            if (ob.type === "ball") {
              const closestX = Math.max(player.x - player.w / 2, Math.min(ob.x, player.x + player.w / 2));
              const closestY = Math.max(pTop, Math.min(ob.y, player.y));
              hit = (ob.x - closestX) ** 2 + (ob.y - closestY) ** 2 < (ob.r - 2) ** 2;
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
          }

          if (hit) {
// ... existing code ...