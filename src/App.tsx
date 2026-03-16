import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { io, Socket } from 'socket.io-client';

const WEAPONS = [
  { name: 'Type-1 Phaser', dmg: 30, cost: 0, color: 0xFF6600 },
  { name: 'Type-2 Phaser', dmg: 75, cost: 1000, color: 0xFF4400 },
  { name: 'Phaser Rifle', dmg: 175, cost: 3000, color: 0xFF2200 },
  { name: 'Compression Rifle', dmg: 450, cost: 7500, color: 0xFF0044 },
  { name: 'Phaser Cannon', dmg: 1200, cost: 15000, color: 0xCC00FF },
  { name: 'Quantum Phaser Array', dmg: 4000, cost: 35000, color: 0x00CCFF }
];

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [gameState, setGameState] = useState<'loading' | 'playing' | 'gameover'>('loading');
  const [hudData, setHudData] = useState({
    round: 1, score: 0, health: 100, kills: 0, weaponLevel: 1, weaponDrawn: false
  });
  const [showComputer, setShowComputer] = useState(false);
  const [interactionPrompt, setInteractionPrompt] = useState('');
  const [roundAnnounce, setRoundAnnounce] = useState('');

  const socketRef = useRef<Socket | null>(null);
  const gameRef = useRef<any>(null);

  useEffect(() => {
    if (gameState !== 'playing') return;

    // Initialize Socket
    const socket = io();
    socketRef.current = socket;

    // Initialize Three.js
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050510);
    scene.fog = new THREE.FogExp2(0x050510, 0.01);

    const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 500);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    mountRef.current?.appendChild(renderer.domElement);

    // Post-processing (Epic Graphics)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.5, 0.4, 0.85);
    bloomPass.threshold = 0.2;
    bloomPass.strength = 1.2;
    bloomPass.radius = 0.5;
    composer.addPass(bloomPass);

    const clock = new THREE.Clock();
    const raycaster = new THREE.Raycaster();

    const player = new THREE.Object3D();
    player.position.set(0, 1.7, 0);
    scene.add(player);
    player.add(camera);

    // Audio Context
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    function playSound(type: string) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain); gain.connect(audioCtx.destination);
      const t = audioCtx.currentTime;
      
      switch(type) {
        case 'phaser':
          osc.type = 'sawtooth'; osc.frequency.setValueAtTime(1200, t);
          osc.frequency.exponentialRampToValueAtTime(400, t + 0.2);
          gain.gain.setValueAtTime(0.3, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
          osc.start(t); osc.stop(t + 0.3); break;
        case 'hit':
          osc.type = 'square'; osc.frequency.value = 100;
          gain.gain.setValueAtTime(0.4, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
          osc.start(t); osc.stop(t + 0.2); break;
        case 'transport':
          osc.type = 'sine'; osc.frequency.setValueAtTime(200, t);
          osc.frequency.exponentialRampToValueAtTime(2000, t + 0.5);
          gain.gain.setValueAtTime(0.3, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
          osc.start(t); osc.stop(t + 0.6); break;
        case 'alert':
          osc.type = 'square'; osc.frequency.setValueAtTime(440, t);
          osc.frequency.setValueAtTime(880, t + 0.15);
          osc.frequency.setValueAtTime(440, t + 0.3);
          gain.gain.setValueAtTime(0.2, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
          osc.start(t); osc.stop(t + 0.6); break;
      }
    }

    // Epic Bridge Environment
    function createBridge() {
      // Floor - beige outer
      const floorMat = new THREE.MeshStandardMaterial({ color: 0xE8DCC8, roughness: 0.9 });
      const floor = new THREE.Mesh(new THREE.CircleGeometry(20, 64), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      // Red carpet inner
      const carpetMat = new THREE.MeshStandardMaterial({ color: 0x880000, roughness: 1.0 });
      const carpet = new THREE.Mesh(new THREE.CircleGeometry(12, 64), carpetMat);
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.y = 0.01;
      carpet.receiveShadow = true;
      scene.add(carpet);

      // Walls - beige
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xE8DCC8, roughness: 0.8 });
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 10, 64, 1, true, 0, Math.PI * 1.5), wallMat);
      wall.position.y = 5;
      scene.add(wall);

      // Ceiling / Skylight Dome
      const ceilingMat = new THREE.MeshStandardMaterial({ color: 0xE8DCC8, roughness: 0.8 });
      const ceiling = new THREE.Mesh(new THREE.RingGeometry(10, 20, 64), ceilingMat);
      ceiling.rotation.x = Math.PI / 2;
      ceiling.position.y = 10;
      scene.add(ceiling);

      const domeMat = new THREE.MeshStandardMaterial({ color: 0x88CCFF, transparent: true, opacity: 0.3, metalness: 0.8, roughness: 0.1 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.position.y = 10;
      scene.add(dome);

      // Wooden arch (horseshoe)
      const archMat = new THREE.MeshStandardMaterial({ color: 0x5C4033, roughness: 0.6 });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(8, 0.5, 16, 64, Math.PI * 1.2), archMat);
      arch.rotation.x = Math.PI / 2;
      arch.rotation.z = -Math.PI * 0.6;
      arch.position.set(0, 1.5, 2);
      scene.add(arch);

      // Viewscreen
      const vsMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x112244, emissiveIntensity: 0.5 });
      const vs = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), vsMat);
      vs.position.set(0, 4, -19.5);
      scene.add(vs);

      // Stars
      for (let i = 0; i < 200; i++) {
        const star = new THREE.Mesh(
          new THREE.SphereGeometry(0.03 + Math.random() * 0.05, 4, 4),
          new THREE.MeshBasicMaterial({ color: 0xFFFFFF })
        );
        star.position.set((Math.random() - 0.5) * 15, 4 + (Math.random() - 0.5) * 7, -19.4);
        scene.add(star);
      }

      // LCARS Consoles
      const consoleMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2, metalness: 0.8 });
      const consoleGeo = new THREE.BoxGeometry(3, 1.2, 1.5);
      
      const c1 = new THREE.Mesh(consoleGeo, consoleMat);
      c1.position.set(0, 0.6, 5);
      c1.userData = { type: 'console' };
      scene.add(c1);

      // Glowing panels
      const panelMat = new THREE.MeshBasicMaterial({ color: 0xFF9900 });
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.8), panelMat);
      p1.position.set(0, 1.21, 5);
      p1.rotation.x = -Math.PI / 2;
      scene.add(p1);

      // Lighting - much brighter
      scene.add(new THREE.AmbientLight(0xFFFFFF, 0.8));
      const mainLight = new THREE.PointLight(0xFFFFFF, 1.5, 40);
      mainLight.position.set(0, 8, 0);
      mainLight.castShadow = true;
      scene.add(mainLight);
      
      const domeLight = new THREE.PointLight(0xCCEEFF, 2.0, 30);
      domeLight.position.set(0, 12, 0);
      scene.add(domeLight);

      // Red alert lights
      const redLight1 = new THREE.PointLight(0xFF0000, 0, 20);
      redLight1.position.set(-10, 5, 0);
      scene.add(redLight1);
      const redLight2 = new THREE.PointLight(0xFF0000, 0, 20);
      redLight2.position.set(10, 5, 0);
      scene.add(redLight2);
      
      return { redLight1, redLight2, consoles: [c1] };
    }

    const env = createBridge();

    // Game State
    const state = {
      keys: {} as Record<string, boolean>,
      yaw: 0, pitch: 0,
      weaponDrawn: false,
      weaponLevel: 1,
      score: 0,
      health: 100,
      kills: 0,
      round: 1,
      otherPlayers: {} as Record<string, THREE.Group>,
      enemies: {} as Record<string, THREE.Group>,
      particles: [] as any[]
    };

    gameRef.current = state;

    // Input Handling
    let isMouseDown = false;
    const onKeyDown = (e: KeyboardEvent) => {
      state.keys[e.code] = true;
      if (e.code === 'KeyE') {
        raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
        const hits = raycaster.intersectObjects(env.consoles);
        if (hits.length > 0 && hits[0].distance < 4) {
          document.exitPointerLock();
          setShowComputer(true);
        }
      }
      if (e.code === 'KeyF') {
        state.weaponDrawn = !state.weaponDrawn;
        setHudData(prev => ({ ...prev, weaponDrawn: state.weaponDrawn }));
      }
    };
    const onKeyUp = (e: KeyboardEvent) => { state.keys[e.code] = false; };
    const onMouseDown = () => { isMouseDown = true; };
    const onMouseUp = () => { isMouseDown = false; };
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement === renderer.domElement || isMouseDown) {
        state.yaw -= e.movementX * 0.002;
        state.pitch -= e.movementY * 0.002;
        state.pitch = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, state.pitch));
      }
    };
    const onClick = () => {
      if (!showComputer && document.pointerLockElement !== renderer.domElement) {
        try {
          const promise = renderer.domElement.requestPointerLock() as any;
          if (promise && promise.catch) {
            promise.catch((e: any) => console.warn("Pointer lock failed:", e));
          }
        } catch (e) {
          console.warn("Pointer lock error:", e);
        }
      } 
      
      if (state.weaponDrawn) {
        const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
        const weapon = WEAPONS[state.weaponLevel - 1];
        socket.emit('shoot', { dirX: dir.x, dirY: dir.y, dirZ: dir.z, damage: weapon.dmg, color: weapon.color });
        playSound('phaser');
        
        // Local beam effect
        createBeam(player.position.clone().add(new THREE.Vector3(0, -0.2, 0)), dir, weapon.color);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('click', onClick);

    function createBeam(start: THREE.Vector3, dir: THREE.Vector3, color: number) {
      const len = 40;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, len, 8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
      );
      const mid = start.clone().add(dir.clone().multiplyScalar(len/2));
      beam.position.copy(mid);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), dir);
      scene.add(beam);
      setTimeout(() => scene.remove(beam), 150);
    }

    function createKlingon() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 1.4, 8, 16), new THREE.MeshStandardMaterial({ color: 0x332211, roughness: 0.4 }));
      body.position.y = 1.1; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 16), new THREE.MeshStandardMaterial({ color: 0x8B6914 }));
      head.position.y = 2.0; g.add(head);
      
      // Bat'leth
      const blade = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xCCCCCC, metalness: 0.9 }));
      blade.position.set(0.6, 1.2, 0.4);
      blade.rotation.z = Math.PI / 2;
      blade.rotation.y = Math.PI / 4;
      g.add(blade);
      return g;
    }

    function createPlayerModel() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.3, 8, 16), new THREE.MeshStandardMaterial({ color: 0xCC0000 }));
      body.position.y = 1.0; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), new THREE.MeshStandardMaterial({ color: 0xFFCCAA }));
      head.position.y = 1.8; g.add(head);
      return g;
    }

    // Socket Events
    socket.on('init', (data) => {
      state.round = data.state.round;
      setHudData(prev => ({ ...prev, round: state.round }));
    });

    socket.on('stateUpdate', (data) => {
      // Update other players
      for (const pid in data.players) {
        if (pid === socket.id) {
          const p = data.players[pid];
          if (
            state.health !== p.health ||
            state.score !== p.score ||
            state.kills !== p.kills ||
            state.weaponLevel !== p.weaponLevel
          ) {
            state.health = p.health;
            state.score = p.score;
            state.kills = p.kills;
            state.weaponLevel = p.weaponLevel;
            setHudData(prev => ({ ...prev, health: p.health, score: p.score, kills: p.kills, weaponLevel: p.weaponLevel }));
          }
          continue;
        }
        const p = data.players[pid];
        if (p.dead) {
          if (state.otherPlayers[pid]) {
            scene.remove(state.otherPlayers[pid]);
            delete state.otherPlayers[pid];
          }
          continue;
        }
        if (!state.otherPlayers[pid]) {
          const model = createPlayerModel();
          scene.add(model);
          state.otherPlayers[pid] = model;
        }
        state.otherPlayers[pid].position.set(p.x, 0, p.z);
        state.otherPlayers[pid].rotation.y = p.yaw;
      }

      // Remove disconnected players
      for (const pid in state.otherPlayers) {
        if (!data.players[pid]) {
          scene.remove(state.otherPlayers[pid]);
          delete state.otherPlayers[pid];
        }
      }

      // Update enemies
      for (const eid in data.enemies) {
        const e = data.enemies[eid];
        if (!state.enemies[eid]) {
          const model = createKlingon();
          scene.add(model);
          state.enemies[eid] = model;
        }
        state.enemies[eid].position.set(e.x, 0, e.z);
        state.enemies[eid].lookAt(player.position.x, 0, player.position.z);
      }

      // Remove dead enemies
      for (const eid in state.enemies) {
        if (!data.enemies[eid]) {
          scene.remove(state.enemies[eid]);
          delete state.enemies[eid];
        }
      }
    });

    socket.on('enemySpawn', (e) => {
      playSound('transport');
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 6, 16), new THREE.MeshBasicMaterial({ color: 0x00FF88, transparent: true, opacity: 0.6 }));
      beam.position.set(e.x, 3, e.z);
      scene.add(beam);
      setTimeout(() => scene.remove(beam), 800);
    });

    socket.on('playerShoot', (data) => {
      if (data.id !== socket.id && state.otherPlayers[data.id]) {
        const p = state.otherPlayers[data.id];
        const start = p.position.clone().add(new THREE.Vector3(0, 1.5, 0));
        const dir = new THREE.Vector3(data.dirX, data.dirY, data.dirZ);
        createBeam(start, dir, data.color);
        playSound('phaser');
      }
    });

    socket.on('hit', (data) => {
      const flash = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), new THREE.MeshBasicMaterial({ color: data.color, transparent: true, opacity: 0.8 }));
      flash.position.set(data.x, data.y, data.z);
      scene.add(flash);
      setTimeout(() => scene.remove(flash), 150);
    });

    socket.on('enemyDeath', (data) => {
      for (let i = 0; i < 15; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.15, 4, 4), new THREE.MeshBasicMaterial({ color: 0xFF6633, transparent: true, opacity: 0.8 }));
        p.position.set(data.x, 1.5, data.z);
        state.particles.push({ mesh: p, vel: new THREE.Vector3((Math.random()-0.5)*5, Math.random()*5, (Math.random()-0.5)*5), life: 1.0 });
        scene.add(p);
      }
    });

    socket.on('playerHit', (data) => {
      if (data.id === socket.id) {
        playSound('hit');
        // Red flash effect handled in React state if needed, or just change ambient light briefly
        env.redLight1.intensity = 5;
        env.redLight2.intensity = 5;
        setTimeout(() => { env.redLight1.intensity = 0; env.redLight2.intensity = 0; }, 300);
      }
    });

    socket.on('roundStart', (round) => {
      state.round = round;
      setHudData(prev => ({ ...prev, round }));
      setRoundAnnounce(`ROUND ${round}`);
      playSound('alert');
      setTimeout(() => setRoundAnnounce(''), 3000);
    });

    socket.on('gameOver', () => {
      setGameState('gameover');
      document.exitPointerLock();
    });

    // Game Loop
    let lastTime = performance.now();
    let moveTimer = 0;

    const animate = () => {
      if (gameState !== 'playing') return;
      requestAnimationFrame(animate);

      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      // Movement
      const speed = 8.0 * delta;
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
      const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(player.quaternion);
      fw.y = 0; rt.y = 0; fw.normalize(); rt.normalize();
      
      let moved = false;
      if (state.keys['KeyW']) { player.position.addScaledVector(fw, speed); moved = true; }
      if (state.keys['KeyS']) { player.position.addScaledVector(fw, -speed); moved = true; }
      if (state.keys['KeyA']) { player.position.addScaledVector(rt, -speed); moved = true; }
      if (state.keys['KeyD']) { player.position.addScaledVector(rt, speed); moved = true; }

      // Gamepad Support
      const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      if (gamepads[0]) {
        const gp = gamepads[0];
        const deadzone = 0.15;
        
        // Left stick - Movement
        if (Math.abs(gp.axes[0]) > deadzone || Math.abs(gp.axes[1]) > deadzone) {
          const moveX = Math.abs(gp.axes[0]) > deadzone ? gp.axes[0] : 0;
          const moveZ = Math.abs(gp.axes[1]) > deadzone ? gp.axes[1] : 0;
          player.position.addScaledVector(fw, -moveZ * speed);
          player.position.addScaledVector(rt, moveX * speed);
          moved = true;
        }
        
        // Right stick - Look
        if (Math.abs(gp.axes[2]) > deadzone || Math.abs(gp.axes[3]) > deadzone) {
          state.yaw -= gp.axes[2] * 0.05;
          state.pitch -= gp.axes[3] * 0.05;
          state.pitch = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, state.pitch));
          moved = true;
        }

        // Right Trigger - Shoot
        if (gp.buttons[7] && gp.buttons[7].pressed) {
          if (!(state as any).gamepadShooting && state.weaponDrawn) {
            (state as any).gamepadShooting = true;
            const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
            const weapon = WEAPONS[state.weaponLevel - 1];
            socket.emit('shoot', { dirX: dir.x, dirY: dir.y, dirZ: dir.z, damage: weapon.dmg, color: weapon.color });
            playSound('phaser');
            createBeam(player.position.clone().add(new THREE.Vector3(0, -0.2, 0)), dir, weapon.color);
          }
        } else {
          (state as any).gamepadShooting = false;
        }

        // Button 0 (A/Cross) - Toggle Weapon
        if (gp.buttons[0] && gp.buttons[0].pressed) {
          if (!(state as any).gamepadWeaponToggle) {
            (state as any).gamepadWeaponToggle = true;
            state.weaponDrawn = !state.weaponDrawn;
            setHudData(prev => ({ ...prev, weaponDrawn: state.weaponDrawn }));
          }
        } else {
          (state as any).gamepadWeaponToggle = false;
        }
      }

      if (state.yaw !== (player as any).lastYaw || state.pitch !== (player as any).lastPitch) {
        moved = true;
        (player as any).lastYaw = state.yaw;
        (player as any).lastPitch = state.pitch;
      }

      // Keep in bounds
      const distFromCenter = Math.sqrt(player.position.x**2 + player.position.z**2);
      if (distFromCenter > 19) {
        const angle = Math.atan2(player.position.z, player.position.x);
        player.position.x = Math.cos(angle) * 19;
        player.position.z = Math.sin(angle) * 19;
      }

      player.rotation.y = state.yaw;
      camera.rotation.x = state.pitch;

      // Send position to server
      moveTimer += delta;
      if (moveTimer > 0.05 && moved) {
        moveTimer = 0;
        socket.emit('move', { x: player.position.x, y: player.position.y, z: player.position.z, yaw: state.yaw, pitch: state.pitch });
      }

      // Interaction prompt
      raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hits = raycaster.intersectObjects(env.consoles);
      if (hits.length > 0 && hits[0].distance < 4) {
        setInteractionPrompt('[ E ] LCARS Terminal');
      } else {
        setInteractionPrompt('');
      }

      // Particles
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        p.life -= delta;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          state.particles.splice(i, 1);
        } else {
          p.mesh.position.addScaledVector(p.vel, delta);
          p.mesh.material.opacity = p.life;
        }
      }

      composer.render();
    };

    animate();

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('click', onClick);
      socket.disconnect();
      renderer.dispose();
      mountRef.current?.removeChild(renderer.domElement);
    };
  }, [gameState]);

  const handleUpgrade = () => {
    const next = WEAPONS[hudData.weaponLevel];
    if (next && hudData.score >= next.cost) {
      socketRef.current?.emit('upgradeWeapon', next.cost);
    }
  };

  if (gameState === 'loading') {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center text-[#ff9966] font-['Orbitron']">
        <h1 className="text-6xl font-black tracking-widest mb-2 text-shadow-glow">USS ENTERPRISE</h1>
        <div className="text-xl text-[#cc6699] tracking-[0.5em] mb-12">NCC-1701-D</div>
        <div className="text-sm text-[#9999cc] mb-12">KLINGON INVASION MODE // MULTIPLAYER SURVIVAL</div>
        <button 
          onClick={() => setGameState('playing')}
          className="bg-gradient-to-br from-[#ff9966] to-[#ff7744] text-black px-12 py-4 rounded-full text-2xl font-bold tracking-widest hover:scale-105 transition-transform shadow-[0_0_30px_rgba(255,153,102,0.3)]"
        >
          ENGAGE
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-black font-['Share_Tech_Mono']">
      <div ref={mountRef} className="absolute inset-0" />
      
      {/* HUD */}
      <div className="absolute top-4 right-4 bg-black/80 border border-[#ff9966] rounded-lg p-3 min-w-[220px] backdrop-blur-sm pointer-events-none">
        <div className="text-[#ff9966] font-['Orbitron'] text-xs font-bold tracking-widest border-b border-[#cc6699] pb-1 mb-2">KLINGON INVASION</div>
        <div className="grid grid-cols-[80px_1fr] gap-y-1 text-xs">
          <span className="text-[#cc6699] font-bold uppercase">Round</span><span className="text-[#ff3333] font-bold">{hudData.round}</span>
          <span className="text-[#cc6699] font-bold uppercase">Score</span><span className="text-[#ffcc00]">{hudData.score}</span>
          <span className="text-[#cc6699] font-bold uppercase">Health</span><span className="text-[#9999cc]">{hudData.health}%</span>
          <span className="text-[#cc6699] font-bold uppercase">Kills</span><span className="text-[#9999cc]">{hudData.kills}</span>
          <span className="text-[#cc6699] font-bold uppercase">Weapon</span><span className="text-[#9999cc]">{WEAPONS[hudData.weaponLevel-1].name}</span>
        </div>
      </div>

      {/* Crosshair */}
      {hudData.weaponDrawn && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 pointer-events-none">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="15" fill="none" stroke="#ff6633" strokeWidth="1.5" opacity="0.7"/>
            <circle cx="20" cy="20" r="2" fill="#ff6633"/>
            <line x1="20" y1="2" x2="20" y2="10" stroke="#ff6633" strokeWidth="1.5"/>
            <line x1="20" y1="30" x2="20" y2="38" stroke="#ff6633" strokeWidth="1.5"/>
            <line x1="2" y1="20" x2="10" y2="20" stroke="#ff6633" strokeWidth="1.5"/>
            <line x1="30" y1="20" x2="38" y2="20" stroke="#ff6633" strokeWidth="1.5"/>
          </svg>
        </div>
      )}

      {/* Interaction Prompt */}
      {interactionPrompt && !showComputer && (
        <div className="absolute top-[55%] left-1/2 -translate-x-1/2 bg-black/90 border border-[#cc6699] px-6 py-2 rounded text-[#ff9966] font-['Orbitron'] tracking-widest pointer-events-none">
          {interactionPrompt}
        </div>
      )}

      {/* Round Announce */}
      {roundAnnounce && (
        <div className="absolute top-[35%] left-1/2 -translate-x-1/2 text-center pointer-events-none animate-pulse">
          <div className="font-['Orbitron'] text-7xl font-black text-[#ff3300] tracking-[0.2em] drop-shadow-[0_0_20px_rgba(255,51,0,0.8)]">{roundAnnounce}</div>
          <div className="font-['Orbitron'] text-lg text-[#ff9966] tracking-[0.3em] mt-2">KLINGON TRANSPORT DETECTED</div>
        </div>
      )}

      {/* Computer Screen */}
      {showComputer && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[450px] bg-[#001428]/95 border-2 border-[#0066ff] rounded p-5 flex flex-col z-50">
          <button onClick={() => setShowComputer(false)} className="self-end bg-red-900/70 border border-red-500 px-3 py-1 text-white font-['Orbitron'] hover:bg-red-800">Close</button>
          <div className="text-2xl text-[#0066ff] mb-5 text-center font-['Orbitron']">LCARS TERMINAL</div>
          <div className="flex-grow overflow-y-auto text-white">
            <div className="text-[#ff9966] mb-2 text-sm">CURRENT WEAPON: {WEAPONS[hudData.weaponLevel-1].name} | DMG: {WEAPONS[hudData.weaponLevel-1].dmg}</div>
            <div className="text-[#ffcc00] mb-4 text-sm">SCORE: {hudData.score} pts</div>
            
            {hudData.weaponLevel < WEAPONS.length ? (
              <button 
                onClick={handleUpgrade}
                disabled={hudData.score < WEAPONS[hudData.weaponLevel].cost}
                className={`w-full text-left p-3 mb-2 border border-[#ffcc00] text-[#ffcc00] font-['Share_Tech_Mono'] ${hudData.score >= WEAPONS[hudData.weaponLevel].cost ? 'bg-[#003c78]/70 hover:bg-[#786400]/40 cursor-pointer' : 'opacity-40 cursor-not-allowed'}`}
              >
                UPGRADE: {WEAPONS[hudData.weaponLevel].name} (DMG: {WEAPONS[hudData.weaponLevel].dmg})
                <span className="float-right text-[#ff9966]">COST: {WEAPONS[hudData.weaponLevel].cost} pts</span>
              </button>
            ) : (
              <button disabled className="w-full text-left p-3 mb-2 border border-gray-500 text-gray-400 bg-gray-800/50 opacity-40 cursor-not-allowed">MAX WEAPON LEVEL REACHED</button>
            )}
          </div>
        </div>
      )}

      {/* Game Over Screen */}
      {gameState === 'gameover' && (
        <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center z-50">
          <div className="font-['Orbitron'] text-6xl font-black text-red-600 tracking-widest mb-8 drop-shadow-[0_0_20px_rgba(255,0,0,0.6)]">GAME OVER</div>
          <div className="text-xl text-[#ff9966] text-center leading-loose mb-10">
            You survived to Round <span className="text-[#ffcc00] font-bold text-2xl">{hudData.round}</span><br/>
            Klingons eliminated: <span className="text-[#ffcc00] font-bold text-2xl">{hudData.kills}</span><br/>
            Final Score: <span className="text-[#ffcc00] font-bold text-2xl">{hudData.score}</span>
          </div>
          <button 
            onClick={() => window.location.reload()}
            className="bg-gradient-to-br from-red-600 to-red-800 text-white px-10 py-4 rounded-full text-xl font-bold tracking-widest font-['Orbitron'] hover:scale-105 transition-transform"
          >
            RESTART MISSION
          </button>
        </div>
      )}
    </div>
  );
}
