import * as THREE from '../vendor/three.module.js';

// ---------- Konstanten ----------
const TRACK_SAMPLES = 300;
const RIVER_HALF = 12;            // halbe Flussbreite
const LAPS = 2;
const AI_COUNT = 3;
const SAVE_KEY = 'konstantins-car-world-v2';
const KART_COLORS = ['#ff3b3b', '#3b82ff', '#ffd60a', '#34c759', '#ff9500', '#b15cff'];
const AI_NAMES = ['Blitz', 'Turbo', 'Flitzer'];
const ITEM_ICONS = { boost: '🍄', shield: '🛡️', rocket: '🚀', homing: '🎯', egg: '🥚', mine: '💣' };
const ITEM_TYPES = Object.keys(ITEM_ICONS);
const WATER_MAX = 32;         // m/s
const AIR_TIME = 1.0;         // s
const AIR_PEAK = 2.2;         // m
const ROCKET_SPEED = 60;      // m/s
const ROCKET_LIFE = 3.2;      // s
const BOX_RESPAWN = 6;        // s
const PAD_INDICES = [40, 150, 240];
const BOX_INDICES = [20, 70, 120, 170, 220, 270];

// ---------- Hilfsfunktionen ----------
window.__kcwLoaded = true;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const $ = (id) => document.getElementById(id);

function seededRandom(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seededRandom(42);
const randomInRange = (a, b) => a + (b - a) * random();

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
}
const save = { car: KART_COLORS[0], bestLap: null, wins: 0, ...loadSave() };
if (!KART_COLORS.includes(save.car)) save.car = KART_COLORS[0];
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* kein Speicher */ }
}

// ---------- Renderer, Szene, Kamera ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#8fd8ff');
scene.fog = new THREE.Fog('#8fd8ff', 160, 520);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);

scene.add(new THREE.HemisphereLight('#ffffff', '#6a8f3a', 1.1));
const sun = new THREE.DirectionalLight('#fff3d6', 1.1);
sun.position.set(60, 120, 40);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1400, 1400),
  new THREE.MeshStandardMaterial({ color: '#7ed957', roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// ---------- Strecke ----------
const controlPoints = Array.from({ length: 12 }, (_, i) => {
  const t = (i / 12) * Math.PI * 2;
  const r = 150 + 35 * Math.sin(2 * t) + 18 * Math.cos(3 * t);
  return new THREE.Vector3(Math.cos(t) * r * 1.25, 0, Math.sin(t) * r);
});
const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal');
const samples = curve.getSpacedPoints(TRACK_SAMPLES);
samples.pop();
const N = samples.length;
const tangents = samples.map((_, i) =>
  samples[(i + 1) % N].clone().sub(samples[(i - 1 + N) % N]).normalize()
);
const START_HEADING = Math.atan2(tangents[0].x, tangents[0].z);

function buildRibbon(halfWidth, y, material) {
  const positions = [];
  const indices = [];
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    const p = samples[k];
    const t = tangents[k];
    const nx = -t.z, nz = t.x;
    positions.push(p.x - nx * halfWidth, y, p.z - nz * halfWidth);
    positions.push(p.x + nx * halfWidth, y, p.z + nz * halfWidth);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

const sandMat = new THREE.MeshStandardMaterial({ color: '#f2d38a', roughness: 1 });
const waterMat = new THREE.MeshStandardMaterial({ color: '#2b9be0', roughness: 0.25, metalness: 0.05 });
scene.add(buildRibbon(RIVER_HALF + 2.2, 0.02, sandMat));
scene.add(buildRibbon(RIVER_HALF, 0.06, waterMat));

const startLine = new THREE.Mesh(
  new THREE.BoxGeometry(RIVER_HALF * 2, 0.06, 1.2),
  new THREE.MeshStandardMaterial({ color: '#ffffff' })
);
startLine.position.set(samples[0].x, 0.1, samples[0].z);
startLine.rotation.y = START_HEADING;
scene.add(startLine);

function nearestTrack(x, z) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < N; i++) {
    const dx = samples[i].x - x, dz = samples[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bestD) };
}
const distanceToTrack = (x, z) => nearestTrack(x, z).dist;

// Richtungspfeile auf dem Wasser (zeigen die Fahrtrichtung)
const arrowShape = new THREE.Shape();
arrowShape.moveTo(0, 1.8);
arrowShape.lineTo(1.6, 0);
arrowShape.lineTo(0.8, 0);
arrowShape.lineTo(0, 1.0);
arrowShape.lineTo(-0.8, 0);
arrowShape.lineTo(-1.6, 0);
arrowShape.closePath();
const arrowGeo = new THREE.ShapeGeometry(arrowShape);
arrowGeo.rotateX(Math.PI / 2);
const arrowMat = new THREE.MeshStandardMaterial({
  color: '#ffffff', emissive: '#88ccff', transparent: true, opacity: 0.8, side: THREE.DoubleSide
});
for (let i = 5; i < N; i += 12) {
  const arrow = new THREE.Mesh(arrowGeo, arrowMat);
  arrow.position.set(samples[i].x, 0.1, samples[i].z);
  arrow.rotation.y = Math.atan2(tangents[i].x, tangents[i].z);
  scene.add(arrow);
}

// Sprungschanzen (gelbe Pads)
const padMat = new THREE.MeshStandardMaterial({ color: '#ffd60a', emissive: '#7a5b00' });
const pads = PAD_INDICES.map((i) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(RIVER_HALF * 1.6, 0.12, 5), padMat);
  mesh.position.set(samples[i].x, 0.15, samples[i].z);
  mesh.rotation.y = Math.atan2(tangents[i].x, tangents[i].z);
  scene.add(mesh);
  return { x: samples[i].x, z: samples[i].z };
});

