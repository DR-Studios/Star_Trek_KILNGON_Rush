import express from "express";
import { createServer as createViteServer } from "vite";
import { Server } from "socket.io";
import { createServer } from "http";
import path from "path";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: "*" }
  });
  const PORT = 3000;

  // Game State
  const state = {
    round: 0,
    roundInProgress: false,
    enemiesToSpawn: 0,
    enemiesAliveThisRound: 0,
    waveSpawnTimer: 0,
    players: {} as Record<string, any>,
    enemies: {} as Record<string, any>,
    nextEnemyId: 1
  };

  const transporterPads = [
    { x: -16, z: -10 }, { x: 16, z: -10 },
    { x: -10, z: 16 }, { x: 10, z: 16 },
    { x: 0, z: 18 }
  ];

  function getKlingonsPerRound(round: number) {
    if (round <= 1) return 6;
    if (round <= 4) return 4 + round * 2;
    if (round <= 9) return Math.floor(2 + round * 2.5);
    return Math.min(Math.floor(round * 1.8 + 6), 24);
  }

  function getKlingonHealth(round: number) {
    if (round <= 1) return 150;
    if (round <= 9) return 150 + (round - 1) * 100;
    return Math.floor(950 * Math.pow(1.1, round - 9));
  }

  function getKlingonSpeed(round: number) {
    if (round <= 4) return 1.5 + round * 0.25;
    if (round <= 8) return 2.5 + (round - 4) * 0.4;
    return Math.min(4.1 + (round - 8) * 0.06, 6.0);
  }

  function getSpawnDelay(round: number) {
    return Math.max(2.0 - round * 0.08, 0.4);
  }

  function startNewRound() {
    state.round++;
    state.roundInProgress = true;
    const count = getKlingonsPerRound(state.round);
    state.enemiesToSpawn = count;
    state.enemiesAliveThisRound = count;
    // 30 second delay for round 1, 10 second delay for subsequent rounds
    state.waveSpawnTimer = state.round === 1 ? -30 : -10;
    io.emit('roundStart', state.round);
  }

  io.on("connection", (socket) => {
    console.log("Player connected:", socket.id);
    
    state.players[socket.id] = {
      id: socket.id,
      x: 0, y: 1.7, z: 0,
      yaw: 0, pitch: 0,
      health: 100,
      score: 0,
      kills: 0,
      weaponLevel: 1,
      dead: false
    };

    socket.emit('init', { id: socket.id, state });

    if (Object.keys(state.players).length === 1 && !state.roundInProgress && state.round === 0) {
      setTimeout(startNewRound, 5000);
    }

    socket.on("move", (data) => {
      if (state.players[socket.id] && !state.players[socket.id].dead) {
        state.players[socket.id].x = data.x;
        state.players[socket.id].y = data.y;
        state.players[socket.id].z = data.z;
        state.players[socket.id].yaw = data.yaw;
        state.players[socket.id].pitch = data.pitch;
      }
    });

    socket.on("shoot", (data) => {
      // Simple server-side hit detection (2D circle/line intersection)
      const p = state.players[socket.id];
      if (!p || p.dead) return;
      
      let closestEnemy = null;
      let closestDist = Infinity;

      const dirX = data.dirX;
      const dirZ = data.dirZ;

      for (const eId in state.enemies) {
        const e = state.enemies[eId];
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const dist = Math.sqrt(dx*dx + dz*dz);
        
        if (dist < 40) {
          // Normalize to enemy
          const nx = dx / dist;
          const nz = dz / dist;
          // Dot product
          const dot = nx * dirX + nz * dirZ;
          if (dot > 0.95) { // Roughly facing
            if (dist < closestDist) {
              closestDist = dist;
              closestEnemy = e;
            }
          }
        }
      }

      if (closestEnemy) {
        let dmg = data.damage;
        if (Math.random() < 0.2) dmg *= 2; // Fake headshot chance
        closestEnemy.health -= dmg;
        
        io.emit('hit', { x: closestEnemy.x, y: 1.5, z: closestEnemy.z, color: data.color });

        if (closestEnemy.health <= 0) {
          io.emit('enemyDeath', { id: closestEnemy.id, x: closestEnemy.x, z: closestEnemy.z });
          delete state.enemies[closestEnemy.id];
          p.kills++;
          p.score += 100;
          state.enemiesAliveThisRound--;
          
          if (state.enemiesAliveThisRound <= 0 && state.enemiesToSpawn <= 0 && state.roundInProgress) {
            state.roundInProgress = false;
            for (const pid in state.players) {
              state.players[pid].score += state.round * 150;
            }
            io.emit('roundEnd');
            setTimeout(startNewRound, 5000);
          }
        }
      }
      
      // Broadcast shoot event for visuals
      socket.broadcast.emit('playerShoot', { id: socket.id, dirX: data.dirX, dirY: data.dirY, dirZ: data.dirZ, color: data.color });
    });

    socket.on("upgradeWeapon", (cost) => {
      const p = state.players[socket.id];
      if (p && p.score >= cost) {
        p.score -= cost;
        p.weaponLevel++;
        socket.emit('weaponUpgraded', p.weaponLevel);
      }
    });

    socket.on("disconnect", () => {
      console.log("Player disconnected:", socket.id);
      delete state.players[socket.id];
      io.emit('playerLeft', socket.id);
    });
  });

  // Game Loop (20 TPS)
  const TICK_RATE = 50;
  setInterval(() => {
    const delta = TICK_RATE / 1000;

    // Spawning
    if (state.roundInProgress && state.enemiesToSpawn > 0) {
      state.waveSpawnTimer += delta;
      if (state.waveSpawnTimer >= getSpawnDelay(state.round)) {
        state.waveSpawnTimer = 0;
        state.enemiesToSpawn--;
        
        const pad = transporterPads[Math.floor(Math.random() * transporterPads.length)];
        const eId = 'e_' + state.nextEnemyId++;
        const hp = getKlingonHealth(state.round);
        
        state.enemies[eId] = {
          id: eId,
          x: pad.x + (Math.random()-0.5)*2,
          z: pad.z + (Math.random()-0.5)*2,
          health: hp,
          maxHealth: hp,
          speed: getKlingonSpeed(state.round),
          attackCooldown: 0
        };
        
        io.emit('enemySpawn', state.enemies[eId]);
      }
    }

    // Enemy AI
    for (const eId in state.enemies) {
      const e = state.enemies[eId];
      if (!e) continue;
      
      // Find closest living player
      let closestP = null;
      let closestDist = Infinity;
      for (const pId in state.players) {
        const p = state.players[pId];
        if (p.dead) continue;
        const dx = p.x - e.x;
        const dz = p.z - e.z;
        const dist = Math.sqrt(dx*dx + dz*dz);
        if (dist < closestDist) {
          closestDist = dist;
          closestP = p;
        }
      }

      if (closestP) {
        if (closestDist > 1.5) {
          const dx = closestP.x - e.x;
          const dz = closestP.z - e.z;
          const nx = dx / closestDist;
          const nz = dz / closestDist;
          e.x += nx * e.speed * delta;
          e.z += nz * e.speed * delta;
        } else {
          if (e.attackCooldown <= 0) {
            e.attackCooldown = 1.2;
            const dmg = 10 + Math.floor(state.round * 1.2);
            closestP.health -= dmg;
            io.emit('playerHit', { id: closestP.id, damage: dmg });
            if (closestP.health <= 0) {
              closestP.health = 0;
              closestP.dead = true;
              io.emit('playerDied', closestP.id);
              
              // Check game over
              let allDead = true;
              for (const pid in state.players) {
                if (!state.players[pid].dead) allDead = false;
              }
              if (allDead) {
                io.emit('gameOver', { round: state.round });
                // Reset game
                state.round = 0;
                state.roundInProgress = false;
                state.enemies = {};
                state.enemiesToSpawn = 0;
                state.enemiesAliveThisRound = 0;
                break; // Break out of the enemy loop
              }
            }
          }
        }
      }
      if (e && e.attackCooldown > 0) e.attackCooldown -= delta;
    }

    io.emit('stateUpdate', {
      players: state.players,
      enemies: state.enemies
    });

  }, TICK_RATE);

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
