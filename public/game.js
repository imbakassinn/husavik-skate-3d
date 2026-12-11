import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// ============================================================================
// HÚSAVÍK SKATE 3D — Three.js Skateboard Game built on Husavik_adaluppdrattur.blend
// ============================================================================

const SPOTS = [
  { name: 'Húsavíkurkirkja • Garðarsbraut', x: 46.0, z: 30.4, yaw: Math.PI },
  { name: 'Húsavíkurhöfn • Gamli Baukur', x: -23.9, z: -54.9, yaw: 0.4 },
  { name: 'Borgarhólsskóli • Brekkubrun!', x: 333.2, z: 208.0, yaw: -2.2 },
  { name: 'Hafnarstétt • Salka', x: 47.2, z: -64.2, yaw: 0.0 },
  { name: 'Húsavíkurviti • Norðurströnd', x: -329.2, z: -940.7, yaw: 2.8 },
];

// DOM elements
const container = document.getElementById('canvas-container');
const loadingScreen = document.getElementById('loading-screen');
const loadingStatus = document.getElementById('loading-status');
const progressBar = document.getElementById('progress-bar');
const hud = document.getElementById('hud');
const scoreVal = document.getElementById('score-val');
const bestVal = document.getElementById('best-val');
const starsVal = document.getElementById('stars-val');
const starsTotal = document.getElementById('stars-total');
const comboBox = document.getElementById('combo-box');
const comboTricksEl = document.getElementById('combo-tricks');
const comboPointsEl = document.getElementById('combo-points');
const locationNameEl = document.getElementById('location-name');
const trickToastEl = document.getElementById('trick-toast');
const speedValEl = document.getElementById('speed-val');
const ollieBarEl = document.getElementById('ollie-bar');
const surfaceTagEl = document.getElementById('surface-tag');
const soundStatusEl = document.getElementById('sound-status');
const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const spotButtons = document.querySelectorAll('.spot-buttons button');

// ============================================================================
// Procedural Web Audio Synthesizer
// ============================================================================
class SkateAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.rollGain = null;
    this.rollFilter = null;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Rolling wheels noise loop
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    this.rollFilter = this.ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 180;
    this.rollFilter.Q.value = 1.6;

    this.rollGain = this.ctx.createGain();
    this.rollGain.gain.value = 0;

    noise.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.ctx.destination);
    noise.start();
  }

  setRoll(speed, grounded, onRoad) {
    if (!this.ctx || !this.rollGain) return;
    if (!this.enabled || !grounded || speed < 0.4) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const norm = Math.min(speed / 28, 1);
    const targetGain = 0.015 + norm * (onRoad ? 0.08 : 0.05);
    const targetFreq = (onRoad ? 140 : 95) + norm * (onRoad ? 420 : 210);
    this.rollGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.06);
    this.rollFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
  }

  playPop(pitch = 1.0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playLand(intensity = 1.0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.08);
    gain.gain.setValueAtTime(Math.min(0.28, 0.12 * intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playTrick() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.12);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playStar() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      gain.gain.setValueAtTime(0.14, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.24);
    });
  }

  playBail() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(55, now + 0.28);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  toggle() {
    this.enabled = !this.enabled;
    soundStatusEl.textContent = this.enabled ? 'Hljóð: Á' : 'Hljóð: Af';
    if (!this.enabled && this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }
}

const audio = new SkateAudio();

// ============================================================================
// Three.js Scene Setup
// ============================================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec5ea);
scene.fog = new THREE.FogExp2(0x9bcce8, 0.00055);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 3500);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// Crisp Icelandic daylight
const hemiLight = new THREE.HemisphereLight(0xdff2ff, 0x5c6b57, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff6e5, 1.85);
sunLight.position.set(220, 320, 180);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 1024;
sunLight.shadow.mapSize.height = 1024;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 700;
const d = 95;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);
scene.add(sunLight.target);

// ============================================================================
// Procedural 3D Skateboarder Character
// ============================================================================
function createSkater() {
  const root = new THREE.Group();

  // Board container (for pitch/roll/flip tricks)
  const boardGroup = new THREE.Group();
  root.add(boardGroup);

  // Deck
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  const underMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4, metalness: 0.1 });
  const deckGeo = new THREE.BoxGeometry(0.28, 0.03, 0.95);
  const deck = new THREE.Mesh(deckGeo, [deckMat, deckMat, deckMat, underMat, deckMat, deckMat]);
  deck.position.y = 0.11;
  deck.castShadow = true;
  boardGroup.add(deck);

  // Nose & Tail kicks
  const kickGeo = new THREE.BoxGeometry(0.27, 0.028, 0.22);
  const nose = new THREE.Mesh(kickGeo, deckMat);
  nose.position.set(0, 0.135, -0.54);
  nose.rotation.x = 0.28;
  boardGroup.add(nose);

  const tail = new THREE.Mesh(kickGeo, deckMat);
  tail.position.set(0, 0.135, 0.54);
  tail.rotation.x = -0.28;
  boardGroup.add(tail);

  // Stripe accent on deck
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.285, 0.012, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 })
  );
  stripe.position.set(0, 0.125, -0.22);
  boardGroup.add(stripe);

  // Trucks & Wheels
  const truckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4 });
  const wheels = [];
  [-0.31, 0.31].forEach((zOff) => {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.30, 8), truckMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.06, zOff);
    boardGroup.add(axle);

    [-0.14, 0.14].forEach((xOff) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.042, 12), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(xOff, 0.052, zOff);
      wheel.castShadow = true;
      boardGroup.add(wheel);
      wheels.push(wheel);
    });
  });

  // Skater body group (stays upright when board flips underneath!)
  const riderGroup = new THREE.Group();
  riderGroup.position.y = 0.14;
  root.add(riderGroup);

  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.75 });
  const yokeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf3c6a5, roughness: 0.65 });
  const beanieMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.8 });

  // Feet / Legs (skate stance: sideways slightly)
  const legGeo = new THREE.BoxGeometry(0.14, 0.62, 0.15);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.04, 0.34, -0.20);
  leftLeg.castShadow = true;
  riderGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.04, 0.34, 0.22);
  rightLeg.castShadow = true;
  riderGroup.add(rightLeg);

  const shoeGeo = new THREE.BoxGeometry(0.22, 0.09, 0.13);
  const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
  leftShoe.position.set(0.01, 0.045, -0.20);
  riderGroup.add(leftShoe);

  const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rightShoe.position.set(0.01, 0.045, 0.22);
  riderGroup.add(rightShoe);

  // Upper body (crouches & leans)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.64;
  riderGroup.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.40), hoodieMat);
  torso.position.y = 0.28;
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Lopapeysa yoke pattern band
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.14, 0.415), yokeMat);
  yoke.position.y = 0.44;
  torsoPivot.add(yoke);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.12, 0.48, 0.12);
  const leftArm = new THREE.Mesh(armGeo, hoodieMat);
  leftArm.position.set(0, 0.38, -0.28);
  leftArm.rotation.x = 0.35;
  leftArm.castShadow = true;
  torsoPivot.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, hoodieMat);
  rightArm.position.set(0, 0.38, 0.28);
  rightArm.rotation.x = -0.35;
  rightArm.castShadow = true;
  torsoPivot.add(rightArm);

  // Head + Beanie
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), skinMat);
  head.position.set(0, 0.72, 0);
  head.castShadow = true;
  torsoPivot.add(head);

  const beanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    beanieMat
  );
  beanie.position.set(0, 0.75, 0);
  torsoPivot.add(beanie);

  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), beanieMat);
  pom.position.set(0, 0.94, 0);
  torsoPivot.add(pom);

  return { root, boardGroup, riderGroup, torsoPivot, leftArm, rightArm, wheels };
}

const skater = createSkater();
scene.add(skater.root);