// Item-Boxen (rosa Würfel)
const boxMat = new THREE.MeshStandardMaterial({ color: '#ff6ad5', emissive: '#5a0040' });
const boxes = [];
for (const i of BOX_INDICES) {
  for (const lat of [-4, 0, 4]) {
    const t = tangents[i];
    const x = samples[i].x - t.z * lat;
    const z = samples[i].z + t.x * lat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), boxMat);
    mesh.position.set(x, 1.3, z);
    scene.add(mesh);
    boxes.push({ x, z, mesh, cool: 0 });
  }
}

// ---------- Landschaft und Hindernisse ----------
const obstacles = [];

const hillMats = ['#5cbf4a', '#4fae3e', '#6fd45c', '#8bc34a'].map((c) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 1 })
);
for (let i = 0; i < 45; i++) {
  let x, z, tries = 0;
  do {
    x = randomInRange(-600, 600); z = randomInRange(-600, 600); tries++;
  } while (distanceToTrack(x, z) < RIVER_HALF + 30 && tries < 50);
  const hill = new THREE.Mesh(new THREE.SphereGeometry(randomInRange(14, 34), 20, 14), hillMats[i % hillMats.length]);
  hill.position.set(x, 0, z);
  hill.scale.y = randomInRange(0.3, 0.6);
  scene.add(hill);
}

const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b' });
const leafMats = ['#2e8b57', '#3cb371', '#228b22', '#ff8fb1'].map((c) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
);
const trunkGeo = new THREE.CylinderGeometry(0.6, 0.8, 4, 8);
const crownGeo = new THREE.ConeGeometry(3.2, 7, 10);
for (let i = 0; i < 160; i++) {
  let x, z, tries = 0;
  do {
    x = randomInRange(-560, 560); z = randomInRange(-560, 560); tries++;
  } while (distanceToTrack(x, z) < RIVER_HALF + 8 && tries < 50);
  if (distanceToTrack(x, z) < RIVER_HALF + 8) continue;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 2;
  const crown = new THREE.Mesh(crownGeo, leafMats[i % leafMats.length]);
  crown.position.y = 7.5;
  tree.add(trunk, crown);
  tree.position.set(x, 0, z);
  scene.add(tree);
  obstacles.push({ x, z, r: 1.3 });
}

const rockMat = new THREE.MeshStandardMaterial({ color: '#9aa0a6', roughness: 0.9, flatShading: true });
for (let i = 0; i < 40; i++) {
  let x, z, tries = 0;
  do {
    x = randomInRange(-500, 500); z = randomInRange(-500, 500); tries++;
  } while (distanceToTrack(x, z) < RIVER_HALF + 4 && tries < 50);
  if (distanceToTrack(x, z) < RIVER_HALF + 4) continue;
  const s = randomInRange(1.2, 2.6);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
  rock.position.set(x, s * 0.5, z);
  rock.rotation.set(random() * 3, random() * 3, random() * 3);
  scene.add(rock);
  obstacles.push({ x, z, r: s * 0.9 });
}

const crateColors = ['#ff9f1c', '#2ec4b6', '#e71d36', '#6a4c93'];
for (let i = 25; i < N; i += 37) {
  const t = tangents[i];
  const lateral = ((i * 7) % 9) - 4;
  const x = samples[i].x - t.z * lateral;
  const z = samples[i].z + t.x * lateral;
  const buoy = new THREE.Group();
  const buoyBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 1.1, 2.2, 12),
    new THREE.MeshStandardMaterial({ color: crateColors[i % crateColors.length] })
  );
  buoyBody.position.y = 0.3;
  const buoyTop = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  buoyTop.position.y = 1.7;
  buoy.add(buoyBody, buoyTop);
  buoy.position.set(x, 0, z);
  scene.add(buoy);
  obstacles.push({ x, z, r: 1.6 });
}

