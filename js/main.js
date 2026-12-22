import * as THREE from 'three';

// ---------- Konstanten ----------
const TRACK_SAMPLES = 300;
const ROAD_HALF = 7;              // halbe Straßenbreite in Metern
const MAX_SPEED_ROAD = 34;        // m/s
const MAX_SPEED_GRASS = 14;       // m/s
const SAVE_KEY = 'konstantins-car-world-v1';
const CAR_COLORS = ['#ff3b3b', '#3b82ff', '#ffd60a', '#34c759', '#ff9500', '#b15cff'];

// ---------- Hilfsfunktionen ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function seededRandom(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seededRandom(42);

function loadSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
}
function writeSave(data) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* Speicher nicht verfügbar */ }
}
const save = loadSave();

// ---------- Renderer, Szene, Kamera ----------
const canvas = document.getElementById('scene');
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

// ---------- Ground ----------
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
samples.pop(); // letzter Punkt = erster Punkt
const N = samples.length;
const tangents = samples.map((_, i) =>
  samples[(i + 1) % N].clone().sub(samples[(i - 1 + N) % N]).normalize()
);

// Band entlang der Strecke erzeugen (Straße, Randstreifen)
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

scene.add(buildRibbon(ROAD_HALF + 1.2, 0.03, new THREE.MeshStandardMaterial({ color: '#ff4d6d' })));
scene.add(buildRibbon(ROAD_HALF, 0.06, new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 0.9 })));

// Mittelstreifen
const dashMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
const dashGeo = new THREE.BoxGeometry(0.5, 0.05, 4);
for (let i = 0; i < N; i += 6) {
  const dash = new THREE.Mesh(dashGeo, dashMat);
  dash.position.set(samples[i].x, 0.08, samples[i].z);
  dash.rotation.y = Math.atan2(tangents[i].x, tangents[i].z);
  scene.add(dash);
}

// Startlinie
const startLine = new THREE.Mesh(
  new THREE.BoxGeometry(ROAD_HALF * 2, 0.06, 1.2),
  new THREE.MeshStandardMaterial({ color: '#ffffff' })
);
startLine.position.set(samples[0].x, 0.1, samples[0].z);
startLine.rotation.y = Math.atan2(tangents[0].x, tangents[0].z);
scene.add(startLine);

// Nächster Streckenpunkt (Index + Abstand)
function nearestTrack(x, z) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < N; i++) {
    const dx = samples[i].x - x, dz = samples[i].z - z;
    const d = dx * dx + dz * dz;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bestD) };
}

// Abstand zur Strecke (für Platzierung von Deko)
function distanceToTrack(x, z) { return nearestTrack(x, z).dist; }

// ---------- Landschaft ----------
const obstacles = []; // {x, z, r} für Kollision
const randomInRange = (a, b) => a + (b - a) * random();

// Hügel
const hillMats = ['#5cbf4a', '#4fae3e', '#6fd45c', '#8bc34a'].map(c =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 1 })
);
for (let i = 0; i < 45; i++) {
  let x, z, tries = 0;
  do {
    x = randomInRange(-600, 600); z = randomInRange(-600, 600); tries++;
  } while (distanceToTrack(x, z) < ROAD_HALF + 30 && tries < 50);
  const r = randomInRange(14, 34);
  const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), hillMats[i % hillMats.length]);
  hill.position.set(x, 0, z);
  hill.scale.y = randomInRange(0.3, 0.6);
  scene.add(hill);
}