// ============================================================================
// Dust / Spark Particle System
// ============================================================================
const PARTICLE_COUNT = 80;
const pPositions = new Float32Array(PARTICLE_COUNT * 3);
const pVelocities = [];
const pLife = new Float32Array(PARTICLE_COUNT);
for (let i = 0; i < PARTICLE_COUNT; i++) {
  pPositions[i * 3 + 1] = -9999;
  pVelocities.push(new THREE.Vector3());
  pLife[i] = 0;
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
const pMat = new THREE.PointsMaterial({ color: 0xfef08a, size: 0.35, transparent: true, opacity: 0.85 });
const particles = new THREE.Points(pGeo, pMat);
particles.frustumCulled = false;
scene.add(particles);

let pCursor = 0;
function spawnParticles(pos, count = 10, spread = 3.5) {
  for (let i = 0; i < count; i++) {
    const idx = pCursor % PARTICLE_COUNT;
    pCursor++;
    pPositions[idx * 3] = pos.x + (Math.random() - 0.5) * 0.4;
    pPositions[idx * 3 + 1] = pos.y + 0.15;
    pPositions[idx * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.4;
    pVelocities[idx].set(
      (Math.random() - 0.5) * spread,
      1.2 + Math.random() * 2.6,
      (Math.random() - 0.5) * spread
    );
    pLife[idx] = 0.45 + Math.random() * 0.35;
  }
}

function updateParticles(dt) {
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    if (pLife[i] > 0) {
      pLife[i] -= dt;
      pVelocities[i].y -= 9.5 * dt;
      pPositions[i * 3] += pVelocities[i].x * dt;
      pPositions[i * 3 + 1] += pVelocities[i].y * dt;
      pPositions[i * 3 + 2] += pVelocities[i].z * dt;
      if (pLife[i] <= 0) {
        pPositions[i * 3 + 1] = -9999;
      }
    }
  }
  pGeo.attributes.position.needsUpdate = true;
}

// ============================================================================
// World Data & Game State
// ============================================================================
let worldMeta = null;
let terrainMesh = null;
let roadsMesh = null;
let quaysMesh = null;
let seaMesh = null;
const rideableMeshes = [];
const buildingObjectsByName = new Map();
const stars = [];

const keys = {};
const state = {
  ready: false,
  pos: new THREE.Vector3(SPOTS[0].x, 20, SPOTS[0].z),
  vel: new THREE.Vector3(0, 0, 0),
  yaw: SPOTS[0].yaw,
  grounded: true,
  onRoad: true,
  onRamp: false,
  groundNormal: new THREE.Vector3(0, 1, 0),
  ollieCharge: 0,
  chargingOllie: false,
  coyoteTimer: 0,
  airTime: 0,
  airSpinAccum: 0,
  // Board trick animations
  flipAngle: 0,
  flipVel: 0,
  shuvAngle: 0,
  shuvVel: 0,
  activeTrick: null,
  bailTimer: 0,
  // Scoring
  score: 0,
  bestScore: Number(localStorage.getItem('husavik_skate_best') || 0),
  starsCollected: 0,
  comboTricks: [],
  comboPoints: 0,
  comboMult: 0,
  comboTimer: 0,
  // Camera
  camMode: 0, // 0: chase, 1: low skate filmer, 2: high birds-eye
  camPos: new THREE.Vector3(),
  camLook: new THREE.Vector3(),
  lastSafePos: new THREE.Vector3(SPOTS[0].x, 20, SPOTS[0].z),
  currentSpotIdx: 0,
};

bestVal.textContent = state.bestScore.toLocaleString('is-IS');

// ============================================================================
// Toast & Combo UI Helpers
// ============================================================================
let toastTimeout = null;
function showToast(text, isBail = false) {
  trickToastEl.textContent = text;
  trickToastEl.classList.toggle('bail', isBail);
  trickToastEl.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    trickToastEl.classList.remove('show');
  }, 1600);
}

function addTrickToCombo(name, pts) {
  state.comboTricks.push(name);
  state.comboPoints += pts;
  state.comboMult += 1;
  state.comboTimer = 2.8;
  updateComboUI();
}

function bankCombo() {
  if (state.comboMult <= 0) return;
  const total = state.comboPoints * state.comboMult;
  state.score += total;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    localStorage.setItem('husavik_skate_best', String(state.bestScore));
  }
  scoreVal.textContent = state.score.toLocaleString('is-IS');
  bestVal.textContent = state.bestScore.toLocaleString('is-IS');
  showToast(`${state.comboTricks.slice(-2).join(' + ')}  +${total.toLocaleString('is-IS')}`);
  state.comboTricks = [];
  state.comboPoints = 0;
  state.comboMult = 0;
  state.comboTimer = 0;
  updateComboUI();
}

function bailCombo(reason = 'DETT! Engin stig!') {
  if (state.comboMult > 0) {
    showToast(reason, true);
  }
  state.comboTricks = [];
  state.comboPoints = 0;
  state.comboMult = 0;
  state.comboTimer = 0;
  updateComboUI();
}

function updateComboUI() {
  if (state.comboMult > 0) {
    comboBox.classList.remove('hidden');
    comboTricksEl.textContent = state.comboTricks.slice(-4).join(' + ');
    comboPointsEl.textContent = `${state.comboPoints} × ${state.comboMult}`;
  } else {
    comboBox.classList.add('hidden');
  }
}

// ============================================================================
// Raycasting Ground Query
// ============================================================================
const raycaster = new THREE.Raycaster();
const downVec = new THREE.Vector3(0, -1, 0);
const rayOrigin = new THREE.Vector3();
const normalMatrix = new THREE.Matrix3();

const wallRaycaster = new THREE.Raycaster();
const wallOrigin = new THREE.Vector3();
const wallNormal = new THREE.Vector3();
const wallMoveVec = new THREE.Vector3();
const prevPlayerPos = new THREE.Vector3();
const nearbyBuildingObjs = [];
const WALL_RAY_DIRS = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2;
  return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
});

function resolveBuildingCollisions(prevPos) {
  if (!worldMeta || !worldMeta.buildings || buildingObjectsByName.size === 0) return;

  // 1. Broad-phase: finna aðeins næstu byggingar með AABB (með smá rými)
  nearbyBuildingObjs.length = 0;
  const margin = PLAYER_RADIUS + 1.5;
  for (let i = 0; i < worldMeta.buildings.length; i++) {
    const b = worldMeta.buildings[i];
    if (b.name === 'Husavik_Harbour_Quays' || b.name.startsWith('Env_')) continue;
    if (state.pos.y > b.maxY + 0.3 || state.pos.y + 1.7 < b.minY) continue;
    if (
      state.pos.x + margin > b.minX &&
      state.pos.x - margin < b.maxX &&
      state.pos.z + margin > b.minZ &&
      state.pos.z - margin < b.maxZ
    ) {
      const obj = buildingObjectsByName.get(b.name);
      if (obj) nearbyBuildingObjs.push(obj);
    }
  }
  if (nearbyBuildingObjs.length === 0) return;

  const rayY = state.pos.y + 0.9;

  // 2. Narrow-phase A: hreyfigeisli frá fyrri staðsetningu (kemur í veg fyrir að fara í gegnum veggi á miklum hraða)
  wallMoveVec.set(state.pos.x - prevPos.x, 0, state.pos.z - prevPos.z);
  const moveDist = wallMoveVec.length();
  if (moveDist > 0.001) {
    wallMoveVec.divideScalar(moveDist);
    wallOrigin.set(prevPos.x, rayY, prevPos.z);
    wallRaycaster.set(wallOrigin, wallMoveVec);
    wallRaycaster.near = 0;
    wallRaycaster.far = moveDist + PLAYER_RADIUS;
    const moveHits = wallRaycaster.intersectObjects(nearbyBuildingObjs, true);
    if (moveHits.length > 0) {
      const hit = moveHits[0];
      const pushBack = (moveDist + PLAYER_RADIUS) - hit.distance + 0.01;
      if (hit.face) {
        normalMatrix.getNormalMatrix(hit.object.matrixWorld);
        wallNormal.copy(hit.face.normal).applyMatrix3(normalMatrix);
        wallNormal.y = 0;
        if (wallNormal.lengthSq() > 0.0001) {
          wallNormal.normalize();
          if (wallNormal.dot(wallMoveVec) > 0) wallNormal.negate();
        } else {
          wallNormal.copy(wallMoveVec).negate();
        }
      } else {
        wallNormal.copy(wallMoveVec).negate();
      }
      state.pos.x += wallNormal.x * pushBack;
      state.pos.z += wallNormal.z * pushBack;
      const vn = state.vel.x * wallNormal.x + state.vel.z * wallNormal.z;
      if (vn < 0) {
        state.vel.x -= 1.25 * vn * wallNormal.x;
        state.vel.z -= 1.25 * vn * wallNormal.z;
        state.vel.x *= 0.9;
        state.vel.z *= 0.9;
      }
    }
  }

  // 3. Narrow-phase B: 6 láréttir geislar út frá hjólabrettamanni (nákvæmir árekstrar við raunverulega húsveggi)
  wallOrigin.set(state.pos.x, rayY, state.pos.z);
  wallRaycaster.near = 0;
  wallRaycaster.far = PLAYER_RADIUS;
  for (let d = 0; d < WALL_RAY_DIRS.length; d++) {
    const dir = WALL_RAY_DIRS[d];
    wallRaycaster.set(wallOrigin, dir);
    const hits = wallRaycaster.intersectObjects(nearbyBuildingObjs, true);
    if (hits.length === 0) continue;
    const hit = hits[0];
    if (hit.distance >= PLAYER_RADIUS) continue;

    if (hit.face) {
      normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      wallNormal.copy(hit.face.normal).applyMatrix3(normalMatrix);
      wallNormal.y = 0;
      if (wallNormal.lengthSq() > 0.0001) {
        wallNormal.normalize();
        if (wallNormal.dot(dir) > 0) wallNormal.negate();
      } else {
        wallNormal.copy(dir).negate();
      }
    } else {
      wallNormal.copy(dir).negate();
    }

    const pen = PLAYER_RADIUS - hit.distance + 0.01;
    state.pos.x += wallNormal.x * pen;
    state.pos.z += wallNormal.z * pen;
    wallOrigin.x = state.pos.x;
    wallOrigin.z = state.pos.z;

    const vn = state.vel.x * wallNormal.x + state.vel.z * wallNormal.z;
    if (vn < 0) {
      state.vel.x -= 1.25 * vn * wallNormal.x;
      state.vel.z -= 1.25 * vn * wallNormal.z;
      state.vel.x *= 0.92;
      state.vel.z *= 0.92;
    }
  }
}