// ---------- Karts ----------
function buildBoat(color) {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
  const wood = new THREE.MeshStandardMaterial({ color: '#c98b4b', roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2f36' });
  const bumper = new THREE.MeshStandardMaterial({ color: '#ffd60a', emissive: '#4a3a00' });
  const canopy = new THREE.MeshStandardMaterial({ color: '#ffffff' });

  // Rumpf mit spitzem Bug (zeigt nach +z)
  const shape = new THREE.Shape();
  shape.moveTo(-1.3, 0);
  shape.lineTo(1.3, 0);
  shape.lineTo(1.3, 3.0);
  shape.lineTo(0, 4.6);
  shape.lineTo(-1.3, 3.0);
  shape.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.9, -2.3);
  root.add(new THREE.Mesh(hullGeo, paint));

  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 4.2), wood);
  deck.position.set(0, 0.96, -0.1);
  root.add(deck);

  // Sonnendach über dem Heck
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 2.0), canopy);
  roof.position.set(0, 2.2, -1.2);
  root.add(roof);
  for (const [px, pz] of [[-1, -0.2], [1, -0.2], [-1, -2.1], [1, -2.1]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), dark);
    post.position.set(px, 1.5, pz);
    root.add(post);
  }

  // Rammbock am Bug: gelbe Stoßstange
  const bumperGeo = new THREE.CylinderGeometry(0.22, 0.22, 2.8, 12);
  bumperGeo.rotateZ(Math.PI / 2);
  const bumperBar = new THREE.Mesh(bumperGeo, bumper);
  bumperBar.position.set(0, 0.5, 2.5);
  root.add(bumperBar);
  for (const sx of [-1.4, 1.4]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), bumper);
    knob.position.set(sx, 0.5, 2.5);
    root.add(knob);
  }
  return { root, wheels: [] };
}

const rocketGeo = new THREE.CylinderGeometry(0.35, 0.35, 2.2, 10);
rocketGeo.rotateX(Math.PI / 2);
const rocketNoseGeo = new THREE.ConeGeometry(0.35, 0.8, 10);
rocketNoseGeo.rotateX(Math.PI / 2);
const rocketMat = new THREE.MeshStandardMaterial({ color: '#ff3b3b', emissive: '#4a0000' });
const noseMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });

const homingMat = new THREE.MeshStandardMaterial({ color: '#ff9500', emissive: '#4a2a00' });
const eggMat = new THREE.MeshStandardMaterial({ color: '#fff8e7' });
const mineBodyMat = new THREE.MeshStandardMaterial({ color: '#2b2f36' });
const mineRingMat = new THREE.MeshStandardMaterial({ color: '#ffd60a', emissive: '#7a5b00' });

function makeProjectileMesh(kind) {
  if (kind === 'egg') {
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), eggMat);
    egg.scale.set(0.8, 1.1, 0.8);
    const g = new THREE.Group();
    g.add(egg);
    return g;
  }
  if (kind === 'mine') {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.4, 16), mineBodyMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.15, 8, 20), mineRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.25;
    g.add(body, ring);
    return g;
  }
  return makeRocketMesh(kind === 'homing' ? homingMat : rocketMat);
}

function makeRocketMesh(mat = rocketMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(rocketGeo, mat);
  const nose = new THREE.Mesh(rocketNoseGeo, noseMat);
  nose.position.z = 1.5;
  g.add(body, nose);
  return g;
}

let karts = [];
let player = null;
let rockets = [];
let finishOrder = [];
let previewRoot = null;

const game = {
  state: 'menu',        // menu | countdown | racing | finishing | results
  paused: false,
  raceTime: 0,
  cdTimer: 0,
  goTimer: 0,
  playerLap: 1,
  lapStartTime: 0,
  resultsAt: null
};

function createKart({ color, name, isPlayer, grid }) {
  const { root, wheels } = buildBoat(color);
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#7fd7ff', transparent: true, opacity: 0.35 })
  );
  shield.position.y = 1.2;
  shield.visible = false;
  root.add(shield);
  scene.add(root);

  const t0 = tangents[0];
  const lateral = grid % 2 === 0 ? -3.5 : 3.5;
  const back = 5 + Math.floor(grid / 2) * 9;
  const x = samples[0].x - t0.x * back - t0.z * lateral;
  const z = samples[0].z - t0.z * back + t0.x * lateral;
  const startIdx = nearestTrack(x, z).idx;

  return {
    name, isPlayer, color, root, wheels, shield,
    x, z, y: 0, heading: START_HEADING, speed: 0, steer: 0,
    idx: startIdx, prevIdx: startIdx,
    progress: startIdx > N / 2 ? startIdx - N : startIdx,
    onRoad: true, wheelSpin: 0, spinAngle: 0, spinTimer: 0,
    boostTimer: 0, miniBoostTimer: 0, shieldTimer: 0, padCool: 0, air: 0, hitTimer: 0, rammedTimer: 0,
    drifting: false, driftTime: 0, driftDir: 0,
    reverseTimer: 0, reverseSteer: 0, stuckTimer: 0,
    item: null, aiFactor: isPlayer ? 1 : randomInRange(1.0, 1.1), aiItemTimer: randomInRange(0.5, 1.5),
    finished: false, finishTime: 0
  };
}