// Bäume
const trunkMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b' });
const leafMats = ['#2e8b57', '#3cb371', '#228b22', '#ff8fb1'].map(c =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
);
const trunkGeo = new THREE.CylinderGeometry(0.6, 0.8, 4, 8);
const crownGeo = new THREE.ConeGeometry(3.2, 7, 10);
for (let i = 0; i < 160; i++) {
  let x, z, tries = 0;
  do {
    x = randomInRange(-560, 560); z = randomInRange(-560, 560); tries++;
  } while (distanceToTrack(x, z) < ROAD_HALF + 8 && tries < 50);
  if (distanceToTrack(x, z) < ROAD_HALF + 8) continue;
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

// Felsen als Hindernisse
const rockMat = new THREE.MeshStandardMaterial({ color: '#9aa0a6', roughness: 0.9, flatShading: true });
for (let i = 0; i < 40; i++) {
  let x, z, tries = 0;
  do {
    x = randomInRange(-500, 500); z = randomInRange(-500, 500); tries++;
  } while (distanceToTrack(x, z) < ROAD_HALF + 4 && tries < 50);
  if (distanceToTrack(x, z) < ROAD_HALF + 4) continue;
  const s = randomInRange(1.2, 2.6);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
  rock.position.set(x, s * 0.5, z);
  rock.rotation.set(random() * 3, random() * 3, random() * 3);
  scene.add(rock);
  obstacles.push({ x, z, r: s * 0.9 });
}

// Kisten auf der Straße (Hindernisse)
const crateColors = ['#ff9f1c', '#2ec4b6', '#e71d36', '#6a4c93'];
for (let i = 25; i < N; i += 37) {
  const t = tangents[i];
  const lateral = ((i * 7) % 9) - 4;                  // -4..4 Meter seitlich
  const x = samples[i].x - t.z * lateral;
  const z = samples[i].z + t.x * lateral;
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.2, 2.2),
    new THREE.MeshStandardMaterial({ color: crateColors[i % crateColors.length] })
  );
  crate.position.set(x, 1.1, z);
  crate.rotation.y = random() * Math.PI;
  scene.add(crate);
  obstacles.push({ x, z, r: 1.6 });
}

// Münzen entlang der Mittellinie
const coinGeo = new THREE.TorusGeometry(0.7, 0.22, 10, 20);
const coinMat = new THREE.MeshStandardMaterial({ color: '#ffd60a', metalness: 0.6, roughness: 0.3, emissive: '#7a5b00' });
const coins = [];
for (let i = 3; i < N; i += 8) {
  const mesh = new THREE.Mesh(coinGeo, coinMat);
  mesh.position.set(samples[i].x, 1.4, samples[i].z);
  scene.add(mesh);
  coins.push({ mesh, x: samples[i].x, z: samples[i].z, got: false });
}

// ---------- Auto ----------
function buildCar(color) {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: '#222831' });
  const glass = new THREE.MeshStandardMaterial({ color: '#a7e8ff', roughness: 0.1, metalness: 0.2 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#fff7a1', emissive: '#ffe066' });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.75, 4.2), paint);
  body.position.y = 0.9;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 2.0), glass);
  cabin.position.set(0, 1.6, -0.2);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.6), paint);
  spoiler.position.set(0, 1.75, -2.0);
  root.add(body, cabin, spoiler);

  for (const sx of [-0.7, 0.7]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), dark);
    post.position.set(sx, 1.45, -1.95);
    root.add(post);
  }
  for (const sx of [-0.7, 0.7]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), lightMat);
    light.position.set(sx, 1.0, 2.12);
    root.add(light);
  }

  // Räder: Geometrie vorab liegend ausrichten, Drehung über rotation.x
  const wheelGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.55, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [wx, wz] of [[-1.25, 1.4], [1.25, 1.4], [-1.25, -1.4], [1.25, -1.4]]) {
    const w = new THREE.Mesh(wheelGeo, dark);
    w.position.set(wx, 0.62, wz);
    root.add(w);
    wheels.push(w);
  }
  return { root, wheels };
}

const carColor = CAR_COLORS.includes(save.car) ? save.car : CAR_COLORS[0];
const carModel = buildCar(carColor);
scene.add(carModel.root);

const START = { x: samples[0].x, z: samples[0].z, heading: Math.atan2(tangents[0].x, tangents[0].z) };