// ============================================================================
// Ultra-Fast 2D Spatial Grid for Ground Queries (avoids 184k-tri CPU raycasts)
// ============================================================================
const GROUND_CELL_SIZE = 16;
const groundGrid = new Map();
let groundTris = null;   // Float32Array: 12 floats per tri (ax,ay,az, bx,by,bz, cx,cy,cz, nx,ny,nz)
let groundFlags = null;  // Uint8Array: bit 0 = isRoad, bit 1 = isRamp
let groundTriCount = 0;
let groundTriCap = 0;
const _tmpV0 = new THREE.Vector3();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _sampleNormal = new THREE.Vector3();

function ensureGroundCapacity(extraTris) {
  const needed = groundTriCount + extraTris;
  if (needed <= groundTriCap) return;
  const newCap = Math.max(needed, Math.floor(groundTriCap * 1.5) + 1024);
  const nextTris = new Float32Array(newCap * 12);
  const nextFlags = new Uint8Array(newCap);
  if (groundTris) nextTris.set(groundTris);
  if (groundFlags) nextFlags.set(groundFlags);
  groundTris = nextTris;
  groundFlags = nextFlags;
  groundTriCap = newCap;
}

function addMeshToGroundGrid(mesh) {
  const geo = mesh.geometry;
  if (!geo || !geo.attributes || !geo.attributes.position) return;
  mesh.updateMatrixWorld(true);
  const pos = geo.attributes.position;
  const idx = geo.index;
  const triTotal = idx ? idx.count / 3 : pos.count / 3;
  ensureGroundCapacity(triTotal);

  const mat = mesh.matrixWorld;
  const flag = (mesh.userData.isRoad || mesh === roadsMesh || mesh === quaysMesh ? 1 : 0) |
               (mesh.userData.isRamp ? 2 : 0);

  for (let t = 0; t < triTotal; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    _tmpV0.fromBufferAttribute(pos, i0).applyMatrix4(mat);
    _tmpV1.fromBufferAttribute(pos, i1).applyMatrix4(mat);
    _tmpV2.fromBufferAttribute(pos, i2).applyMatrix4(mat);

    const ax = _tmpV0.x, ay = _tmpV0.y, az = _tmpV0.z;
    const bx = _tmpV1.x, by = _tmpV1.y, bz = _tmpV1.z;
    const cx = _tmpV2.x, cy = _tmpV2.y, cz = _tmpV2.z;

    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) continue;
    nx /= len; ny /= len; nz /= len;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    if (ny < 0.25) continue;

    const ti = groundTriCount++;
    const o = ti * 12;
    groundTris[o] = ax;     groundTris[o + 1] = ay;  groundTris[o + 2] = az;
    groundTris[o + 3] = bx; groundTris[o + 4] = by;  groundTris[o + 5] = bz;
    groundTris[o + 6] = cx; groundTris[o + 7] = cy;  groundTris[o + 8] = cz;
    groundTris[o + 9] = nx; groundTris[o + 10] = ny; groundTris[o + 11] = nz;
    groundFlags[ti] = flag;

    const minCx = Math.floor(Math.min(ax, bx, cx) / GROUND_CELL_SIZE);
    const maxCx = Math.floor(Math.max(ax, bx, cx) / GROUND_CELL_SIZE);
    const minCz = Math.floor(Math.min(az, bz, cz) / GROUND_CELL_SIZE);
    const maxCz = Math.floor(Math.max(az, bz, cz) / GROUND_CELL_SIZE);

    for (let gx = minCx; gx <= maxCx; gx++) {
      for (let gz = minCz; gz <= maxCz; gz++) {
        const key = (gx + 32768) * 65536 + (gz + 32768);
        let bucket = groundGrid.get(key);
        if (!bucket) {
          bucket = [];
          groundGrid.set(key, bucket);
        }
        bucket.push(ti);
      }
    }
  }
}

function sampleGround(x, z, fromY = 180) {
  if (groundTriCount === 0) return null;
  const gx = Math.floor(x / GROUND_CELL_SIZE);
  const gz = Math.floor(z / GROUND_CELL_SIZE);
  const key = (gx + 32768) * 65536 + (gz + 32768);
  const bucket = groundGrid.get(key);
  if (!bucket) return null;

  let bestY = -1e9;
  let bestIdx = -1;
  const tris = groundTris;

  for (let i = 0; i < bucket.length; i++) {
    const ti = bucket[i];
    const o = ti * 12;
    const ax = tris[o], az = tris[o + 2];
    const bx = tris[o + 3], bz = tris[o + 5];
    const cx = tris[o + 6], cz = tris[o + 8];

    const v0x = cx - ax, v0z = cz - az;
    const v1x = bx - ax, v1z = bz - az;
    const v2x = x - ax,  v2z = z - az;

    const dot00 = v0x * v0x + v0z * v0z;
    const dot01 = v0x * v1x + v0z * v1z;
    const dot02 = v0x * v2x + v0z * v2z;
    const dot11 = v1x * v1x + v1z * v1z;
    const dot12 = v1x * v2x + v1z * v2z;

    const denom = dot00 * dot11 - dot01 * dot01;
    if (denom > -1e-8 && denom < 1e-8) continue;
    const inv = 1 / denom;
    const u = (dot11 * dot02 - dot01 * dot12) * inv;
    if (u < -1e-4 || u > 1.0001) continue;
    const v = (dot00 * dot12 - dot01 * dot02) * inv;
    if (v < -1e-4 || u + v > 1.0001) continue;

    const ay = tris[o + 1];
    const y = ay + u * (tris[o + 7] - ay) + v * (tris[o + 4] - ay);
    if (y <= fromY && y > bestY) {
      bestY = y;
      bestIdx = ti;
    }
  }

  if (bestIdx === -1) return null;
  const bo = bestIdx * 12;
  const fl = groundFlags[bestIdx];
  _sampleNormal.set(tris[bo + 9], tris[bo + 10], tris[bo + 11]);
  return {
    y: bestY,
    normal: _sampleNormal,
    isRoad: (fl & 1) !== 0,
    isRamp: (fl & 2) !== 0,
  };
}

// ============================================================================
// Skate Ramps & Collectible Stars
// ============================================================================
function createKickerRamp(x, z, yaw, width = 4.2, length = 7.0, height = 2.0) {
  const ground = sampleGround(x, z, 200);
  if (!ground) return;

  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length, height);
  shape.quadraticCurveTo(length * 0.45, height * 0.25, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(-length / 2, 0, -width / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.45,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, ground.y - 0.15, z);
  mesh.rotation.y = yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.isRamp = true;
  scene.add(mesh);
  rideableMeshes.push(mesh);
  addMeshToGroundGrid(mesh);
}

function spawnWorldProps() {
  // Kicker ramps at fun spots around Húsavík
  const rampDefs = [
    { x: 46.5, z: 12.0, yaw: Math.PI / 2 },       // Garðarsbraut near Kirkjan
    { x: 48.0, z: -26.0, yaw: -Math.PI / 2 },     // Garðarsbraut facing north
    { x: -24.0, z: -38.0, yaw: Math.PI / 2 },     // Höfnin
    { x: 265.0, z: 160.0, yaw: -2.4 },            // Borgarhólsskóli downhill!
    { x: 140.0, z: 100.0, yaw: -2.3 },            // Mid-hill launcher
    { x: 52.0, z: -120.0, yaw: Math.PI / 2 },     // Hafnarstétt north
  ];
  rampDefs.forEach((r) => createKickerRamp(r.x, r.z, r.yaw));

  // Collectible Stars along Húsavík roads & landmarks
  const starGeo = new THREE.OctahedronGeometry(0.75, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.6,
  });

  const starCoords = [];
  // Pick well-spaced points from roads near the town center
  if (worldMeta && worldMeta.roads) {
    for (const road of worldMeta.roads) {
      if (road.length < 3) continue;
      const mid = road[Math.floor(road.length / 2)];
      const [rx, rz] = mid;
      if (Math.abs(rx) < 420 && Math.abs(rz) < 420) {
        const tooClose = starCoords.some((s) => Math.hypot(s[0] - rx, s[1] - rz) < 48);
        if (!tooClose) {
          starCoords.push([rx, rz]);
          if (starCoords.length >= 24) break;
        }
      }
    }
  }

  // Always add a few right along the starting street so the player immediately sees them!
  const starterStars = [
    [46.0, 20.0],
    [46.5, 4.0],
    [47.5, -18.0],
    [47.5, -48.0],
    [-23.9, -44.0],
    [310.0, 190.0],
  ];
  const allStarCoords = [...starterStars, ...starCoords].slice(0, 25);

  allStarCoords.forEach(([sx, sz]) => {
    const g = sampleGround(sx, sz, 200);
    if (!g || g.y < 0.8) return;
    const mesh = new THREE.Mesh(starGeo, starMat);
    mesh.position.set(sx, g.y + 1.35, sz);
    mesh.castShadow = true;
    scene.add(mesh);
    stars.push({ mesh, x: sx, z: sz, baseY: g.y + 1.35, collected: false });
  });

  starsTotal.textContent = String(stars.length);
}