function clearRace() {
  for (const k of karts) scene.remove(k.root);
  for (const r of rockets) scene.remove(r.mesh);
  karts = [];
  rockets = [];
  finishOrder = [];
  player = null;
}

function buildPreview() {
  if (previewRoot) scene.remove(previewRoot);
  previewRoot = buildBoat(save.car).root;
  previewRoot.position.set(samples[0].x, 0, samples[0].z);
  previewRoot.rotation.y = START_HEADING;
  scene.add(previewRoot);
}

// ---------- Eingabe ----------
const input = { gas: false, brake: false, reverse: false, steer: 0 };
const keys = new Set();
let steerPointer = null;
let steerStartX = 0;

const steerZone = $('steerZone');
const steerKnob = $('steerKnob');

steerZone.addEventListener('pointerdown', (e) => {
  if (steerPointer !== null) return;
  steerPointer = e.pointerId;
  steerStartX = e.clientX;
  steerZone.setPointerCapture(e.pointerId);
  e.preventDefault();
});
steerZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== steerPointer) return;
  input.steer = clamp((e.clientX - steerStartX) / 70, -1, 1);
});
const endSteer = (e) => {
  if (e.pointerId !== steerPointer) return;
  steerPointer = null;
  input.steer = 0;
};
steerZone.addEventListener('pointerup', endSteer);
steerZone.addEventListener('pointercancel', endSteer);
steerZone.addEventListener('lostpointercapture', endSteer);