const car = {
  x: START.x, z: START.z, heading: START.heading,
  speed: 0, steer: 0, onRoad: true, hitTimer: 0
};

// ---------- Zustand ----------
const state = {
  paused: false,
  coins: 0,
  completedLaps: 0,
  lapStart: performance.now(),
  lastLap: null,
  bestLap: save.bestLap ?? null,
  prevIdx: 0
};

// ---------- Eingabe ----------
const input = { gas: false, brake: false, steer: 0 };
const keys = new Set();
let steerPointer = null;
let steerStartX = 0;

const steerZone = document.getElementById('steerZone');
const steerKnob = document.getElementById('steerKnob');

steerZone.addEventListener('pointerdown', (e) => {
  if (steerPointer !== null) return;
  steerPointer = e.pointerId;
  steerStartX = e.clientX;
  steerZone.setPointerCapture(e.pointerId);
  e.preventDefault();
});
steerZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== steerPointer) return;
  input.steer = clamp((e.clientX - steerStartX) / 80, -1, 1);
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
  const up = () => {
    input[key] = false;
    el.classList.remove('active');
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
holdButton(document.getElementById('gasBtn'), 'gas');
holdButton(document.getElementById('brakeBtn'), 'brake');

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// ---------- Pause, Reset ----------
const pauseOverlay = document.getElementById('pause');

// Pause friert die Rundenzeit ein: beim Fortsetzen wird die Pausenzeit herausgerechnet.
let pauseStartedAt = null;
function setPaused(value) {
  if (value && !state.paused) pauseStartedAt = performance.now();
  if (!value && state.paused && pauseStartedAt !== null) {
    state.lapStart += performance.now() - pauseStartedAt;
    pauseStartedAt = null;
  }
  state.paused = value;
  pauseOverlay.classList.toggle('hidden', !value);
}
function togglePause() { setPaused(!state.paused); }

function resetCar() {
  car.x = START.x; car.z = START.z; car.heading = START.heading;
  car.speed = 0; car.steer = 0; car.hitTimer = 0;
  state.prevIdx = 0;
  if (state.paused) { pauseStartedAt = null; }
  state.lapStart = performance.now();
  setPaused(false);
}

document.getElementById('pauseBtn').addEventListener('click', togglePause);
document.getElementById('resumeBtn').addEventListener('click', () => setPaused(false));
document.getElementById('resetBtn').addEventListener('click', resetCar);
document.getElementById('resetBtn2').addEventListener('click', resetCar);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});

// ---------- HUD ----------
const hud = {
  speed: document.getElementById('speed'),
  coins: document.getElementById('coins'),
  laps: document.getElementById('laps'),
  lapTime: document.getElementById('lapTime'),
  best: document.getElementById('best')
};
let hudTimer = 0;

function formatBest() {
  return state.bestLap === null ? '–' : (state.bestLap / 1000).toFixed(1) + ' s';
}
hud.best.textContent = formatBest();

function updateHud(now, force = false) {
  if (!force && now - hudTimer < 100) return;
  hudTimer = now;
  hud.speed.textContent = Math.round(car.speed * 3.6);
  hud.coins.textContent = state.coins;
  hud.laps.textContent = state.completedLaps;
  hud.lapTime.textContent = ((now - state.lapStart) / 1000).toFixed(1);
  hud.best.textContent = formatBest();
}

// ---------- Simulation ----------
const forward = new THREE.Vector3();
const desired = new THREE.Vector3();
const lookAt = new THREE.Vector3();