// ============================================================================
// Teleport & Reset
// ============================================================================
function teleportToSpot(idx) {
  const spot = SPOTS[idx] || SPOTS[0];
  state.currentSpotIdx = idx;
  const g = sampleGround(spot.x, spot.z, 220);
  const y = g ? g.y + 0.15 : 15;
  state.pos.set(spot.x, y, spot.z);
  state.lastSafePos.copy(state.pos);
  state.vel.set(0, 0, 0);
  state.yaw = spot.yaw;
  state.grounded = true;
  state.flipAngle = 0;
  state.flipVel = 0;
  state.shuvAngle = 0;
  state.shuvVel = 0;
  state.bailTimer = 0;
  bailCombo('');
  locationNameEl.textContent = spot.name;

  spotButtons.forEach((btn, i) => btn.classList.toggle('active', i === idx));

  // Snap camera immediately
  const back = new THREE.Vector3(Math.sin(state.yaw), 0, Math.cos(state.yaw));
  state.camPos.copy(state.pos).addScaledVector(back, 7.5).add(new THREE.Vector3(0, 3.6, 0));
  state.camLook.copy(state.pos).add(new THREE.Vector3(0, 1.4, 0));
}

spotButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.init();
    teleportToSpot(Number(btn.dataset.spot));
    btn.blur();
  });
});

// ============================================================================
// Input Handling
// ============================================================================
window.addEventListener('keydown', (e) => {
  const activeTag = document.activeElement && document.activeElement.tagName;
  if (e.code === 'Escape') {
    if (typeof closeFixModal === 'function') closeFixModal();
    if (typeof closeFixesDrawer === 'function') closeFixesDrawer();
    return;
  }
  if (activeTag === 'TEXTAREA' || activeTag === 'INPUT' || (typeof isFixModalOpen === 'function' && isFixModalOpen())) {
    return;
  }

  audio.init();
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    e.preventDefault();
  }

  if (!keys[code]) {
    // One-shot triggers
    if (code === 'Space' && (state.grounded || state.coyoteTimer > 0) && state.bailTimer <= 0) {
      state.chargingOllie = true;
    }
    if ((code === 'KeyJ' || code === 'KeyQ') && !state.grounded && state.bailTimer <= 0) {
      triggerKickflip();
    }
    if ((code === 'KeyK' || code === 'KeyE') && !state.grounded && state.bailTimer <= 0) {
      triggerShuvit();
    }
    if (code === 'KeyC') {
      state.camMode = (state.camMode + 1) % 3;
      const names = ['Myndavél: Eftirför', 'Myndavél: Skate-filmer', 'Myndavél: Fuglasjón'];
      showToast(names[state.camMode]);
    }
    if (code === 'KeyM') {
      audio.toggle();
    }
    if (code === 'KeyR') {
      teleportToSpot(state.currentSpotIdx);
      showToast('Endurræst!');
    }
    if (code === 'Digit1') teleportToSpot(0);
    if (code === 'Digit2') teleportToSpot(1);
    if (code === 'Digit3') teleportToSpot(2);
    if (code === 'Digit4') teleportToSpot(3);
    if (code === 'Digit5') teleportToSpot(4);
  }
  keys[code] = true;
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'Space' && state.chargingOllie) {
    executeOllie();
  }
  keys[code] = false;
});

function executeOllie() {
  state.chargingOllie = false;
  if (!state.grounded && state.coyoteTimer <= 0) {
    state.ollieCharge = 0;
    return;
  }
  const power = 7.4 + state.ollieCharge * 4.8 + (state.onRamp ? 3.5 : 0);
  state.vel.y = Math.max(state.vel.y, 0) + power;
  state.grounded = false;
  state.coyoteTimer = 0;
  state.airTime = 0;
  state.airSpinAccum = 0;
  state.ollieCharge = 0;
  audio.playPop(1.0 + Math.random() * 0.12);
  spawnParticles(state.pos, 8, 2.5);
  addTrickToCombo(state.onRamp ? 'PALLASTÖKK' : 'OLLIE', state.onRamp ? 250 : 100);
}

function triggerKickflip() {
  if (Math.abs(state.flipVel) > 2) return;
  state.flipVel = Math.PI * 4.4;
  audio.playTrick();
  addTrickToCombo('KICKFLIP', 250);
}

function triggerShuvit() {
  if (Math.abs(state.shuvVel) > 2) return;
  state.shuvVel = Math.PI * 3.8;
  audio.playTrick();
  addTrickToCombo('POP SHUVIT', 220);
}

// ============================================================================
// Physics & Gameplay Update
// ============================================================================
const GRAVITY = 22.0;
const PLAYER_RADIUS = 0.75;
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const upVec = new THREE.Vector3(0, 1, 0);
const targetQuat = new THREE.Quaternion();
const rotMat = new THREE.Matrix4();