function holdButton(el, key) {
  const down = (e) => {
    e.preventDefault();
    input[key] = true;
    el.classList.add('active');
    el.setPointerCapture(e.pointerId);
  };
  const up = () => { input[key] = false; el.classList.remove('active'); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
holdButton($('gasBtn'), 'gas');
holdButton($('brakeBtn'), 'brake');
holdButton($('reverseBtn'), 'reverse');

$('itemBtn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (game.state === 'racing') useItem(player);
});

function playerControls() {
  const keySteer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
                 - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  return {
    steer: clamp(input.steer + keySteer, -1, 1),
    gas: input.gas || keys.has('ArrowUp') || keys.has('KeyW'),
    brake: input.brake || keys.has('ArrowDown') || keys.has('KeyS'),
    reverse: input.reverse || keys.has('KeyX')
  };
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if ((e.code === 'Space' || e.code === 'KeyE') && game.state === 'racing') useItem(player);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// ---------- Menü, Pause, Ergebnis ----------
const menuEl = $('menu');
const pauseEl = $('pause');
const resultsEl = $('results');
const resultList = $('resultList');
const countdownEl = $('countdown');
const colorRow = $('colorRow');
const menuStats = $('menuStats');

function renderMenu() {
  colorRow.innerHTML = '';
  for (const c of KART_COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch' + (c === save.car ? ' selected' : '');
    b.style.background = c;
    b.setAttribute('aria-label', 'Farbe wählen');
    b.addEventListener('click', () => {
      save.car = c;
      persist();
      buildPreview();
      renderMenu();
    });
    colorRow.appendChild(b);
  }
  menuStats.textContent = `Beste Rundenzeit: ${save.bestLap ? save.bestLap.toFixed(1) + ' s' : '–'} · Siege: ${save.wins}`;
}

function hideOverlays() {
  menuEl.classList.add('hidden');
  pauseEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
}

function showMenu() {
  clearRace();
  game.state = 'menu';
  game.paused = false;
  hideOverlays();
  buildPreview();
  renderMenu();
  menuEl.classList.remove('hidden');
}

function startRace() {
  clearRace();
  hideOverlays();
  const others = KART_COLORS.filter((c) => c !== save.car).sort(() => Math.random() - 0.5);
  player = createKart({ color: save.car, name: 'Du', isPlayer: true, grid: 0 });
  karts = [player];
  for (let i = 0; i < AI_COUNT; i++) {
    karts.push(createKart({ color: others[i], name: AI_NAMES[i], isPlayer: false, grid: i + 1 }));
  }
  if (previewRoot) { scene.remove(previewRoot); previewRoot = null; }
  for (const b of boxes) b.cool = 0;
  game.raceTime = 0;
  game.cdTimer = 3;
  game.goTimer = 0;
  game.playerLap = 1;
  game.lapStartTime = 0;
  game.resultsAt = null;
  game.paused = false;
  game.state = 'countdown';
}

function setPaused(value) {
  if (!['countdown', 'racing', 'finishing'].includes(game.state)) return;
  game.paused = value;
  pauseEl.classList.toggle('hidden', !value);
}
function togglePause() { setPaused(!game.paused); }

function ranking() {
  const rest = karts.filter((k) => !k.finished).sort((a, b) => b.progress - a.progress);
  return [...finishOrder, ...rest];
}

function recordLap(seconds) {
  if (save.bestLap === null || seconds < save.bestLap) {
    save.bestLap = seconds;
    persist();
  }
}

function showResults() {
  game.state = 'results';
  const order = ranking();
  if (order[0] === player) { save.wins += 1; persist(); }
  resultList.innerHTML = order.map((k, i) =>
    `<li><i style="background:${k.color}"></i><span>${i + 1}.</span> ${k.name}` +
    (k.finished ? ` · ${k.finishTime.toFixed(1)} s` : '') + `</li>`
  ).join('');
  resultsEl.classList.remove('hidden');
}

$('startBtn').addEventListener('click', startRace);
$('pauseBtn').addEventListener('click', togglePause);
$('resumeBtn').addEventListener('click', () => setPaused(false));
$('restartBtn').addEventListener('click', startRace);
$('menuBtn').addEventListener('click', showMenu);
$('menuBtn2').addEventListener('click', showMenu);
$('againBtn').addEventListener('click', startRace);
$('resetBtn').addEventListener('click', () => {
  if (['countdown', 'racing', 'finishing'].includes(game.state)) startRace();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});

// ---------- Items ----------
function useItem(k) {
  if (!k || !k.item) return;
  const type = k.item;
  k.item = null;
  if (type === 'boost') k.boostTimer = 1.6;
  if (type === 'shield') k.shieldTimer = 6;
  if (['rocket', 'homing', 'egg', 'mine'].includes(type)) launchProjectile(k, type);
}

function launchProjectile(owner, kind) {
  const h = owner.heading;
  if (kind === 'mine') {
    const x = owner.x - Math.sin(h) * 3;
    const z = owner.z - Math.cos(h) * 3;
    const mesh = makeProjectileMesh('mine');
    mesh.position.set(x, 0.3, z);
    scene.add(mesh);
    rockets.push({ kind, owner, mesh, x, z, heading: h, speed: 0, life: 10, armed: 1.5, height: 0.3 });
    return;
  }
  const backwards = kind === 'egg';
  const dir = backwards ? h + Math.PI : h;
  const speed = kind === 'egg' ? 35 : kind === 'homing' ? 45 : ROCKET_SPEED;
  const life = kind === 'egg' ? 2.5 : kind === 'homing' ? 4 : ROCKET_LIFE;
  const x = owner.x + Math.sin(dir) * 4;
  const z = owner.z + Math.cos(dir) * 4;
  const mesh = makeProjectileMesh(kind);
  mesh.position.set(x, 1.2, z);
  scene.add(mesh);
  rockets.push({ kind, owner, mesh, x, z, heading: dir, speed, life, armed: 0, height: 1.2 });
}

function forwardDot(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.1) return { d, dot: 0 };
  return { d, dot: (dx * Math.sin(from.heading) + dz * Math.cos(from.heading)) / d };
}

// ---------- KI ----------
function aiControl(k, dt) {
  // Notbremse: steckt der Gegner fest, fährt er kurz rückwärts
  if (k.reverseTimer > 0) {
    k.reverseTimer -= dt;
    return { steer: -k.reverseSteer, gas: false, brake: false, reverse: true };
  }
  const look = Math.round(12 + k.speed * 0.35);
  const target = samples[(k.idx + look) % N];
  // Verfolgung: Ist der Spieler in der Nähe, fahren die Gegner direkt auf ihn zu
  let tx = target.x, tz = target.z;
  if (player && player !== k && !player.finished && Math.hypot(player.x - k.x, player.z - k.z) < 25) {
    tx = player.x;
    tz = player.z;
  }
  const desired = Math.atan2(tx - k.x, tz - k.z);
  const err = wrapAngle(desired - k.heading);
  const steer = clamp(-err * 2.4, -1, 1);
  const gas = !k.finished && (Math.abs(err) < 1.1 || k.speed < 12);
  if (gas && k.speed < 2) {
    k.stuckTimer = (k.stuckTimer || 0) + dt;
    if (k.stuckTimer > 1.5) {
      k.stuckTimer = 0;
      k.reverseTimer = 1.0;
      k.reverseSteer = steer;
    }
  } else {
    k.stuckTimer = 0;
  }

  if (k.item) {
    k.aiItemTimer -= dt;
    if (k.aiItemTimer <= 0) {
      k.aiItemTimer = 0.5;
      const ahead = karts.some((o) => {
        if (o === k || o.finished) return false;
        const f = forwardDot(k, o);
        return f.d < 40 && f.dot > 0.9;
      });
      const behind = karts.some((o) => {
        if (o === k) return false;
        const f = forwardDot(k, o);
        return f.d < 20 && f.dot < -0.5;
      });
      const near = karts.some((o) => {
        if (o === k) return false;
        return Math.hypot(o.x - k.x, o.z - k.z) < 12;
      });
      if ((k.item === 'rocket' || k.item === 'homing') && (ahead || Math.random() < 0.25)) useItem(k);
      else if (k.item === 'egg' && (behind || Math.random() < 0.12)) useItem(k);
      else if (k.item === 'mine' && (near || Math.random() < 0.12)) useItem(k);
      else if (k.item === 'shield' && (behind || Math.random() < 0.1)) useItem(k);
      else if (k.item === 'boost' && Math.random() < 0.5) useItem(k);
    }
  }
  return { steer, gas, brake: false };
}

// ---------- Physik ----------
function updateKart(k, dt, ctrl) {
  k.boostTimer = Math.max(0, k.boostTimer - dt);
  k.miniBoostTimer = Math.max(0, k.miniBoostTimer - dt);
  k.shieldTimer = Math.max(0, k.shieldTimer - dt);
  k.padCool = Math.max(0, k.padCool - dt);
  k.hitTimer = Math.max(0, k.hitTimer - dt);
  k.rammedTimer = Math.max(0, k.rammedTimer - dt);

  const near = nearestTrack(k.x, k.z);
  let d = near.idx - k.prevIdx;
  if (d < -N / 2) d += N;
  if (d > N / 2) d -= N;
  k.progress += d;
  k.prevIdx = near.idx;
  k.idx = near.idx;
  k.onRoad = near.dist < RIVER_HALF + 1.5;

  let c = ctrl;
  if (k.spinTimer > 0) {
    k.spinTimer -= dt;
    k.spinAngle += 14 * dt;
    k.speed = Math.max(0, k.speed - 25 * dt);
    c = { steer: 0, gas: false, brake: false };
    if (k.spinTimer <= 0) { k.spinTimer = 0; k.spinAngle = 0; }
  }

  const boosted = k.boostTimer > 0 || k.miniBoostTimer > 0;
  const maxSpeed = WATER_MAX * k.aiFactor * (boosted ? 1.25 : 1);

  // Drift: Bremse + Lenken, beim Loslassen Extra-Schub
  if (!k.drifting && c.brake && Math.abs(c.steer) > 0.4 && k.speed > 12) {
    k.drifting = true;
    k.driftDir = Math.sign(c.steer);
    k.driftTime = 0;
  }
  if (k.drifting && (!c.brake || Math.abs(c.steer) < 0.2)) {
    if (k.driftTime > 0.9) k.miniBoostTimer = 1.0;
    k.drifting = false;
    k.driftTime = 0;
  }
  if (k.drifting) {
    k.driftTime += dt;
    k.speed -= 3 * dt;
  }

  // Beschleunigung, Bremse, Rollen
  if (c.gas) k.speed += (k.boostTimer > 0 ? 34 : 22) * dt;
  else if (k.speed > 0) k.speed -= 5 * dt;
  else k.speed += 5 * dt;                       // Rollen: zurück zum Stillstand
  if (c.brake && !k.drifting && k.speed > 0) k.speed = Math.max(0, k.speed - 38 * dt);
  if (c.reverse) k.speed -= (k.speed > 0.5 ? 38 : 14) * dt;
  if (k.speed > maxSpeed) k.speed = Math.max(maxSpeed, k.speed - 15 * dt);
  k.speed = clamp(k.speed, -10, 60);

  // Lenkung (positiv = rechts)
  let steer = clamp(c.steer, -1, 1);
  if (k.drifting) steer = clamp(steer * 0.6 + k.driftDir * 0.55, -1, 1);
  k.steer += (steer - k.steer) * Math.min(1, dt * 7);
  const turnRate = 2.0 * Math.min(Math.abs(k.speed) / 8, 1) * (k.drifting ? 1.5 : 1);
  k.heading -= k.steer * turnRate * dt;

  k.x += Math.sin(k.heading) * k.speed * dt;
  k.z += Math.cos(k.heading) * k.speed * dt;
  k.wheelSpin += (k.speed * dt) / 0.62;

  // Hindernisse
  for (const ob of obstacles) {
    const dx = k.x - ob.x, dz = k.z - ob.z;
    const dd = Math.hypot(dx, dz);
    const minD = ob.r + 1.4;
    if (dd < minD && dd > 0.001) {
      const push = minD - dd;
      k.x += (dx / dd) * push;
      k.z += (dz / dd) * push;
      if (k.speed > 8) k.hitTimer = 0.25;
      k.speed *= 0.35;
    }
  }

  // Ufer: weiche Bande. Beim Aufprall verliert das Boot Tempo, und die Fahrtrichtung
  // dreht sich langsam zurück in den Fluss, ohne abrupten Richtungswechsel.
  {
    const t = tangents[near.idx];
    const nx = -t.z, nz = t.x;
    const sp = samples[near.idx];
    const lat = (k.x - sp.x) * nx + (k.z - sp.z) * nz;
    const limit = RIVER_HALF - 1.2;
    if (Math.abs(lat) > limit) {
      const side = Math.sign(lat);
      const back = (lat - side * limit) * Math.min(1, dt * 5);
      k.x -= nx * back;
      k.z -= nz * back;
      const dir = Math.sign(k.speed) || 1;
      const vx = Math.sin(k.heading) * k.speed;
      const vz = Math.cos(k.heading) * k.speed;
      const vn = vx * nx + vz * nz;
      if (vn * side > 0) {
        k.speed *= 0.9;
        if (k.isPlayer) k.hitTimer = 0.2;
      }
      // Sanfte Lenkhilfe: die Fahrtrichtung zeigt langsam wieder entlang des Flusses
      const target = dir > 0 ? Math.atan2(t.x, t.z) : Math.atan2(-t.x, -t.z);
      k.heading += wrapAngle(target - k.heading) * Math.min(1, dt * 2.5);
    }
  }

  // Sprung
  if (k.air > 0) {
    k.air = Math.max(0, k.air - dt);
    const t = 1 - k.air / AIR_TIME;
    k.y = 4 * AIR_PEAK * t * (1 - t);
  } else {
    k.y = 0;
    if (k.padCool <= 0) {
      for (const p of pads) {
        if (Math.hypot(k.x - p.x, k.z - p.z) < 3.2) {
          k.air = AIR_TIME;
          k.padCool = 1.2;
          k.speed = Math.max(k.speed, 28);
          break;
        }
      }
    }
  }

  k.shield.visible = k.shieldTimer > 0;
}

function hitKart(k) {
  if (k.shieldTimer > 0) {
    k.shieldTimer = 0;
    return;
  }
  k.spinTimer = 1.4;
  k.speed = 0;
}

function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.life -= dt;
    r.armed -= dt;
    if (r.kind === 'homing') {
      // Zielrakete: dreht zum nächsten Gegner in der Nähe
      let best = null, bestD = 60;
      for (const k of karts) {
        if (k === r.owner || k.finished) continue;
        const d = Math.hypot(k.x - r.x, k.z - r.z);
        if (d < bestD) { bestD = d; best = k; }
      }
      if (best) {
        const desired = Math.atan2(best.x - r.x, best.z - r.z);
        r.heading += clamp(wrapAngle(desired - r.heading), -2.5 * dt, 2.5 * dt);
      }
    }
    r.x += Math.sin(r.heading) * r.speed * dt;
    r.z += Math.cos(r.heading) * r.speed * dt;
    r.mesh.position.set(r.x, r.height, r.z);
    r.mesh.rotation.y = r.heading;

    let done = r.life <= 0;
    const radius = r.kind === 'mine' ? 2.2 : 2.6;
    const mineArmed = r.kind === 'mine' && r.armed > 0;
    if (!mineArmed) {
      for (const k of karts) {
        if (k === r.owner || k.spinTimer > 0) continue;
        if (Math.hypot(k.x - r.x, k.z - r.z) < radius) {
          hitKart(k);
          if (k.isPlayer) k.hitTimer = 0.3;
          done = true;
          break;
        }
      }
    }
    if (!done && r.speed > 0) {
      for (const ob of obstacles) {
        if (Math.hypot(ob.x - r.x, ob.z - r.z) < ob.r + 0.5) { done = true; break; }
      }
    }
    if (done) {
      scene.remove(r.mesh);
      rockets.splice(i, 1);
    }
  }
}