function update(dt, now) {
  // Eingabe zusammenführen
  const keySteer = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
                 - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  const steerTarget = clamp(input.steer + keySteer, -1, 1);
  const gas = input.gas || keys.has('ArrowUp') || keys.has('KeyW');
  const brake = input.brake || keys.has('ArrowDown') || keys.has('KeyS');

  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 10);
  steerKnob.style.transform = `translateX(${(car.steer * 60).toFixed(1)}px)`;

  // Straße oder Gras?
  const { idx, dist } = nearestTrack(car.x, car.z);
  car.onRoad = dist < ROAD_HALF + 1.5;
  const maxSpeed = car.onRoad ? MAX_SPEED_ROAD : MAX_SPEED_GRASS;

  // Beschleunigung, Bremse, Rollwiderstand
  if (gas) car.speed += 24 * dt;
  else car.speed -= 5 * dt;
  if (brake) car.speed -= 38 * dt;
  if (!car.onRoad) car.speed -= 10 * dt;
  car.speed = clamp(car.speed, 0, maxSpeed + 4);
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 10 * dt);

  // Lenkung (positiv = nach rechts)
  const turnRate = 2.1 * Math.min(car.speed / 10, 1);
  car.heading -= car.steer * turnRate * dt;

  // Bewegung
  car.x += Math.sin(car.heading) * car.speed * dt;
  car.z += Math.cos(car.heading) * car.speed * dt;

  // Hindernisse
  car.hitTimer = Math.max(0, car.hitTimer - dt);
  for (const ob of obstacles) {
    const dx = car.x - ob.x, dz = car.z - ob.z;
    const d = Math.hypot(dx, dz);
    const minD = ob.r + 1.4;
    if (d < minD && d > 0.001) {
      const push = minD - d;
      car.x += (dx / d) * push;
      car.z += (dz / d) * push;
      if (car.speed > 8) car.hitTimer = 0.25;
      car.speed *= 0.35;
    }
  }

  // Rundenzähler (Überquerung der Startlinie in Fahrtrichtung)
  if (state.prevIdx > N * 0.85 && idx < N * 0.15) {
    state.completedLaps += 1;
    const lapMs = now - state.lapStart;
    state.lastLap = lapMs;
    if (state.bestLap === null || lapMs < state.bestLap) {
      state.bestLap = lapMs;
      save.bestLap = lapMs;
      writeSave(save);
    }
    state.lapStart = now;
  }
  state.prevIdx = idx;

  // Münzen
  for (const c of coins) {
    if (c.got) continue;
    if (Math.hypot(car.x - c.x, car.z - c.z) < 3.2) {
      c.got = true;
      c.mesh.visible = false;
      state.coins += 1;
    }
  }
}

// ---------- Darstellung ----------
let wheelSpin = 0;
let lastNow = performance.now();

function render(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;

  if (!state.paused) {
    update(dt, now);
    wheelSpin += (car.speed * dt) / 0.62;
  }

  // Auto platzieren
  carModel.root.position.set(car.x, 0, car.z);
  carModel.root.rotation.y = car.heading;
  carModel.wheels.forEach((w) => (w.rotation.x = wheelSpin));

  // Münzen drehen
  const spin = now * 0.003;
  for (const c of coins) if (!c.got) c.mesh.rotation.y = spin;

  // Kamera hinter dem Auto
  forward.set(Math.sin(car.heading), 0, Math.cos(car.heading));
  desired.set(car.x, 0, car.z).addScaledVector(forward, -9.5);
  desired.y = 5.2;
  camera.position.lerp(desired, Math.min(1, dt * 5));
  if (car.hitTimer > 0) {
    camera.position.x += (Math.random() - 0.5) * 0.4;
    camera.position.y += (Math.random() - 0.5) * 0.3;
  }
  lookAt.set(car.x + forward.x * 4, 1.6, car.z + forward.z * 4);
  camera.lookAt(lookAt);

  const targetFov = 60 + (car.speed / MAX_SPEED_ROAD) * 10;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();

  updateHud(now);
  renderer.render(scene, camera);
  requestAnimationFrame(render);
}

// ---------- Start ----------
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// Startposition der Kamera direkt setzen
camera.position.set(car.x - Math.sin(car.heading) * 9.5, 5.2, car.z - Math.cos(car.heading) * 9.5);
requestAnimationFrame(render);