function updatePhysics(dt) {
  if (!state.ready) return;

  if (state.bailTimer > 0) {
    state.bailTimer -= dt;
  }

  const pushInput = (keys['KeyW'] || keys['ArrowUp']) ? 1 : 0;
  const brakeInput = (keys['KeyS'] || keys['ArrowDown']) ? 1 : 0;
  const steerInput = ((keys['KeyA'] || keys['ArrowLeft']) ? 1 : 0) - ((keys['KeyD'] || keys['ArrowRight']) ? 1 : 0);
  const tuckInput = Boolean(keys['ShiftLeft'] || keys['ShiftRight']);

  // Charge Ollie
  if (state.chargingOllie && (state.grounded || state.coyoteTimer > 0)) {
    state.ollieCharge = Math.min(1, state.ollieCharge + dt * 1.9);
  } else if (!state.chargingOllie) {
    state.ollieCharge = Math.max(0, state.ollieCharge - dt * 5);
  }
  ollieBarEl.style.width = `${Math.round(state.ollieCharge * 100)}%`;

  // Steering (ground carve vs mid-air spin)
  const horizSpeed = Math.hypot(state.vel.x, state.vel.z);
  if (state.grounded) {
    const turnRate = (1.55 + Math.min(horizSpeed / 12, 1.2)) * (brakeInput ? 1.35 : 1.0);
    state.yaw += steerInput * turnRate * dt;
  } else {
    const spinRate = 4.6;
    const dYaw = steerInput * spinRate * dt;
    state.yaw += dYaw;
    state.airSpinAccum += Math.abs(dYaw);
  }

  forwardVec.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  rightVec.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

  if (state.grounded && state.bailTimer <= 0) {
    // Push & Shift Turbo acceleration
    const maxPushSpeed = state.onRoad
      ? (tuckInput ? 50.0 : 34.0)
      : (tuckInput ? 34.0 : 24.0);
    if ((pushInput || tuckInput) && horizSpeed < maxPushSpeed) {
      const accel = tuckInput
        ? (state.onRoad ? 44.0 : 30.0)
        : (state.onRoad ? 28.0 : 20.0);
      state.vel.addScaledVector(forwardVec, accel * dt);
      if (tuckInput && horizSpeed > 18 && Math.random() < 0.5) {
        spawnParticles(state.pos, 2, 1.4);
      }
    }

    // Brake / Powerslide
    if (brakeInput) {
      const brakeDrag = Math.exp(-3.8 * dt);
      state.vel.x *= brakeDrag;
      state.vel.z *= brakeDrag;
      if (horizSpeed > 6 && Math.random() < 0.45) {
        spawnParticles(state.pos, 2, 1.8);
      }
    }

    // Carve grip: align velocity smoothly toward board heading (less grip when braking = powerslide!)
    const forwardSpeed = state.vel.x * forwardVec.x + state.vel.z * forwardVec.z;
    const lateralSpeed = state.vel.x * rightVec.x + state.vel.z * rightVec.z;
    const grip = brakeInput ? 2.5 : (state.onRoad ? 10.5 : 7.5);
    const newLateral = lateralSpeed * Math.exp(-grip * dt);
    state.vel.x = forwardVec.x * forwardSpeed + rightVec.x * newLateral;
    state.vel.z = forwardVec.z * forwardSpeed + rightVec.z * newLateral;

    // Hill Gravity Projection! (Downhill acceleration, uphill resistance)
    const n = state.groundNormal;
    // Project (0, -GRAVITY, 0) onto plane with normal n
    const slopeFactor = tuckInput ? 1.85 : 1.35;
    state.vel.x += GRAVITY * n.y * n.x * slopeFactor * dt;
    state.vel.z += GRAVITY * n.y * n.z * slopeFactor * dt;

    // Rolling resistance + aerodynamic drag
    const rollingDrag = state.onRoad ? (tuckInput ? 0.08 : 0.16) : 0.65;
    const damp = Math.exp(-rollingDrag * dt);
    state.vel.x *= damp;
    state.vel.z *= damp;

    // Hard speed cap for stability (~235 km/h max!)
    const sp = Math.hypot(state.vel.x, state.vel.z);
    if (sp > 65) {
      state.vel.x *= 65 / sp;
      state.vel.z *= 65 / sp;
    }
  } else {
    // In air
    state.vel.y -= GRAVITY * dt;
    state.airTime += dt;
    // Subtle air drag
    state.vel.x *= Math.exp(-0.08 * dt);
    state.vel.z *= Math.exp(-0.08 * dt);
  }

  // Integrate position
  prevPlayerPos.copy(state.pos);
  state.pos.addScaledVector(state.vel, dt);

  // Precise Building Wall Collisions (AABB broad-phase + mesh raycasting)
  resolveBuildingCollisions(prevPlayerPos);

  // Ground raycast & landing detection
  const ground = sampleGround(state.pos.x, state.pos.z, state.pos.y + 8.0);
  if (ground) {
    const snapDist = state.grounded ? 0.95 : 0.25;
    if (state.pos.y <= ground.y + snapDist && state.vel.y <= 3.5) {
      if (!state.grounded) {
        // Just landed!
        onLand(ground);
      }
      state.pos.y = ground.y;
      // Preserve upward launch velocity when leaving a ramp lip
      if (ground.isRamp && horizSpeed > 5) {
        const rampSlopeY = -((ground.normal.x * state.vel.x + ground.normal.z * state.vel.z) / Math.max(0.3, ground.normal.y));
        state.vel.y = Math.max(0, rampSlopeY);
      } else {
        state.vel.y = 0;
      }
      state.grounded = true;
      state.coyoteTimer = 0.14;
      state.onRoad = ground.isRoad || ground.isRamp;
      state.onRamp = ground.isRamp;
      state.groundNormal.lerp(ground.normal, Math.min(1, dt * 14)).normalize();

      if (ground.isRoad && ground.y > 1.2) {
        state.lastSafePos.copy(state.pos);
      }
    } else {
      if (state.grounded) {
        state.grounded = false;
        state.airTime = 0;
        state.airSpinAccum = 0;
      }
      state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
      state.groundNormal.lerp(upVec, Math.min(1, dt * 4)).normalize();
    }
  } else {
    state.grounded = false;
  }

  // Sea splash check (Skjálfandi!)
  if (state.pos.y < 0.25) {
    audio.playBail();
    bailCombo('Í kalda Skjálfanda! 🌊');
    state.pos.copy(state.lastSafePos);
    state.pos.y += 1.0;
    state.vel.set(0, 0, 0);
    state.grounded = false;
  }

  // Board trick animations
  if (Math.abs(state.flipVel) > 0.05) {
    state.flipAngle += state.flipVel * dt;
    if (Math.abs(state.flipAngle) >= Math.PI * 2) {
      state.flipAngle = 0;
      state.flipVel = 0;
    }
  } else {
    state.flipAngle *= Math.exp(-12 * dt);
  }

  if (Math.abs(state.shuvVel) > 0.05) {
    state.shuvAngle += state.shuvVel * dt;
    if (Math.abs(state.shuvAngle) >= Math.PI) {
      state.shuvAngle = 0;
      state.shuvVel = 0;
    }
  } else {
    state.shuvAngle *= Math.exp(-12 * dt);
  }

  // Combo banking timer
  if (state.grounded && state.comboMult > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      bankCombo();
    }
  }

  // Star pickups
  const t = performance.now() * 0.0025;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    if (s.collected) continue;
    s.mesh.rotation.y = t + i;
    s.mesh.position.y = s.baseY + Math.sin(t * 1.4 + i) * 0.28;
    const dist = Math.hypot(state.pos.x - s.x, state.pos.z - s.z);
    if (dist < 2.2 && Math.abs(state.pos.y + 0.9 - s.mesh.position.y) < 2.4) {
      s.collected = true;
      s.mesh.visible = false;
      state.starsCollected++;
      starsVal.textContent = String(state.starsCollected);
      audio.playStar();
      spawnParticles(s.mesh.position, 16, 4.5);
      addTrickToCombo('HÚSAVÍK STJARNA ★', 500);
      bankCombo();
    }
  }

  // Update Audio & HUD
  const finalSpeed = Math.hypot(state.vel.x, state.vel.z);
  audio.setRoll(finalSpeed, state.grounded, state.onRoad);
  speedValEl.textContent = String(Math.round(finalSpeed * 3.6));

  if (!state.grounded) {
    surfaceTagEl.textContent = 'Í LOFTI';
    surfaceTagEl.className = 'surface-tag air';
  } else if (state.onRamp) {
    surfaceTagEl.textContent = 'STÖKKPALLUR';
    surfaceTagEl.className = 'surface-tag air';
  } else if (state.onRoad) {
    surfaceTagEl.textContent = 'MALBIK';
    surfaceTagEl.className = 'surface-tag';
  } else {
    surfaceTagEl.textContent = 'GRAS / MÖL';
    surfaceTagEl.className = 'surface-tag grass';
  }

  // Update visual skater transform
  updateSkaterVisuals(dt, finalSpeed, steerInput, tuckInput);
  updateCamera(dt, finalSpeed);
  updateParticles(dt);
  updateNearestLandmark();
}

function onLand(ground) {
  const impact = Math.abs(state.vel.y);
  // Check if player landed mid-flip
  const badFlip = Math.abs(state.flipAngle) > 0.85 && Math.abs(state.flipAngle) < Math.PI * 2 - 0.85;
  if (badFlip && state.airTime > 0.25) {
    audio.playBail();
    state.bailTimer = 0.65;
    state.vel.multiplyScalar(0.35);
    state.flipAngle = 0;
    state.flipVel = 0;
    state.shuvAngle = 0;
    state.shuvVel = 0;
    spawnParticles(state.pos, 14, 4.0);
    bailCombo('LENTIR Á HVOLFI! 💥');
    return;
  }

  // Award spin & big air bonuses
  const spins = Math.round(state.airSpinAccum / Math.PI);
  if (spins >= 1) {
    addTrickToCombo(`${spins * 180}° SNÚNINGUR`, spins * 180);
  }
  if (state.airTime > 0.95) {
    addTrickToCombo('STÓRT STÖKK!', 300);
  }
  if (impact > 4) {
    audio.playLand(impact / 8);
    spawnParticles(state.pos, 10, 3.0);
  }
}

const _visFwd = new THREE.Vector3();
const _visUp = new THREE.Vector3();
const _visRight = new THREE.Vector3();
const _visNegFwd = new THREE.Vector3();

function updateSkaterVisuals(dt, speed, steerInput, tuckInput) {
  skater.root.position.copy(state.pos);

  // Align skater root to ground normal + yaw (zero allocations)
  _visFwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  _visUp.copy(state.groundNormal);
  _visRight.crossVectors(_visFwd, _visUp).normalize();
  _visFwd.crossVectors(_visUp, _visRight).normalize();
  _visNegFwd.copy(_visFwd).negate();

  rotMat.makeBasis(_visRight, _visUp, _visNegFwd);
  targetQuat.setFromRotationMatrix(rotMat);
  skater.root.quaternion.slerp(targetQuat, Math.min(1, dt * 14));

  // Board trick rotations
  skater.boardGroup.rotation.z = state.flipAngle + steerInput * (state.grounded ? 0.16 : 0);
  skater.boardGroup.rotation.y = state.shuvAngle;

  // Rider crouch & carve lean
  const crouch = state.chargingOllie ? state.ollieCharge * 0.26 : (tuckInput ? 0.24 : 0);
  skater.torsoPivot.position.y = 0.64 - crouch;
  skater.torsoPivot.rotation.x = tuckInput ? -0.45 : (state.chargingOllie ? -0.25 : 0);
  skater.torsoPivot.rotation.z = steerInput * 0.22 + (state.bailTimer > 0 ? Math.sin(performance.now() * 0.04) * 0.5 : 0);

  // Arm balance
  const armWave = state.grounded ? 0.35 : 0.95 + Math.sin(performance.now() * 0.015) * 0.2;
  skater.leftArm.rotation.x = armWave;
  skater.rightArm.rotation.x = -armWave;

  // Spin wheels
  const wheelDelta = speed * dt * 14;
  for (let i = 0; i < skater.wheels.length; i++) {
    skater.wheels[i].rotation.x -= wheelDelta;
  }

  // Keep sun shadow frustum centered on player (snapped to 2m to prevent shadow shimmer)
  const sx = Math.round(state.pos.x * 0.5) * 2;
  const sz = Math.round(state.pos.z * 0.5) * 2;
  sunLight.position.set(sx + 110, state.pos.y + 180, sz + 90);
  sunLight.target.position.set(sx, state.pos.y, sz);
}

const _camBack = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _camDesiredLook = new THREE.Vector3();