function updateRace(dt) {
  if (game.state === 'countdown') {
    game.cdTimer -= dt;
    if (game.cdTimer <= 0) {
      game.state = 'racing';
      game.goTimer = 1;
    }
    return;
  }
  if (game.state !== 'racing' && game.state !== 'finishing') return;

  if (game.goTimer > 0) game.goTimer -= dt;
  game.raceTime += dt;

  for (const k of karts) {
    let c;
    if (!k.isPlayer) c = aiControl(k, dt);
    else c = k.finished ? { steer: 0, gas: false, brake: false } : playerControls();
    updateKart(k, dt, c);
  }

  // Kollision zwischen Karts
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      const minD = 3;
      if (d < minD && d > 0.001) {
        const push = (minD - d) / 2;
        a.x -= (dx / d) * push; a.z -= (dz / d) * push;
        b.x += (dx / d) * push; b.z += (dz / d) * push;
        const diff = a.speed - b.speed;
        if (Math.abs(diff) > 6) {
          // Der schnellere Wagen rammt den langsameren
          const victim = diff > 0 ? b : a;
          const rammer = diff > 0 ? a : b;
          if (victim.rammedTimer <= 0) {
            victim.spinTimer = Math.max(victim.spinTimer, 0.9);
            victim.speed *= 0.4;
            victim.rammedTimer = 1.5;
            if (victim.isPlayer) victim.hitTimer = 0.3;
            rammer.speed *= 0.93;
          }
        } else {
          a.speed *= 0.97;
          b.speed *= 0.97;
        }
      }
    }
  }

  // Item-Boxen
  for (const b of boxes) {
    b.cool = Math.max(0, b.cool - dt);
    b.mesh.visible = b.cool <= 0;
    b.mesh.rotation.y += dt * 1.5;
    if (b.cool > 0) continue;
    for (const k of karts) {
      if (k.item) continue;
      if (Math.hypot(k.x - b.x, k.z - b.z) < 3) {
        k.item = ITEM_TYPES[Math.floor(Math.random() * ITEM_TYPES.length)];
        b.cool = BOX_RESPAWN;
        break;
      }
    }
  }

  updateRockets(dt);

  // Rundenwechsel und Ziel
  const lapNum = clamp(Math.floor(player.progress / N) + 1, 1, LAPS);
  if (lapNum > game.playerLap) {
    recordLap(game.raceTime - game.lapStartTime);
    game.lapStartTime = game.raceTime;
    game.playerLap = lapNum;
  }
  for (const k of karts) {
    if (!k.finished && k.progress >= LAPS * N) {
      k.finished = true;
      k.finishTime = game.raceTime;
      finishOrder.push(k);
      if (k.isPlayer) {
        recordLap(game.raceTime - game.lapStartTime);
        game.state = 'finishing';
        game.resultsAt = game.raceTime + 1.5;
      }
    }
  }
  if (game.resultsAt !== null && game.raceTime >= game.resultsAt) showResults();
}