function updateCamera(dt, speed) {
  _camBack.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));

  if (state.camMode === 0) {
    // Classic 3rd-person chase camera
    const dist = 7.2 + Math.min(speed * 0.14, 3.2);
    _camDesiredPos.copy(state.pos).addScaledVector(_camBack, dist);
    _camDesiredPos.y += 3.4;
    _camDesiredLook.copy(state.pos).addScaledVector(_camBack, -4.0);
    _camDesiredLook.y += 1.5;
  } else if (state.camMode === 1) {
    // Low skate-filmer fisheye angle
    _camDesiredPos.copy(state.pos).addScaledVector(_camBack, 4.4);
    _camDesiredPos.x += 1.1;
    _camDesiredPos.y += 1.35;
    _camDesiredLook.copy(state.pos).addScaledVector(_camBack, -2.5);
    _camDesiredLook.y += 1.1;
  } else {
    // High birds-eye town view
    _camDesiredPos.copy(state.pos).addScaledVector(_camBack, 16);
    _camDesiredPos.y += 22;
    _camDesiredLook.copy(state.pos);
    _camDesiredLook.y += 1.0;
  }

  // Keep camera above ground
  const camGround = sampleGround(_camDesiredPos.x, _camDesiredPos.z, _camDesiredPos.y + 20);
  if (camGround && _camDesiredPos.y < camGround.y + 1.1) {
    _camDesiredPos.y = camGround.y + 1.1;
  }

  const smooth = 1 - Math.exp(-9.5 * dt);
  state.camPos.lerp(_camDesiredPos, smooth);
  state.camLook.lerp(_camDesiredLook, 1 - Math.exp(-12 * dt));
  camera.position.copy(state.camPos);
  camera.lookAt(state.camLook);

  // Dynamic speed FOV for extra sense of speed
  const targetFov = 62 + Math.min(speed * 0.45, 20);
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
  }
}

let landmarkCheckTimer = 0;
function updateNearestLandmark() {
  if (!worldMeta || !worldMeta.landmarks) return;
  landmarkCheckTimer++;
  if (landmarkCheckTimer % 20 !== 0) return;
  let best = null;
  let bestD = 140;
  for (const lm of worldMeta.landmarks) {
    const d = Math.hypot(lm.x - state.pos.x, lm.z - state.pos.z);
    if (d < bestD) {
      bestD = d;
      best = lm.name;
    }
  }
  if (best) {
    locationNameEl.textContent = `Húsavík • ${best}`;
  } else {
    locationNameEl.textContent = 'Húsavík • Bærinn';
  }
}

// ============================================================================
// Live 2D Minimap
// ============================================================================
function drawMinimap() {
  if (!worldMeta) return;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const ctx = minimapCtx;
  const scale = 0.24; // pixels per meter
  const cx = w / 2;
  const cy = h / 2;

  ctx.clearRect(0, 0, w, h);

  // Subtle sea tint on the west side
  ctx.fillStyle = '#0c233c';
  ctx.fillRect(0, 0, w, h);

  // Roads
  ctx.strokeStyle = 'rgba(148, 197, 235, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const road of worldMeta.roads) {
    for (let i = 0; i < road.length; i++) {
      const mx = cx + (road[i][0] - state.pos.x) * scale;
      const my = cy + (road[i][1] - state.pos.z) * scale;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
  }
  ctx.stroke();

  // Uncollected stars
  ctx.fillStyle = '#facc15';
  for (const s of stars) {
    if (s.collected) continue;
    const mx = cx + (s.x - state.pos.x) * scale;
    const my = cy + (s.z - state.pos.z) * scale;
    if (mx < 0 || mx > w || my < 0 || my > h) continue;
    ctx.beginPath();
    ctx.arc(mx, my, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player heading arrow
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.yaw);
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3.5);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// Load Húsavík World (world_meta.json + husavik.glb)
// ============================================================================
async function initWorld() {
  try {
    loadingStatus.textContent = 'Hleð inn kortagögnum af Húsavík...';
    const metaRes = await fetch('assets/world_meta.json', { cache: 'no-store' });
    worldMeta = await metaRes.json();
    progressBar.style.width = '18%';

    loadingStatus.textContent = 'Hleð inn 3D líkani af Húsavík (husavik.glb)...';
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://unpkg.com/three@0.170.0/examples/jsm/libs/draco/gltf/');
    loader.setDRACOLoader(dracoLoader);
    const gltf = await new Promise((resolve, reject) => {
      loader.load(
        'assets/husavik.glb',
        resolve,
        (xhr) => {
          if (xhr.total > 0) {
            const pct = 18 + (xhr.loaded / xhr.total) * 74;
            progressBar.style.width = `${Math.min(92, pct).toFixed(0)}%`;
          }
        },
        reject
      );
    });

    loadingStatus.textContent = 'Set upp götur, brekkur og stökkpalla...';
    progressBar.style.width = '96%';

    // Merge static meshes by (material, castShadow) -> cuts WebGL draw calls from ~4,400 to ~180 (25x faster!)
    const NO_SHADOW_MATS = new Set([
      'Arch_Window_Glass',
      'Arch_Frame_White',
      'Arch_Plinth_Concrete',
      'Mat_Arch_Glass',
    ]);

    function mergeGroupGeos(items) {
      let totalVerts = 0;
      for (let i = 0; i < items.length; i++) {
        const g = items[i].geometry;
        totalVerts += g.index ? g.index.count : g.attributes.position.count;
      }
      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const v = new THREE.Vector3();
      const n = new THREE.Vector3();
      const nMat = new THREE.Matrix3();
      let offset = 0;

      for (let i = 0; i < items.length; i++) {
        const mesh = items[i];
        const g = mesh.geometry;
        const posAttr = g.attributes.position;
        const normAttr = g.attributes.normal;
        const idx = g.index;
        const count = idx ? idx.count : posAttr.count;
        const mat = mesh.matrixWorld;
        nMat.getNormalMatrix(mat);

        for (let k = 0; k < count; k++) {
          const vi = idx ? idx.getX(k) : k;
          v.fromBufferAttribute(posAttr, vi).applyMatrix4(mat);
          positions[offset] = v.x;
          positions[offset + 1] = v.y;
          positions[offset + 2] = v.z;

          if (normAttr) {
            n.fromBufferAttribute(normAttr, vi).applyMatrix3(nMat).normalize();
            normals[offset] = n.x;
            normals[offset + 1] = n.y;
            normals[offset + 2] = n.z;
          } else {
            normals[offset] = 0;
            normals[offset + 1] = 1;
            normals[offset + 2] = 0;
          }
          offset += 3;
        }
      }

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      merged.computeBoundingSphere();
      return merged;
    }

    const model = gltf.scene;
    model.updateMatrixWorld(true);

    const roadMeshes = [];
    const directSceneMeshes = [];
    const mergeBuckets = new Map();

    model.traverse((obj) => {
      if (obj.name) {
        buildingObjectsByName.set(obj.name, obj);
      }
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.name === 'Husavik_Terrain') {
        terrainMesh = obj;
        obj.castShadow = false;
        if (obj.material) obj.material.side = THREE.DoubleSide;
        directSceneMeshes.push(obj);
      } else if (obj.name === 'Husavik_Roads' || (obj.parent && obj.parent.name === 'Husavik_Roads')) {
        roadsMesh = obj;
        obj.userData.isRoad = true;
        obj.castShadow = false;
        if (obj.material) obj.material.side = THREE.DoubleSide;
        roadMeshes.push(obj);
        directSceneMeshes.push(obj);
      } else if (obj.name === 'Husavik_Harbour_Quays') {
        quaysMesh = obj;
        obj.userData.isRoad = true;
        obj.castShadow = false;
        if (obj.material) obj.material.side = THREE.DoubleSide;
        directSceneMeshes.push(obj);
      } else if (
        obj.name === 'Env_Parking' ||
        obj.name === 'Env_Footways' ||
        obj.name === 'Env_Harbor_Piers' ||
        obj.name === 'Env_Harbor_Piers_Lines' ||
        obj.name.startsWith('Env_Roads_')
      ) {
        obj.userData.isRoad = true;
        obj.castShadow = false;
        if (obj.material) obj.material.side = THREE.DoubleSide;
        roadMeshes.push(obj);
        directSceneMeshes.push(obj);
      } else if (
        obj.name === 'Env_Parking_Curbs' ||
        obj.name === 'Env_Parking_Lines' ||
        obj.name === 'Env_Road_Centerlines' ||
        obj.name === 'Env_Pitch_Lines' ||
        obj.name === 'Env_Sports_Pitches' ||
        obj.name === 'Env_Green_Spaces'
      ) {
        obj.castShadow = false;
        if (obj.material) obj.material.side = THREE.DoubleSide;
        directSceneMeshes.push(obj);
      } else if (obj.name === 'Skjalfandi_Sea') {
        seaMesh = obj;
        obj.castShadow = false;
        obj.material = new THREE.MeshStandardMaterial({
          color: 0x0e4f7a,
          roughness: 0.22,
          metalness: 0.35,
        });
        directSceneMeshes.push(obj);
      } else if (obj.material && !Array.isArray(obj.material) && !obj.material.map && obj.geometry && obj.geometry.attributes.position) {
        const castShadow = !NO_SHADOW_MATS.has(obj.material.name);
        const key = `${obj.material.uuid}_${castShadow ? 1 : 0}`;
        let bucket = mergeBuckets.get(key);
        if (!bucket) {
          bucket = { material: obj.material, castShadow, meshes: [] };
          mergeBuckets.set(key, bucket);
        }
        bucket.meshes.push(obj);
      } else {
        directSceneMeshes.push(obj);
      }
    });

    // Add direct meshes (terrain, roads, quays, sea, flat env) preserving world transforms
    const worldGroup = new THREE.Group();
    for (let i = 0; i < directSceneMeshes.length; i++) {
      const m = directSceneMeshes[i];
      if (m !== seaMesh) {
        const clone = new THREE.Mesh(m.geometry, m.material);
        clone.name = m.name;
        clone.userData = m.userData;
        clone.castShadow = m.castShadow;
        clone.receiveShadow = m.receiveShadow;
        m.matrixWorld.decompose(clone.position, clone.quaternion, clone.scale);
        clone.updateMatrix();
        clone.matrixAutoUpdate = false;
        worldGroup.add(clone);
      } else {
        m.matrixWorld.decompose(m.position, m.quaternion, m.scale);
        worldGroup.add(m);
      }
    }

    // Add merged building/prop meshes (1 draw call per material instead of ~4,400!)
    for (const bucket of mergeBuckets.values()) {
      const mergedGeo = mergeGroupGeos(bucket.meshes);
      const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
      mergedMesh.castShadow = bucket.castShadow;
      mergedMesh.receiveShadow = true;
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
      worldGroup.add(mergedMesh);
    }

    scene.add(worldGroup);

    // Order matters: roads & quays checked first, then terrain, then ramps added in spawnWorldProps
    roadMeshes.forEach((m) => rideableMeshes.push(m));
    if (quaysMesh) rideableMeshes.push(quaysMesh);
    if (terrainMesh) rideableMeshes.push(terrainMesh);

    scene.updateMatrixWorld(true);

    // Build 2D spatial grid over roads, quays & terrain (1000x faster than full-mesh raycasting)
    rideableMeshes.forEach((m) => addMeshToGroundGrid(m));

    spawnWorldProps();
    teleportToSpot(0);
    renderer.shadowMap.needsUpdate = true;
    loadSavedFixes();

    progressBar.style.width = '100%';
    state.ready = true;
    hud.classList.remove('hidden');
    loadingScreen.classList.add('fade-out');
    setTimeout(() => loadingScreen.classList.add('hidden'), 500);
  } catch (err) {
    console.error(err);
    loadingStatus.textContent = `Villa við að hlaða Húsavík: ${err.message}`;
  }
}

// ============================================================================
// Main Loop & Resize
// ============================================================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let frameCounter = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.ready) {
    updatePhysics(dt);
    frameCounter++;
    if (frameCounter % 2 === 0) {
      drawMinimap();
      renderer.shadowMap.needsUpdate = true;
    }
    if (seaMesh) {
      seaMesh.position.y = Math.sin(performance.now() * 0.0012) * 0.12;
    }
  }

  renderer.render(scene, camera);
}

initWorld();
animate();

// ============================================================================
// Building Click Picker & Fix Suggestions (POST /api/fixes -> building_fixes.json)
// ============================================================================
const fixModalEl = document.getElementById('fix-modal');
const fixAddressEl = document.getElementById('fix-address');
const fixBuildingIdEl = document.getElementById('fix-building-id');
const fixShotPreviewEl = document.getElementById('fix-shot-preview');
const fixNoteEl = document.getElementById('fix-note');
const fixErrorEl = document.getElementById('fix-error-msg');
const fixSaveBtn = document.getElementById('fix-save-btn');
const fixCancelBtn = document.getElementById('fix-cancel-btn');
const fixCloseX = document.getElementById('fix-close-x');
const fixTagsWrap = document.getElementById('fix-tags');
const fixExistingWrap = document.getElementById('fix-existing-wrap');
const fixExistingList = document.getElementById('fix-existing-list');
const fixesToggleBtn = document.getElementById('fixes-toggle-btn');
const fixesCountEl = document.getElementById('fixes-count');
const fixesDrawerEl = document.getElementById('fixes-drawer');
const fixesDrawerClose = document.getElementById('fixes-drawer-close');
const fixesDrawerList = document.getElementById('fixes-drawer-list');

const pickRaycaster = new THREE.Raycaster();
const pickNdc = new THREE.Vector2();
const pickBox = new THREE.Box3();
const pickMin = new THREE.Vector3();
const pickMax = new THREE.Vector3();

let savedFixes = [];
let selectedBuildingMeta = null;
let selectedScreenshotDataUrl = null;
let highlightMesh = null;
const fixBeaconsGroup = new THREE.Group();
scene.add(fixBeaconsGroup);

function formatBuildingAddress(name) {
  if (!name) return 'Óþekkt hús';
  if (name.startsWith('Husavikurkirkja')) return 'Húsavíkurkirkja';
  if (name.startsWith('Husavikurviti')) return 'Húsavíkurviti';
  if (name.startsWith('F1_') || name.startsWith('F2_')) return 'Fossvellir 2';
  const m = name.match(/^Bldg_\d+_(.+)$/);
  if (m) return m[1].replace(/_/g, ' ');
  return name.replace(/_/g, ' ');
}

function isFixModalOpen() {
  return fixModalEl && !fixModalEl.classList.contains('hidden');
}

function setBuildingHighlight(b) {
  if (highlightMesh) {
    scene.remove(highlightMesh);
    highlightMesh.geometry.dispose();
    highlightMesh.material.dispose();
    highlightMesh = null;
  }
  if (!b) return;
  const dx = Math.max(1.5, b.maxX - b.minX + 0.6);
  const dy = Math.max(1.5, b.maxY - b.minY + 0.6);
  const dz = Math.max(1.5, b.maxZ - b.minZ + 0.6);
  const boxGeo = new THREE.BoxGeometry(dx, dy, dz);
  const edges = new THREE.EdgesGeometry(boxGeo);
  boxGeo.dispose();
  const mat = new THREE.LineBasicMaterial({ color: 0xfacc15, depthTest: false });
  highlightMesh = new THREE.LineSegments(edges, mat);
  highlightMesh.position.set(
    (b.minX + b.maxX) * 0.5,
    (b.minY + b.maxY) * 0.5,
    (b.minZ + b.maxZ) * 0.5
  );
  highlightMesh.renderOrder = 999;
  scene.add(highlightMesh);
}

function rebuildFixBeacons() {
  while (fixBeaconsGroup.children.length > 0) {
    const ch = fixBeaconsGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) ch.material.dispose();
  }
  if (!worldMeta || !worldMeta.buildings) return;
  const byName = new Map(worldMeta.buildings.map((b) => [b.name, b]));
  const seen = new Set();
  const geo = new THREE.OctahedronGeometry(1.1, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  for (const fx of savedFixes) {
    if (seen.has(fx.building)) continue;
    seen.add(fx.building);
    const b = byName.get(fx.building);
    const x = b ? b.cx : (fx.pos ? fx.pos.x : null);
    const z = b ? b.cz : (fx.pos ? fx.pos.z : null);
    const y = b ? b.maxY + 2.8 : (fx.pos ? fx.pos.y + 4.0 : null);
    if (x === null || z === null || y === null) continue;
    const beacon = new THREE.Mesh(geo.clone(), mat.clone());
    beacon.position.set(x, y, z);
    fixBeaconsGroup.add(beacon);
  }
  geo.dispose();
  mat.dispose();
}

function renderFixesUI() {
  if (fixesCountEl) fixesCountEl.textContent = String(savedFixes.length);
  rebuildFixBeacons();
  renderFixesDrawer();
  if (selectedBuildingMeta) renderExistingForSelected();
}

function renderExistingForSelected() {
  if (!selectedBuildingMeta || !fixExistingWrap || !fixExistingList) return;
  const mine = savedFixes.filter((f) => f.building === selectedBuildingMeta.name);
  if (mine.length === 0) {
    fixExistingWrap.classList.add('hidden');
    fixExistingList.innerHTML = '';
    return;
  }
  fixExistingWrap.classList.remove('hidden');
  fixExistingList.innerHTML = '';
  for (const item of mine) {
    const row = document.createElement('div');
    row.className = 'fix-item-row';
    const left = document.createElement('div');
    if (item.tags && item.tags.length > 0) {
      const t = document.createElement('div');
      t.className = 'fix-item-tags';
      t.textContent = item.tags.join(' • ');
      left.appendChild(t);
    }
    const n = document.createElement('div');
    n.textContent = item.note || '(engin textalýsing)';
    left.appendChild(n);
    const del = document.createElement('button');
    del.className = 'fix-item-del';
    del.textContent = '×';
    del.title = 'Eyða tillögu';
    del.addEventListener('click', () => deleteFix(item.id));
    row.appendChild(left);
    row.appendChild(del);
    fixExistingList.appendChild(row);
  }
}