// ---------- Kamera und Darstellung ----------
const forward = new THREE.Vector3();
const desired = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

function updateCamera(dt, now) {
  if (game.state === 'menu') {
    const a = now * 0.0003;
    camera.position.set(samples[0].x + Math.sin(a) * 12, 5, samples[0].z + Math.cos(a) * 12);
    camera.lookAt(samples[0].x, 1.5, samples[0].z);
    return;
  }
  if (!player) return;
  forward.set(Math.sin(player.heading), 0, Math.cos(player.heading));
  desired.set(player.x, 0, player.z).addScaledVector(forward, -9.5);
  desired.y = 5.2 + player.y;
  camera.position.lerp(desired, Math.min(1, dt * 5));
  if (player.hitTimer > 0) {
    camera.position.x += (Math.random() - 0.5) * 0.4;
    camera.position.y += (Math.random() - 0.5) * 0.3;
  }
  lookTarget.set(player.x + forward.x * 4, 1.6 + player.y, player.z + forward.z * 4);
  camera.lookAt(lookTarget);

  const targetFov = 60 + (player.speed / WATER_MAX) * 10 + (player.boostTimer > 0 ? 8 : 0);
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
}

function updateVisuals(dt) {
  for (const k of karts) {
    k.root.position.set(k.x, k.y, k.z);
    k.root.rotation.y = k.heading + k.spinAngle;
    k.wheels.forEach((w) => (w.rotation.x = k.wheelSpin));
  }
  for (const r of rockets) r.mesh.rotation.y = r.heading;
}