function renderFixesDrawer() {
  if (!fixesDrawerList) return;
  fixesDrawerList.innerHTML = '';
  if (savedFixes.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'drawer-empty';
    empty.textContent = 'Engar tillögur enn. Smelltu á hvaða hús sem er til að bæta við!';
    fixesDrawerList.appendChild(empty);
    return;
  }
  const byName = new Map((worldMeta?.buildings || []).map((b) => [b.name, b]));
  for (const item of [...savedFixes].reverse()) {
    const card = document.createElement('div');
    card.className = 'drawer-item';
    const top = document.createElement('div');
    top.className = 'drawer-item-top';

    const title = document.createElement('span');
    title.className = 'drawer-item-title';
    title.textContent = item.address || formatBuildingAddress(item.building);
    top.appendChild(title);

    const btns = document.createElement('div');
    btns.style.display = 'flex';
    btns.style.gap = '4px';

    const goBtn = document.createElement('button');
    goBtn.className = 'drawer-item-go';
    goBtn.textContent = 'Fara að';
    goBtn.addEventListener('click', () => {
      const b = byName.get(item.building);
      const tx = b ? b.maxX + 6 : (item.pos ? item.pos.x + 6 : 0);
      const tz = b ? b.cz : (item.pos ? item.pos.z : 0);
      const g = sampleGround(tx, tz, 180);
      state.pos.set(tx, g ? g.y + 0.4 : 15, tz);
      state.vel.set(0, 0, 0);
      state.grounded = true;
      if (b) {
        state.yaw = Math.atan2(-(b.cx - tx), -(b.cz - tz));
        setBuildingHighlight(b);
      }
      showToast(`Fór að ${title.textContent}`);
    });
    btns.appendChild(goBtn);

    const delBtn = document.createElement('button');
    delBtn.className = 'fix-item-del';
    delBtn.textContent = '×';
    delBtn.title = 'Eyða';
    delBtn.addEventListener('click', () => deleteFix(item.id));
    btns.appendChild(delBtn);

    top.appendChild(btns);
    card.appendChild(top);

    if (item.tags && item.tags.length > 0) {
      const t = document.createElement('div');
      t.className = 'fix-item-tags';
      t.style.marginTop = '4px';
      t.textContent = item.tags.join(' • ');
      card.appendChild(t);
    }
    if (item.note) {
      const p = document.createElement('div');
      p.style.marginTop = '3px';
      p.style.color = '#cbd5e1';
      p.textContent = item.note;
      card.appendChild(p);
    }
    if (item.screenshotUrl) {
      const img = document.createElement('img');
      img.className = 'drawer-shot';
      img.src = item.screenshotUrl;
      img.alt = title.textContent;
      img.title = 'Opna mynd í nýjum flipa';
      img.addEventListener('click', () => window.open(item.screenshotUrl, '_blank'));
      card.appendChild(img);
    }
    fixesDrawerList.appendChild(card);
  }
}

async function loadSavedFixes() {
  try {
    const res = await fetch('/api/fixes', { cache: 'no-store' });
    if (!res.ok) return;
    savedFixes = await res.json();
    renderFixesUI();
  } catch (err) {
    console.warn('Gat ekki sótt /api/fixes:', err);
  }
}

async function deleteFix(id) {
  try {
    const res = await fetch(`/api/fixes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      savedFixes = savedFixes.filter((f) => f.id !== id);
      renderFixesUI();
      showToast('Tillögu eytt');
    }
  } catch (err) {
    console.error(err);
  }
}

function captureBuildingScreenshot() {
  try {
    // Render synchronously right before reading WebGL canvas so the buffer is populated
    renderer.render(scene, camera);
    const srcCanvas = renderer.domElement;
    const maxW = 1024;
    const scale = Math.min(1, maxW / srcCanvas.width);
    const outW = Math.max(1, Math.round(srcCanvas.width * scale));
    const outH = Math.max(1, Math.round(srcCanvas.height * scale));
    const tmp = document.createElement('canvas');
    tmp.width = outW;
    tmp.height = outH;
    const ctx = tmp.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0, outW, outH);
    return tmp.toDataURL('image/jpeg', 0.86);
  } catch (err) {
    console.warn('Gat ekki tekið skjáskot:', err);
    return null;
  }
}

function openFixModal(buildingMeta) {
  selectedBuildingMeta = buildingMeta;
  for (const k in keys) keys[k] = false;
  state.chargingOllie = false;

  setBuildingHighlight(buildingMeta);
  selectedScreenshotDataUrl = captureBuildingScreenshot();
  if (fixShotPreviewEl) {
    if (selectedScreenshotDataUrl) {
      fixShotPreviewEl.src = selectedScreenshotDataUrl;
      fixShotPreviewEl.style.display = 'block';
    } else {
      fixShotPreviewEl.style.display = 'none';
    }
  }

  fixAddressEl.textContent = formatBuildingAddress(buildingMeta.name);
  fixBuildingIdEl.textContent = buildingMeta.name;
  fixNoteEl.value = '';
  if (fixErrorEl) {
    fixErrorEl.textContent = '';
    fixErrorEl.classList.add('hidden');
  }
  fixTagsWrap.querySelectorAll('.tag-chip').forEach((c) => c.classList.remove('active'));
  renderExistingForSelected();

  fixModalEl.classList.remove('hidden');
  setTimeout(() => fixNoteEl.focus(), 30);
}

function closeFixModal() {
  if (!fixModalEl) return;
  fixModalEl.classList.add('hidden');
  selectedBuildingMeta = null;
  selectedScreenshotDataUrl = null;
  setBuildingHighlight(null);
}

function closeFixesDrawer() {
  if (fixesDrawerEl) fixesDrawerEl.classList.add('hidden');
}

if (fixTagsWrap) {
  fixTagsWrap.querySelectorAll('.tag-chip').forEach((chip) => {
    chip.addEventListener('click', () => chip.classList.toggle('active'));
  });
}

if (fixCancelBtn) fixCancelBtn.addEventListener('click', closeFixModal);
if (fixCloseX) fixCloseX.addEventListener('click', closeFixModal);
if (fixModalEl) {
  fixModalEl.addEventListener('click', (e) => {
    if (e.target === fixModalEl) closeFixModal();
  });
}

if (fixesToggleBtn) {
  fixesToggleBtn.addEventListener('click', () => {
    fixesDrawerEl.classList.toggle('hidden');
    fixesToggleBtn.blur();
  });
}
if (fixesDrawerClose) fixesDrawerClose.addEventListener('click', closeFixesDrawer);

if (fixSaveBtn) {
  fixSaveBtn.addEventListener('click', async () => {
    if (!selectedBuildingMeta) return;
    const tags = Array.from(fixTagsWrap.querySelectorAll('.tag-chip.active')).map((c) => c.dataset.tag);
    const note = fixNoteEl.value.trim();
    if (tags.length === 0 && !note) {
      fixNoteEl.focus();
      showToast('Veldu flokk eða skrifaðu athugasemd', true);
      return;
    }

    const payload = {
      building: selectedBuildingMeta.name,
      address: formatBuildingAddress(selectedBuildingMeta.name),
      tags,
      note,
      pos: {
        x: selectedBuildingMeta.cx,
        y: selectedBuildingMeta.minY,
        z: selectedBuildingMeta.cz,
      },
      screenshotDataUrl: selectedScreenshotDataUrl,
    };

    try {
      if (fixErrorEl) {
        fixErrorEl.textContent = '';
        fixErrorEl.classList.add('hidden');
      }
      fixSaveBtn.disabled = true;
      fixSaveBtn.textContent = 'Vista...';
      const res = await fetch('/api/fixes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      const created = await res.json();
      savedFixes.push(created);
      renderFixesUI();
      showToast(`Vistað: ${payload.address} 🛠`);
      closeFixModal();
    } catch (err) {
      console.error(err);
      if (fixErrorEl) {
        fixErrorEl.textContent = `Villa við vistun: ${err.message}`;
        fixErrorEl.classList.remove('hidden');
      }
      showToast(`Villa: ${err.message}`, true);
    } finally {
      fixSaveBtn.disabled = false;
      fixSaveBtn.textContent = 'Vista tillögu';
    }
  });
}

// Click on any 3D building to open Fix Suggestion modal
let pointerDownX = 0;
let pointerDownY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pointerDownX = e.clientX;
  pointerDownY = e.clientY;
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || !state.ready || isFixModalOpen()) return;
  if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 6) return;
  if (!worldMeta || !worldMeta.buildings) return;

  const rect = renderer.domElement.getBoundingClientRect();
  pickNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pickNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  pickRaycaster.setFromCamera(pickNdc, camera);
  pickRaycaster.near = 0.2;
  pickRaycaster.far = 450;

  // Fast AABB broad-phase against all buildings -> only raycast the 1–5 candidates along the click ray
  const candidates = [];
  const metaByObj = new Map();
  for (let i = 0; i < worldMeta.buildings.length; i++) {
    const b = worldMeta.buildings[i];
    if (b.name === 'Husavik_Harbour_Quays' || b.name.startsWith('Env_')) continue;
    pickMin.set(b.minX, b.minY, b.minZ);
    pickMax.set(b.maxX, b.maxY, b.maxZ);
    pickBox.set(pickMin, pickMax);
    if (pickRaycaster.ray.intersectsBox(pickBox)) {
      const obj = buildingObjectsByName.get(b.name);
      if (obj) {
        candidates.push(obj);
        metaByObj.set(obj, b);
      }
    }
  }
  if (candidates.length === 0) return;

  const hits = pickRaycaster.intersectObjects(candidates, true);
  if (hits.length === 0) return;

  // Walk up parent chain to find the matched building root
  let cur = hits[0].object;
  let matchedMeta = null;
  while (cur) {
    if (metaByObj.has(cur)) {
      matchedMeta = metaByObj.get(cur);
      break;
    }
    cur = cur.parent;
  }
  if (matchedMeta) {
    openFixModal(matchedMeta);
  }
});