const itemBtn = $('itemBtn');
const hud = {
  speed: $('speed'),
  item: $('item'),
  pos: $('pos'),
  lap: $('lapInfo'),
  time: $('raceTime')
};
let hudTimer = 0;

function updateHud(now, force = false) {
  if (!force && now - hudTimer < 100) return;
  hudTimer = now;
  if (!player) return;
  hud.speed.textContent = Math.round(player.speed * 3.6);
  hud.item.textContent = player.item ? ITEM_ICONS[player.item] : '–';
  itemBtn.textContent = player.item ? ITEM_ICONS[player.item] : '';
  if (game.state === 'menu') {
    hud.pos.textContent = '';
    hud.lap.textContent = '';
    hud.time.textContent = '';
    return;
  }
  hud.pos.textContent = `${ranking().indexOf(player) + 1}. Platz`;
  hud.lap.textContent = `Runde ${Math.min(game.playerLap, LAPS)}/${LAPS}`;
  hud.time.textContent = `${game.raceTime.toFixed(1)} s`;
}

function updateCountdownLabel() {
  if (game.state === 'countdown') {
    countdownEl.textContent = Math.ceil(game.cdTimer);
    countdownEl.classList.remove('hidden');
  } else if (game.state === 'racing' && game.goTimer > 0) {
    countdownEl.textContent = 'LOS!';
    countdownEl.classList.remove('hidden');
  } else {
    countdownEl.classList.add('hidden');
  }
}

// ---------- Schleife ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!game.paused) updateRace(dt);
  updateVisuals(dt);
  updateCamera(dt, now);
  updateCountdownLabel();
  updateHud(now);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- Start ----------
if (new URLSearchParams(window.location.search).has('auto')) {
  startRace();
} else {
  showMenu();
}
requestAnimationFrame(frame);
