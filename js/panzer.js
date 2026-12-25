import * as THREE from '../vendor/three.module.js';

window.__kcwLoaded = true;

// ---------- Konstanten ----------
const PI = Math.PI;
const HALF = 180;                 // halbe Kantenlänge der Arena
const LIMIT = HALF - 2.5;        // Mittelpunkt-Grenze für Panzer
const ROUND_TIME = 120;          // Sekunden pro Runde
const BOT_COUNT = 3;
const TANK_R = 1.5;
const MAX_HP = 100;
const TANK_MAX = 26;
const TANK_REV = 10;
const SAVE_KEY = 'konstantins-panzer-v1';
const COLORS = ['#e63946', '#2a9d8f', '#ffb703', '#8e44ad', '#3a86ff', '#fb8500'];
const BOT_NAMES = ['Rumpel', 'Bumm', 'Kracher'];
const WEAPON_NAME = { shell: 'Kanone', laser: 'Laser', rocket: 'Rakete', homing: 'Suchrakete', dyn: 'Dynamit', wrecker: 'Abrissbirne', nuke: 'Atombombe' };
const UNLIMITED = ['shell', 'laser'];
const FIRE_CD = { shell: 0.7, laser: 0.3, rocket: 1.0, homing: 1.2, dyn: 1.2, wrecker: 1.0, nuke: 1.6 };
const SHOT = {
  shell:  { speed: 44, life: 2.2, y: 1.4,  dmg: 5 },
  rocket: { speed: 34, life: 3.0, y: 1.4,  dmg: 5 },
  homing: { speed: 26, life: 4.5, y: 1.4,  dmg: 5 },
  dyn:    { speed: 12, life: 6.0, y: 0.05, dmg: 5, fuse: 2.2 },
  laser:  { speed: 70, life: 0.9, y: 1.4, dmg: 5 },
  wrecker: { speed: 40, life: 2.5, y: 1.4, dmg: 5 },
  nuke:   { speed: 22, life: 3.0, y: 1.4, dmg: 5, radius: 14 }
};
const PICKUP_KINDS = ['rocket', 'homing', 'dyn', 'wrecker', 'nuke'];
const PICKUP_AMMO = 3;
const PICKUP_RESPAWN = 8;
const PICKUP_COUNT = 40;
const CRATE_COUNT = 230;
const ROCK_COUNT = 75;
const SOLDIER_COUNT = 22;
const PENDULUM_H = 11;         // Aufhängung der Abrissbirne (Haken oben)
const PENDULUM_LEN = 9;        // Kettenlänge: unterste Kugel-Mitte bei 2 Metern
const PENDULUM_COUNT = 2;
const UFO_COUNT = 2;
const BIG_TBM_COUNT = 2;
const BIG_TBM_SCALE = 2.6;
const UNDER_SPEED = 1.3;      // Tempo unter der Erde
const DIVE_TARGET_DEPTH = 3.0;
const UFO_HEIGHT = 6;

// ---------- Hilfsfunktionen ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
const formatTime = s => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// ---------- Speicher ----------
let save = { car: 0, best: 0, wins: 0 };
try {
  save = { ...save, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') };
} catch (e) { /* Speicher nicht verfügbar */ }
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignorieren */ }
}

// ---------- Renderer & Szene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#8fd8ff');
scene.fog = new THREE.Fog('#8fd8ff', 300, 620);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 800);
scene.add(new THREE.HemisphereLight('#ffffff', '#6b8f3a', 1.1));
const sun = new THREE.DirectionalLight('#ffffff', 0.9);
sun.position.set(30, 60, 20);
scene.add(sun);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

// ---------- Gemeinsame Materialien & Geometrien ----------
const matCache = {};
function mat(color) {
  if (!matCache[color]) matCache[color] = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
  return matCache[color];
}

const G = {
  ground: new THREE.PlaneGeometry(2 * HALF + 20, 2 * HALF + 20),
  crate: new THREE.BoxGeometry(2.2, 2.2, 2.2),
  rock: new THREE.DodecahedronGeometry(1.6, 0),
  hedgeX: new THREE.BoxGeometry(2 * HALF + 2, 2.2, 2),
  hedgeZ: new THREE.BoxGeometry(2, 2.2, 2 * HALF + 2),
  hull: new THREE.BoxGeometry(2.2, 0.8, 3.2),
  track: new THREE.BoxGeometry(0.5, 0.6, 3.4),
  turret: new THREE.CylinderGeometry(0.9, 1.0, 0.7, 16),
  barrel: new THREE.CylinderGeometry(0.22, 0.22, 2.2, 10),
  pickup: new THREE.BoxGeometry(1.3, 1.3, 1.3),
  shell: new THREE.SphereGeometry(0.35, 10, 8),
  rocket: new THREE.CylinderGeometry(0.28, 0.28, 1.6, 8).rotateX(PI / 2),
  nuke: new THREE.SphereGeometry(0.7, 14, 10),
  dynBody: new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12),
  fuse: new THREE.SphereGeometry(0.22, 8, 6),
  blast: new THREE.SphereGeometry(1, 12, 8),
  soldierBody: new THREE.BoxGeometry(0.7, 1.1, 0.45),
  soldierHead: new THREE.SphereGeometry(0.3, 10, 8),
  soldierGun: new THREE.BoxGeometry(0.22, 0.25, 1.1),
  laser: new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6).rotateX(PI / 2),
  wreck: new THREE.SphereGeometry(1.1, 12, 10),
  shield: new THREE.CylinderGeometry(1.3, 1.3, 3.4, 20).rotateX(PI / 2),
  cutter: new THREE.CylinderGeometry(1.35, 1.35, 0.25, 20).rotateX(PI / 2),
  spoke: new THREE.BoxGeometry(2.6, 0.15, 0.15),
  rear: new THREE.BoxGeometry(2.4, 1.1, 2.4),
  dome: new THREE.SphereGeometry(0.8, 12, 8),
  skid: new THREE.BoxGeometry(2.6, 0.3, 4.0),
  tunnelDot: new THREE.CircleGeometry(1.1, 12).rotateX(-PI / 2),
  hole: new THREE.CircleGeometry(2.2, 16).rotateX(-PI / 2),
  pole: new THREE.CylinderGeometry(0.4, 0.4, PENDULUM_H, 8),
  ufoDisc: new THREE.CylinderGeometry(3, 1.2, 0.8, 16),
  ufoDome: new THREE.SphereGeometry(1.4, 12, 8),
  beam: new THREE.CylinderGeometry(0.15, 0.15, 1, 6),
  chain: new THREE.CylinderGeometry(0.08, 0.08, 1, 6),
  ball: new THREE.SphereGeometry(1.3, 14, 10),
  tireBig: new THREE.CylinderGeometry(1.4, 1.4, 0.8, 14).rotateZ(PI / 2),
  tireSmall: new THREE.CylinderGeometry(0.9, 0.9, 0.7, 12).rotateZ(PI / 2),
  hood: new THREE.BoxGeometry(2.0, 1.2, 2.4),
  cabin: new THREE.BoxGeometry(2.2, 1.6, 1.8),
  roof: new THREE.BoxGeometry(2.4, 0.15, 2.0),
  exhaust: new THREE.CylinderGeometry(0.12, 0.12, 1.6, 8),
  bulldogHood: new THREE.CylinderGeometry(0.8, 0.8, 3.0, 12).rotateX(PI / 2),
  bulldogBlock: new THREE.BoxGeometry(1.8, 1.2, 1.6),
  bulldogSeat: new THREE.BoxGeometry(1.6, 0.9, 1.2),
  trailer: new THREE.BoxGeometry(2.6, 1.0, 3.2),
  trailerBar: new THREE.BoxGeometry(0.3, 0.3, 1.2),
  camo: new THREE.BoxGeometry(1.4, 0.05, 0.7),
  turretBox: new THREE.BoxGeometry(2.0, 0.9, 2.2)
};

// ---------- Spielzustand ----------
let state = 'menu';            // menu | playing | paused | results
let world = null;
let tanks = [];
let obstacles = [];
let pickups = [];
let projectiles = [];
let effects = [];
let soldiers = [];
let tunnelDots = [];
let wreckers = [];
let ufos = [];
let beams = [];
let bigTbms = [];
let player = null;
let roundLeft = ROUND_TIME;
let menuAngle = 0;

// ---------- Welt bauen ----------
function buildWorld(menu) {
  if (world) scene.remove(world);
  world = new THREE.Group();
  scene.add(world);
  tanks = [];
  obstacles = [];
  pickups = [];
  projectiles = [];
  effects = [];
  soldiers = [];
  tunnelDots = [];
  wreckers = [];
  ufos = [];
  beams = [];
  bigTbms = [];

  const ground = new THREE.Mesh(G.ground, mat('#7ed957'));
  ground.rotation.x = -PI / 2;
  world.add(ground);

  // Hecken als Rand (begrenzen die Arena)
  const hedges = [
    [0, -HALF, G.hedgeX], [0, HALF, G.hedgeX],
    [-HALF, 0, G.hedgeZ], [HALF, 0, G.hedgeZ]
  ];
  for (const [x, z, geo] of hedges) {
    const m = new THREE.Mesh(geo, mat('#2d7a2d'));
    m.position.set(x, 1.1, z);
    world.add(m);
  }

  for (let i = 0; i < CRATE_COUNT; i++) addObstacle('crate');
  for (let i = 0; i < ROCK_COUNT; i++) addObstacle('rock');
  for (let i = 0; i < PICKUP_COUNT; i++) addPickup();

  if (menu) {
    player = createTank(0, 0, 0, 'Du', COLORS[save.car], true);
  } else {
    const s = randomSpawn();
    player = createTank(s.x, s.z, rnd(-PI, PI), 'Du', COLORS[save.car], true);
    for (let i = 0; i < BOT_COUNT; i++) {
      const b = randomSpawn();
      createTank(b.x, b.z, rnd(-PI, PI), BOT_NAMES[i], COLORS[(save.car + 1 + i) % COLORS.length], false);
    }
  }
  for (let i = 0; i < SOLDIER_COUNT; i++) createSoldier();
  for (let i = 0; i < PENDULUM_COUNT; i++) createWreckingBall();
  for (let i = 0; i < UFO_COUNT; i++) createUfo();
  for (let i = 0; i < BIG_TBM_COUNT; i++) createBigTbm();
}

// ---------- Großer Tunnelbohrer auf dem Spielfeld: bohrt sich durch alles und rammt Panzer ----------
function createBigTbm() {
  const mesh = new THREE.Group();
  mesh.scale.setScalar(BIG_TBM_SCALE);
  const shield = new THREE.Mesh(G.shield, mat('#e67e22'));
  shield.position.set(0, 1.3, 0.4);
  mesh.add(shield);
  const skid = new THREE.Mesh(G.skid, mat('#555555'));
  skid.position.set(0, 0.15, 0);
  mesh.add(skid);
  const rear = new THREE.Mesh(G.rear, mat('#777777'));
  rear.position.set(0, 0.6, -2.3);
  mesh.add(rear);
  const dome = new THREE.Mesh(G.dome, mat('#e67e22'));
  dome.position.set(0, 2.6, 0.4);
  mesh.add(dome);
  const cutter = new THREE.Group();
  cutter.position.set(0, 1.3, 2.2);
  cutter.add(new THREE.Mesh(G.cutter, mat('#444444')));
  const spokeA = new THREE.Mesh(G.spoke, mat('#bbbbbb'));
  const spokeB = new THREE.Mesh(G.spoke, mat('#bbbbbb'));
  spokeB.rotation.z = PI / 2;
  cutter.add(spokeA, spokeB);
  mesh.add(cutter);
  world.add(mesh);
  const b = {
    mesh, cutter, x: 0, z: 0, h: 0, wanderT: 0, tx: 0, tz: 0, hitCD: new Map()
  };
  let p = null;
  for (let tries = 0; tries < 60; tries++) {
    const x = rnd(-LIMIT + 15, LIMIT - 15);
    const z = rnd(-LIMIT + 15, LIMIT - 15);
    if (Math.hypot(x, z) < 25) continue;
    p = { x, z };
    break;
  }
  b.x = p ? p.x : 40;
  b.z = p ? p.z : 40;
  b.h = rnd(-PI, PI);
  b.tx = b.x;
  b.tz = b.z;
  bigTbms.push(b);
}

function updateBigTbms(dt) {
  const R = 3.4 * BIG_TBM_SCALE / 2.6;   // Radius des großen Bohrers
  for (const b of bigTbms) {
    b.wanderT -= dt;
    const dx = b.tx - b.x;
    const dz = b.tz - b.z;
    const d = Math.hypot(dx, dz);
    if (d < 3 || b.wanderT <= 0) {
      b.tx = clamp(b.x + rnd(-60, 60), -LIMIT + 10, LIMIT - 10);
      b.tz = clamp(b.z + rnd(-60, 60), -LIMIT + 10, LIMIT - 10);
      b.wanderT = rnd(8, 14);
    }
    const err = wrapAngle(Math.atan2(b.tx - b.x, b.tz - b.z) - b.h);
    b.h -= clamp(err, -0.6 * dt, 0.6 * dt);
    const step = 4 * dt;
    b.x += Math.sin(b.h) * step;
    b.z += Math.cos(b.h) * step;
    b.x = clamp(b.x, -LIMIT + 10, LIMIT - 10);
    b.z = clamp(b.z, -LIMIT + 10, LIMIT - 10);
    b.mesh.position.set(b.x, 0, b.z);
    b.mesh.rotation.y = b.h;
    b.cutter.rotation.z += dt * 6;

    // Bohrt sich durch Kisten und Felsen
    for (const o of [...obstacles]) {
      if (o.kind !== 'pole' && Math.hypot(o.x - b.x, o.z - b.z) < o.r + R) destroyObstacle(o);
    }
    // Rammt Panzer und Soldaten
    for (const t of tanks) {
      if (!t.alive || t.under) continue;
      const cd = b.hitCD.get(t) || 0;
      if (cd > 0) { b.hitCD.set(t, cd - dt); continue; }
      const tdx = t.x - b.x;
      const tdz = t.z - b.z;
      const td = Math.hypot(tdx, tdz);
      if (td < R + TANK_R) {
        damageTank(t, 5, null);
        const n = td || 1;
        t.x = b.x + (tdx / n) * (R + TANK_R + 4);
        t.z = b.z + (tdz / n) * (R + TANK_R + 4);
        t.speed = 0;
        b.hitCD.set(t, 1.2);
        addEffect(t.x, t.z, 2, 0.4, '#e67e22');
      }
    }
    for (const sd of soldiers) {
      if (sd.alive && Math.hypot(sd.x - b.x, sd.z - b.z) < R + 1) killSoldier(sd, null);
    }
  }
}

// ---------- Fliegende Ufos: beamen Panzer mit Laserstrahl ----------
function createUfo() {
  const mesh = new THREE.Group();
  mesh.add(new THREE.Mesh(G.ufoDisc, mat('#9aa5b1')));
  const dome = new THREE.Mesh(G.ufoDome, mat('#66ffcc'));
  dome.position.y = 0.8;
  mesh.add(dome);
  world.add(mesh);
  const u = {
    mesh, x: 0, z: 0, y: UFO_HEIGHT, alive: true, respawn: 0,
    tx: 0, tz: 0, wanderT: 0, t: rnd(0, 6), zapCD: rnd(0.5, 1.5), kills: 0
  };
  placeUfo(u);
  ufos.push(u);
}

function placeUfo(u) {
  u.x = rnd(-LIMIT + 10, LIMIT - 10);
  u.z = rnd(-LIMIT + 10, LIMIT - 10);
  u.tx = u.x;
  u.tz = u.z;
  u.alive = true;
  u.mesh.visible = true;
}

function killUfo(u, owner) {
  if (!u.alive) return;
  u.alive = false;
  u.respawn = 8;
  u.mesh.visible = false;
  addEffect(u.x, u.z, 3, 0.5, '#66ffcc');
  if (owner && owner.isPlayer) {
    owner.kills++;
    showMsg('UFO abgeschossen!');
  }
}

function addBeam(a, b) {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const m = new THREE.Mesh(G.beam, mat('#66ffcc'));
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  m.scale.set(1, len, 1);
  world.add(m);
  beams.push({ mesh: m, t: 0.25 });
}

function updateUfos(dt) {
  for (const u of ufos) {
    if (!u.alive) {
      u.respawn -= dt;
      if (u.respawn <= 0) placeUfo(u);
      continue;
    }
    u.t += dt;
    u.wanderT -= dt;
    const dx = u.tx - u.x;
    const dz = u.tz - u.z;
    const d = Math.hypot(dx, dz);
    if (d < 2 || u.wanderT <= 0) {
      u.tx = rnd(-LIMIT + 10, LIMIT - 10);
      u.tz = rnd(-LIMIT + 10, LIMIT - 10);
      u.wanderT = rnd(4, 7);
    } else {
      const step = Math.min(9 * dt, d);
      u.x += (dx / d) * step;
      u.z += (dz / d) * step;
    }
    u.y = UFO_HEIGHT + Math.sin(u.t * 1.5);
    u.mesh.position.set(u.x, u.y, u.z);
    u.mesh.rotation.y += dt;

    // Beamt den nächsten Panzer in 30 m Umkreis: 5 % Schaden
    u.zapCD -= dt;
    if (u.zapCD <= 0) {
      let best = null;
      let bd = 30;
      for (const t of tanks) {
        if (!t.alive || t.under) continue;
        const td = Math.hypot(t.x - u.x, t.z - u.z);
        if (td < bd) { bd = td; best = t; }
      }
      if (best) {
        damageTank(best, 5, null);
        addBeam([u.x, u.y, u.z], [best.x, 1.5, best.z]);
        u.zapCD = 1.6;
      } else {
        u.zapCD = 0.3;
      }
    }
  }
  for (let i = beams.length - 1; i >= 0; i--) {
    beams[i].t -= dt;
    if (beams[i].t <= 0) {
      world.remove(beams[i].mesh);
      beams.splice(i, 1);
    }
  }
}

// Pendel-Abrissbirne: hängt an einem Haken hoch oben und schwingt durch die Arena
function createWreckingBall() {
  let p = null;
  for (let tries = 0; tries < 60; tries++) {
    const x = rnd(-LIMIT + 12, LIMIT - 12);
    const z = rnd(-LIMIT + 12, LIMIT - 12);
    if (Math.hypot(x, z) < 16) continue;
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 8)) continue;
    p = { x, z };
    break;
  }
  if (!p) return;
  const alpha = rnd(0, PI * 2);
  const pivot = new THREE.Group();
  pivot.position.set(p.x, PENDULUM_H, p.z);
  pivot.rotation.y = alpha;
  world.add(pivot);
  const pole = new THREE.Mesh(G.pole, mat('#777777'));
  pole.position.set(0, -PENDULUM_H / 2, 0);
  pivot.add(pole);
  const arm = new THREE.Group();
  pivot.add(arm);
  const chain = new THREE.Mesh(G.chain, mat('#999999'));
  chain.position.set(0, -PENDULUM_LEN / 2, 0);
  chain.scale.set(1, PENDULUM_LEN, 1);
  arm.add(chain);
  const ball = new THREE.Mesh(G.ball, mat('#333333'));
  ball.position.set(0, -PENDULUM_LEN, 0);
  arm.add(ball);
  // Der Pfosten ist ein Hindernis
  obstacles.push({ kind: 'pole', x: p.x, z: p.z, r: 0.9, hp: 99, mesh: pole });
  wreckers.push({
    px: p.x, pz: p.z, alpha, arm,
    time: rnd(0, 6), amp: rnd(0.9, 1.3), omega: rnd(0.8, 1.1),
    hitCD: new Map()
  });
}

function updateWreckers(dt) {
  for (const w of wreckers) {
    w.time += dt;
    const th = w.amp * Math.sin(w.omega * w.time);
    w.arm.rotation.z = th;
    const horiz = PENDULUM_LEN * Math.sin(th);
    const bx = w.px + horiz * Math.cos(w.alpha);
    const bz = w.pz - horiz * Math.sin(w.alpha);
    const by = PENDULUM_H - PENDULUM_LEN * Math.cos(th);
    for (const t of tanks) {
      if (!t.alive || t.under) continue;
      const cd = w.hitCD.get(t) || 0;
      if (cd > 0) { w.hitCD.set(t, cd - dt); continue; }
      if (Math.hypot(t.x - bx, t.z - bz) < TANK_R + 1.3 && by - 1.3 < 3.5) {
        damageTank(t, 5, null);
        const dx = t.x - bx;
        const dz = t.z - bz;
        const d = Math.hypot(dx, dz) || 1;
        t.x += (dx / d) * 4;
        t.z += (dz / d) * 4;
        t.speed = 0;
        w.hitCD.set(t, 1.0);
        addEffect(bx, bz, 1.5, 0.3, '#777777');
      }
    }
    for (const s of soldiers) {
      if (s.alive && Math.hypot(s.x - bx, s.z - bz) < 2.3) killSoldier(s, null);
    }
    for (const o of [...obstacles]) {
      if (o.kind === 'crate' && Math.hypot(o.x - bx, o.z - bz) < o.r + 1.3) destroyObstacle(o);
    }
  }
}

// ---------- Soldaten mit Laserkanone ----------
function createSoldier() {
  const mesh = new THREE.Group();
  const body = new THREE.Mesh(G.soldierBody, mat('#4f6b3a'));
  body.position.y = 1.0;
  mesh.add(body);
  const head = new THREE.Mesh(G.soldierHead, mat('#f1c27d'));
  head.position.y = 1.9;
  mesh.add(head);
  const gun = new THREE.Mesh(G.soldierGun, mat('#222222'));
  gun.position.set(0.3, 1.2, 0.6);
  mesh.add(gun);
  world.add(mesh);
  const p = randomSpawn();
  const s = {
    name: 'Soldat', isSoldier: true, kills: 0, isPlayer: false, alive: true, respawn: 0,
    x: p.x, z: p.z, h: rnd(-PI, PI), fireCd: rnd(0, 1),
    tx: p.x, tz: p.z, wanderT: 0, mesh
  };
  mesh.position.set(s.x, 0, s.z);
  soldiers.push(s);
  return s;
}

function respawnSoldier(s) {
  const p = randomSpawn();
  s.x = p.x;
  s.z = p.z;
  s.tx = p.x;
  s.tz = p.z;
  s.wanderT = 0;
  s.alive = true;
  s.fireCd = 1;
  s.mesh.visible = true;
}

function killSoldier(s, by) {
  if (!s.alive) return;
  s.alive = false;
  s.respawn = 6;
  s.mesh.visible = false;
  addEffect(s.x, s.z, 1.5, 0.3, '#ff5a1f');
  if (by && by.isPlayer) {
    by.kills++;
    showMsg('Soldat erledigt!');
  }
}

function fireLaser(s) {
  const sx = Math.sin(s.h);
  const sz = Math.cos(s.h);
  projectiles.push({
    kind: 'laser', x: s.x + sx * 1.2, y: SHOT.laser.y, z: s.z + sz * 1.2,
    dx: sx, dz: sz, speed: SHOT.laser.speed, life: SHOT.laser.life, fuse: 0,
    owner: s, mesh: makeProjMesh('laser')
  });
}

function updateSoldiers(dt) {
  for (const s of soldiers) {
    if (!s.alive) {
      s.respawn -= dt;
      if (s.respawn <= 0) respawnSoldier(s);
      continue;
    }
    // Ein Panzer fährt über den Soldaten
    let ran = false;
    for (const t of tanks) {
      if (t.alive && Math.abs(t.speed) > 4 && Math.hypot(t.x - s.x, t.z - s.z) < 2.2) {
        killSoldier(s, t);
        ran = true;
        break;
      }
    }
    if (ran) continue;

    s.fireCd -= dt;
    let near = null;
    let nd = 35;
    for (const t of tanks) {
      if (!t.alive || t.under) continue;
      const d = Math.hypot(t.x - s.x, t.z - s.z);
      if (d < nd) { nd = d; near = t; }
    }

    if (near) {
      // Steht still, dreht sich zum Panzer und schießt
      const err = wrapAngle(Math.atan2(near.x - s.x, near.z - s.z) - s.h);
      s.h += clamp(err, -4 * dt, 4 * dt);
      if (Math.abs(err) < 0.3 && s.fireCd <= 0) {
        fireLaser(s);
        s.fireCd = 1.2 + Math.random() * 0.8;
      }
    } else {
      // Läuft ziellos herum
      s.wanderT -= dt;
      const dx = s.tx - s.x;
      const dz = s.tz - s.z;
      if (s.wanderT <= 0 || Math.hypot(dx, dz) < 1) {
        s.tx = clamp(s.x + rnd(-25, 25), -LIMIT + 4, LIMIT - 4);
        s.tz = clamp(s.z + rnd(-25, 25), -LIMIT + 4, LIMIT - 4);
        s.wanderT = 6;
      }
      const err = wrapAngle(Math.atan2(s.tx - s.x, s.tz - s.z) - s.h);
      s.h += clamp(err, -3 * dt, 3 * dt);
      if (Math.abs(err) < 0.5) {
        const px = s.x;
        const pz = s.z;
        s.x += Math.sin(s.h) * 2.2 * dt;
        s.z += Math.cos(s.h) * 2.2 * dt;
        if (obstacles.some(o => Math.hypot(o.x - s.x, o.z - s.z) < o.r + 0.8)) {
          s.x = px;
          s.z = pz;
          s.wanderT = 0;
        }
      }
    }
    s.x = clamp(s.x, -LIMIT + 3, LIMIT - 3);
    s.z = clamp(s.z, -LIMIT + 3, LIMIT - 3);
    s.mesh.position.set(s.x, 0, s.z);
    s.mesh.rotation.y = s.h;
  }
}

function addObstacle(kind) {
  for (let tries = 0; tries < 60; tries++) {
    const x = rnd(-LIMIT + 4, LIMIT - 4);
    const z = rnd(-LIMIT + 4, LIMIT - 4);
    if (Math.hypot(x, z) < 10) continue;
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < 7)) continue;
    const isCrate = kind === 'crate';
    const m = new THREE.Mesh(isCrate ? G.crate : G.rock, mat(isCrate ? '#c58b4a' : '#8d8d99'));
    m.position.set(x, isCrate ? 1.1 : 1.2, z);
    m.rotation.y = rnd(0, PI);
    world.add(m);
    obstacles.push({ kind, x, z, r: isCrate ? 1.6 : 2.0, hp: isCrate ? 2 : 99, mesh: m });
    return;
  }
}

function addPickup() {
  for (let tries = 0; tries < 60; tries++) {
    const x = rnd(-LIMIT + 4, LIMIT - 4);
    const z = rnd(-LIMIT + 4, LIMIT - 4);
    if (Math.hypot(x, z) < 8) continue;
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < 4)) continue;
    // Gut ein Drittel der Kisten sind Reparatursets (grün), der Rest Waffen (gelb)
    const type = Math.random() < 0.35 ? 'repair' : 'weapon';
    const m = new THREE.Mesh(G.pickup, mat(type === 'repair' ? '#2ecc71' : '#ffd23f'));
    m.position.set(x, 1.3, z);
    world.add(m);
    pickups.push({ x, z, type, mesh: m, active: true, respawn: 0 });
    return;
  }
}

function randomSpawn() {
  let best = null;
  for (let tries = 0; tries < 80; tries++) {
    const x = rnd(-LIMIT + 6, LIMIT - 6);
    const z = rnd(-LIMIT + 6, LIMIT - 6);
    best = { x, z };
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 5)) continue;
    if (tanks.some(u => u.alive && Math.hypot(u.x - x, u.z - z) < 40)) continue;
    return best;
  }
  return best;
}

function createTank(x, z, h, name, color, isPlayer) {
  const mesh = new THREE.Group();
  // Tunnelbohrer: runder Schild, drehender Schneidkopf vorne, Nachläufer hinten
  const shield = new THREE.Mesh(G.shield, mat(color));
  shield.position.set(0, 1.3, 0.4);
  mesh.add(shield);
  const skid = new THREE.Mesh(G.skid, mat('#555555'));
  skid.position.set(0, 0.15, 0);
  mesh.add(skid);
  const rear = new THREE.Mesh(G.rear, mat('#777777'));
  rear.position.set(0, 0.6, -2.3);
  mesh.add(rear);
  const dome = new THREE.Mesh(G.dome, mat(color));
  dome.position.set(0, 2.6, 0.4);
  mesh.add(dome);
  // Schneidkopf mit Speichen, dreht sich beim Bohren
  const drill = new THREE.Group();
  drill.position.set(0, 1.3, 2.2);
  drill.add(new THREE.Mesh(G.cutter, mat('#444444')));
  const spokeA = new THREE.Mesh(G.spoke, mat('#bbbbbb'));
  const spokeB = new THREE.Mesh(G.spoke, mat('#bbbbbb'));
  spokeB.rotation.z = PI / 2;
  drill.add(spokeA, spokeB);
  mesh.add(drill);
  // Spieler ist ein richtiger Kran: gelber Unterwagen, Kabine, hoher Mast
  if (isPlayer) {
    mesh.remove(shield, dome, drill);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 3.4), mat('#f5c400'));
    base.position.set(0, 0.5, 0);
    mesh.add(base);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.3), mat('#333333'));
    cabin.position.set(0, 1.5, -0.7);
    mesh.add(cabin);
  }
  const hook = createHook(mesh, isPlayer);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = h;
  // Dein Panzer ist etwas größer als die Computer-Panzer
  if (isPlayer) mesh.scale.setScalar(1.6);
  world.add(mesh);

  // Lebensanzeige über dem Panzer (Balken mit Zahl)
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 128;
  hpCanvas.height = 32;
  const hpTex = new THREE.CanvasTexture(hpCanvas);
  const hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTex, depthTest: false, transparent: true }));
  hpSprite.scale.set(4.2, 1.05, 1);
  hpSprite.position.y = 4.4;
  mesh.add(hpSprite);

  const t = {
    name, color, isPlayer, x, z, h, speed: 0,
    hp: MAX_HP, kills: 0, deaths: 0, alive: true, respawn: 0, fireCd: 0,
    weapon: 'shell', ammo: { rocket: 0, homing: 0, dyn: 0, wrecker: 0, nuke: 0 }, mesh,
    hpCanvas, hpTex, hpShown: -1, drill, hpSprite, hook,
    under: false, depth: 0, diveCD: rnd(4, 9), dotX: x, dotZ: z
  };
  drawHp(t);
  tanks.push(t);
  return t;
}

function toggleDive(t) {
  if (!t.alive) return;
  t.under = !t.under;
  // Loch an der Stelle, wo man abtaucht oder wieder auftaucht
  const hole = new THREE.Mesh(G.hole, mat('#2a1a0e'));
  hole.position.set(t.x, 0.06, t.z);
  world.add(hole);
  tunnelDots.push(hole);
  if (tunnelDots.length > 300) world.remove(tunnelDots.shift());
  if (t.isPlayer) showMsg(t.under ? 'Tunnel bohren!' : 'Auftauchen!', 1.2);
}

function addTunnelDot(x, z) {
  const m = new THREE.Mesh(G.tunnelDot, mat('#5a3d22'));
  m.position.set(x, 0.05, z);
  world.add(m);
  tunnelDots.push(m);
  if (tunnelDots.length > 300) world.remove(tunnelDots.shift());
}

function drawHp(t) {
  const g = t.hpCanvas.getContext('2d');
  const r = Math.max(0, t.hp) / MAX_HP;
  g.clearRect(0, 0, 128, 32);
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillRect(0, 0, 128, 32);
  g.fillStyle = r > 0.5 ? '#4caf50' : r > 0.25 ? '#ffc107' : '#f44336';
  g.fillRect(3, 3, 122 * r, 26);
  g.fillStyle = '#ffffff';
  g.font = 'bold 19px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(Math.ceil(Math.max(0, t.hp))), 64, 17);
  t.hpTex.needsUpdate = true;
  t.hpShown = Math.ceil(Math.max(0, t.hp));
}

function respawnTank(t) {
  const s = randomSpawn();
  t.x = s.x;
  t.z = s.z;
  t.h = rnd(-PI, PI);
  t.speed = 0;
  t.hp = MAX_HP;
  t.alive = true;
  t.ammo = { rocket: 0, homing: 0, dyn: 0, wrecker: 0, nuke: 0 };
  t.weapon = 'shell';
  t.fireCd = 0.5;
  t.mesh.visible = true;
  t.under = false;
  t.depth = 0;
  t.mesh.position.set(t.x, 0, t.z);
  t.mesh.rotation.y = t.h;
  if (t.isPlayer) showMsg('Wieder da!');
}

// ---------- Eingabe ----------
const keys = {};
const stickIn = { fwd: 0, turn: 0 };
let fireHeld = false;

// Gibt es einen lebenden Gegner (Spieler oder Computer) knapp vor dem Panzer?
function enemyInCone(t, maxD, maxAim) {
  for (const u of tanks) {
    if (u === t || !u.alive) continue;
    const d = Math.hypot(u.x - t.x, u.z - t.z);
    if (d > maxD) continue;
    const aim = wrapAngle(Math.atan2(u.x - t.x, u.z - t.z) - t.h);
    if (Math.abs(aim) < maxAim) return true;
  }
  return false;
}

function playerInput() {
  const kf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const kt = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  // Kleine Bewegungen am Joystick werden ignoriert, damit man gerade fahren kann
  const dz = v => (Math.abs(v) < 0.15 ? 0 : Math.sign(v) * (Math.abs(v) - 0.15) / 0.85);
  const sf = dz(stickIn.fwd);
  const st = dz(stickIn.turn);
  const fwd = Math.abs(sf) > Math.abs(kf) ? sf : kf;
  const turn = Math.abs(st) > Math.abs(kt) ? st : kt;
  // Zielhilfe: Der Panzer schießt von selbst, sobald ein Gegner vor ihm ist
  const autoFire = enemyInCone(player, 40, 0.15);
  return { fwd, turn, fire: fireHeld || !!keys.Space || autoFire };
}

function botInput(t) {
  let target = null;
  let bd = 1e9;
  let botTarget = null;
  let bbd = 1e9;
  for (const u of tanks) {
    if (u === t || !u.alive) continue;
    const d = Math.hypot(u.x - t.x, u.z - t.z);
    if (d < bd) { bd = d; target = u; }
    // Computer kämpfen bevorzugt gegeneinander, der Spieler wird seltener angegriffen
    if (!u.isPlayer && d < bbd) { bbd = d; botTarget = u; }
  }
  if (botTarget && bbd < 40) { target = botTarget; bd = bbd; }
  let pk = null;
  for (const p of pickups) {
    if (p.active && Math.hypot(p.x - t.x, p.z - t.z) < 20) { pk = p; break; }
  }
  let gx = 0;
  let gz = 0;
  if (Math.abs(t.x) > LIMIT - 8 || Math.abs(t.z) > LIMIT - 8) {
    gx = 0; gz = 0;                       // Richtung Mitte, wenn der Rand naht
  } else if (pk && (!target || bd > 14)) {
    gx = pk.x; gz = pk.z;
  } else if (target) {
    gx = target.x; gz = target.z;
  }
  const err = wrapAngle(Math.atan2(gx - t.x, gz - t.z) - t.h);
  const inp = { fwd: Math.abs(err) < 1.0 ? 1 : 0.2, turn: clamp(-err * 2.2, -1, 1), fire: false };

  // Computer schießt auf jeden Gegner, der knapp vor ihm ist (auch auf andere Computer)
  if (enemyInCone(t, 40, 0.15)) {
    if (t.fireCd <= 0 && Math.random() < 0.7) {
      if (t.ammo.nuke > 0 && bd < 22) t.weapon = 'nuke';
      else if (t.ammo.homing > 0) t.weapon = 'homing';
      else if (t.ammo.rocket > 0) t.weapon = 'rocket';
      else if (t.ammo.dyn > 0 && bd > 6 && bd < 12) t.weapon = 'dyn';
      else if (t.ammo.wrecker > 0 && bd > 6 && bd < 30) t.weapon = 'wrecker';
      else t.weapon = bd < 30 ? 'laser' : 'shell';
      inp.fire = true;
    }
  }
  return inp;
}

function moveStick(e) {
  const max = 45;
  const dx = e.clientX - stickOX;
  const dy = e.clientY - stickOY;
  const len = Math.hypot(dx, dy);
  const k = len > max ? max / len : 1;
  stickKnob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
  stickIn.turn = clamp(dx / max, -1, 1);
  stickIn.fwd = clamp(-dy / max, -1, 1);
}

const stickZone = document.getElementById('stickZone');
const stickBase = document.getElementById('stickBase');
const stickKnob = document.getElementById('stickKnob');
let stickId = null;
let stickOX = 0;
let stickOY = 0;
stickBase.style.display = 'none';
stickKnob.style.display = 'none';

function placeStick(el, x, y) {
  Object.assign(el.style, {
    display: 'block', position: 'fixed', left: x + 'px', top: y + 'px',
    bottom: 'auto', margin: '0', transform: 'translate(-50%, -50%)'
  });
}

stickZone.addEventListener('pointerdown', e => {
  stickId = e.pointerId;
  stickZone.setPointerCapture(e.pointerId);
  stickOX = e.clientX;
  stickOY = e.clientY;
  placeStick(stickBase, e.clientX, e.clientY);
  placeStick(stickKnob, e.clientX, e.clientY);
  moveStick(e);
});
stickZone.addEventListener('pointermove', e => {
  if (e.pointerId === stickId) moveStick(e);
});
const endStick = e => {
  if (e.pointerId !== stickId) return;
  stickId = null;
  stickIn.fwd = 0;
  stickIn.turn = 0;
  stickBase.style.display = 'none';
  stickKnob.style.display = 'none';
};
stickZone.addEventListener('pointerup', endStick);
stickZone.addEventListener('pointercancel', endStick);

const fireBtn = document.getElementById('fireBtn');
const pressFire = e => { e.preventDefault(); fireHeld = true; fireBtn.classList.add('active'); };
const releaseFire = () => { fireHeld = false; fireBtn.classList.remove('active'); };
fireBtn.addEventListener('pointerdown', pressFire);
fireBtn.addEventListener('pointerup', releaseFire);
fireBtn.addEventListener('pointercancel', releaseFire);
fireBtn.addEventListener('pointerleave', releaseFire);

const weaponBtns = [...document.querySelectorAll('.wbtn')];
weaponBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const w = btn.dataset.weapon;
    if (!player || state !== 'playing') return;
    if (w !== 'shell' && player.ammo[w] <= 0) { showMsg(`Keine ${WEAPON_NAME[w]} mehr`, 1); return; }
    player.weapon = w;
    updateWeaponBar();
  });
});
function updateWeaponBar() {
  if (!player) return;
  for (const btn of weaponBtns) {
    const w = btn.dataset.weapon;
    const unlimited = UNLIMITED.includes(w);
    btn.querySelector('b').textContent = unlimited ? '∞' : player.ammo[w];
    btn.classList.toggle('selected', player.weapon === w);
    btn.disabled = !unlimited && player.ammo[w] <= 0;
  }
}
document.getElementById('pauseBtn').addEventListener('click', togglePause);
document.getElementById('resumeBtn').addEventListener('click', togglePause);
document.getElementById('resetBtn').addEventListener('click', startRound);
document.getElementById('restartBtn').addEventListener('click', startRound);
document.getElementById('againBtn').addEventListener('click', startRound);
document.getElementById('startBtn').addEventListener('click', startRound);
document.getElementById('menuBtn').addEventListener('click', showMenu);
document.getElementById('menuBtn2').addEventListener('click', showMenu);

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
  if ((e.code === 'KeyE' || e.code === 'KeyQ') && !e.repeat && state === 'playing' && player) cycleWeapon(player);
  if (e.code === 'KeyT' && !e.repeat && state === 'playing' && player) toggleDive(player);
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ---------- Waffen & Geschosse ----------
function cycleWeapon(t) {
  const list = ['shell', 'laser', ...PICKUP_KINDS.filter(k => t.ammo[k] > 0)];
  const i = list.indexOf(t.weapon);
  t.weapon = list[(i + 1) % list.length];
}

function grantPickup(t, p) {
  p.active = false;
  p.mesh.visible = false;
  p.respawn = PICKUP_RESPAWN;
  if (p.type === 'repair') {
    // Reparaturset: Lebensenergie wieder auf 100 %
    t.hp = MAX_HP;
    if (t.isPlayer) showMsg(t.hp >= MAX_HP ? 'Repariert: 100 %' : 'Repariert!');
    return;
  }
  const kind = PICKUP_KINDS[Math.floor(Math.random() * PICKUP_KINDS.length)];
  t.ammo[kind] += PICKUP_AMMO;
  t.weapon = kind;
  updateWeaponBar();
  if (t.isPlayer) showMsg(`Neu: ${WEAPON_NAME[kind]} (${PICKUP_AMMO})`);
}

function makeProjMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'shell') {
    g.add(new THREE.Mesh(G.shell, mat('#222222')));
  } else if (kind === 'dyn') {
    const body = new THREE.Mesh(G.dynBody, mat('#d62828'));
    body.position.y = 0.6;
    g.add(body);
    const fuse = new THREE.Mesh(G.fuse, mat('#ffd166'));
    fuse.position.y = 1.3;
    g.add(fuse);
  } else if (kind === 'nuke') {
    g.add(new THREE.Mesh(G.nuke, mat('#b6ff3b')));
  } else if (kind === 'wrecker') {
    g.add(new THREE.Mesh(G.wreck, mat('#555555')));
  } else if (kind === 'laser') {
    g.add(new THREE.Mesh(G.laser, mat('#ff2a2a')));
  } else {
    g.add(new THREE.Mesh(G.rocket, mat(kind === 'homing' ? '#ff2d55' : '#ff8800')));
  }
  world.add(g);
  return g;
}

function fire(t) {
  if (!t.alive || t.under || t.depth > 0.05) return;
  let w = t.weapon;
  if (!UNLIMITED.includes(w) && t.ammo[w] <= 0) { w = 'shell'; t.weapon = 'shell'; }
  const s = SHOT[w];
  const sx = Math.sin(t.h);
  const sz = Math.cos(t.h);
  const off = w === 'dyn' ? 3.8 : 3.0;
  projectiles.push({
    kind: w, x: t.x + sx * off, y: s.y, z: t.z + sz * off,
    dx: sx, dz: sz, speed: s.speed, life: s.life, fuse: s.fuse || 0,
    owner: t, mesh: makeProjMesh(w)
  });
  if (!UNLIMITED.includes(w)) {
    t.ammo[w]--;
    if (t.ammo[w] <= 0) t.weapon = 'shell';
  }
  t.fireCd = FIRE_CD[w];
}

function steerHoming(p, dt) {
  let best = null;
  let bd = 45;
  for (const u of tanks) {
    if (!u.alive || u.under || u === p.owner) continue;
    const d = Math.hypot(u.x - p.x, u.z - p.z);
    if (d < bd) { bd = d; best = u; }
  }
  if (!best) return;
  const cur = Math.atan2(p.dx, p.dz);
  const want = Math.atan2(best.x - p.x, best.z - p.z);
  const turn = clamp(wrapAngle(want - cur), -2.4 * dt, 2.4 * dt);
  const a = cur + turn;
  p.dx = Math.sin(a);
  p.dz = Math.cos(a);
}

function addEffect(x, z, radius, dur, color = '#ff9f1c') {
  const m = new THREE.Mesh(G.blast, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
  m.position.set(x, 1, z);
  world.add(m);
  effects.push({ mesh: m, t: 0, dur, maxR: radius });
}

function destroyObstacle(o) {
  world.remove(o.mesh);
  obstacles = obstacles.filter(x => x !== o);
  addEffect(o.x, o.z, 2.5, 0.4, '#c58b4a');
}

function explode(x, z, radius, dmg, owner, hurtOwner = true) {
  addEffect(x, z, radius, 0.5);
  for (const u of tanks) {
    if (!u.alive || u.under) continue;
    if (!hurtOwner && u === owner) continue;
    const d = Math.hypot(u.x - x, u.z - z);
    if (d < radius) damageTank(u, dmg * (1 - 0.6 * d / radius), owner);
  }
  for (const s of soldiers) {
    if (s.alive && Math.hypot(s.x - x, s.z - z) < radius) killSoldier(s, owner);
  }
  for (const u of ufos) {
    if (u.alive && Math.hypot(u.x - x, u.z - z) < radius) killUfo(u, owner);
  }
  for (const o of [...obstacles]) {
    if (o.kind === 'crate' && Math.hypot(o.x - x, o.z - z) < radius) destroyObstacle(o);
  }
}

function damageTank(t, amount, owner) {
  if (!t.alive) return;
  t.hp -= amount;
  if (t.hp <= 0) killTank(t, owner);
}

function killTank(t, owner) {
  t.alive = false;
  t.under = false;
  t.hp = 0;
  t.deaths++;
  t.respawn = 3;
  t.mesh.visible = false;
  addEffect(t.x, t.z, 3, 0.6, '#ff5a1f');
  if (owner && owner !== t) owner.kills++;
  if (t.isPlayer) {
    showMsg(owner && owner !== t ? `${owner.name} hat dich abgeschossen!` : 'Du bist kaputt!');
  } else if (owner && owner.isPlayer) {
    showMsg(`Treffer! ${t.name} ist kaputt`);
  }
}

function checkHit(p) {
  if (Math.abs(p.x) > HALF - 1 || Math.abs(p.z) > HALF - 1) {
    addEffect(p.x, p.z, 1.2, 0.25);
    return true;
  }
  for (const u of tanks) {
    if (!u.alive || u.under || u === p.owner) continue;
    if (Math.hypot(u.x - p.x, u.z - p.z) < TANK_R + 0.5) {
      if (p.kind !== 'nuke') damageTank(u, SHOT[p.kind].dmg, p.owner);
      addEffect(p.x, p.z, 1.6, 0.3, '#ffcc00');
      return true;
    }
  }
  if (!p.owner.isSoldier) {
    for (const u of ufos) {
      if (u.alive && Math.hypot(u.x - p.x, u.z - p.z) < 2.5) {
        killUfo(u, p.owner);
        return true;
      }
    }
  }
  if (!p.owner.isSoldier) {
    for (const s of soldiers) {
      if (s.alive && Math.hypot(s.x - p.x, s.z - p.z) < 1.3) {
        killSoldier(s, p.owner);
        addEffect(p.x, p.z, 1.2, 0.3, '#ffcc00');
        return true;
      }
    }
  }
  for (const o of obstacles) {
    if (Math.hypot(o.x - p.x, o.z - p.z) < o.r + 0.3) {
      if (o.kind === 'crate' && p.kind !== 'laser') {
        o.hp -= p.kind === 'shell' ? 1 : 2;
        if (o.hp <= 0) destroyObstacle(o);
      }
      addEffect(p.x, p.z, 1.4, 0.3, '#fff3b0');
      return true;
    }
  }
  return false;
}

// Abrissbirne: fliegt weiter durch Kisten, wirft Panzer weg, stoppt an Felsen oder Panzern
function checkWrecker(p) {
  if (Math.abs(p.x) > HALF - 1 || Math.abs(p.z) > HALF - 1) return true;
  for (const u of tanks) {
    if (!u.alive || u.under || u === p.owner) continue;
    if (Math.hypot(u.x - p.x, u.z - p.z) < TANK_R + 1.2) {
      damageTank(u, SHOT.wrecker.dmg, p.owner);
      u.x += p.dx * 5;
      u.z += p.dz * 5;
      u.speed = 0;
      addEffect(u.x, u.z, 2.5, 0.4, '#777777');
      return true;
    }
  }
  for (const s of soldiers) {
    if (s.alive && Math.hypot(s.x - p.x, s.z - p.z) < 1.8) killSoldier(s, p.owner);
  }
  for (const o of [...obstacles]) {
    if (Math.hypot(o.x - p.x, o.z - p.z) < o.r + 1.2) {
      if (o.kind === 'crate') destroyObstacle(o);
      else return true;
    }
  }
  return false;
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    let gone = false;
    p.life -= dt;
    if (p.life <= 0) gone = true;

    if (p.kind === 'dyn') {
      p.speed = Math.max(0, p.speed - 18 * dt);
      p.fuse -= dt;
      if (p.fuse <= 0) {
        explode(p.x, p.z, 5, SHOT.dyn.dmg, p.owner);
        gone = true;
      }
    } else if (p.kind === 'homing') {
      steerHoming(p, dt);
    }

    p.x += p.dx * p.speed * dt;
    p.z += p.dz * p.speed * dt;

    if (!gone && p.kind === 'wrecker') gone = checkWrecker(p);
    else if (!gone && p.kind !== 'dyn') gone = checkHit(p);

    if (gone && p.kind === 'nuke') {
      explode(p.x, p.z, SHOT.nuke.radius, SHOT.nuke.dmg, p.owner, false);
      addEffect(p.x, p.z, SHOT.nuke.radius, 1.0, '#b6ff3b');
    }

    if (gone) {
      world.remove(p.mesh);
      projectiles.splice(i, 1);
      continue;
    }
    p.mesh.position.set(p.x, p.y, p.z);
    if (p.kind !== 'dyn') p.mesh.rotation.y = Math.atan2(p.dx, p.dz);
  }
}

function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.t += dt;
    const k = Math.min(1, e.t / e.dur);
    e.mesh.scale.setScalar(Math.max(0.05, k * e.maxR));
    e.mesh.material.opacity = 0.85 * (1 - k);
    if (k >= 1) {
      world.remove(e.mesh);
      e.mesh.material.dispose();
      effects.splice(i, 1);
    }
  }
}

// ---------- Panzer-Physik ----------
function updateTank(t, dt, inp) {
  t.fireCd = Math.max(0, t.fireCd - dt);

  t.depth += clamp((t.under ? 1 : 0) - t.depth, -1.2 * dt, 1.2 * dt);
  const onSurface = t.depth < 0.5;
  const boost = (t.under ? UNDER_SPEED : 1) * (t.isPlayer ? 1 : 0.6);
  const desired = inp.fwd > 0 ? inp.fwd * TANK_MAX * boost : inp.fwd * TANK_REV * boost;
  const rate = Math.abs(desired) < 0.01 ? 12 : 20;
  t.speed += clamp(desired - t.speed, -rate * dt, rate * dt);

  const turnRate = 2.4 * (0.75 + 0.25 * Math.min(1, Math.abs(t.speed) / 6));
  t.h -= inp.turn * turnRate * dt;              // positiv = nach rechts
  t.x += Math.sin(t.h) * t.speed * dt;
  t.z += Math.cos(t.h) * t.speed * dt;

  if (Math.abs(t.x) > LIMIT) { t.x = clamp(t.x, -LIMIT, LIMIT); t.speed *= 0.3; }
  if (Math.abs(t.z) > LIMIT) { t.z = clamp(t.z, -LIMIT, LIMIT); t.speed *= 0.3; }


  for (const o of onSurface ? [...obstacles] : []) {
    const dx = t.x - o.x;
    const dz = t.z - o.z;
    const d = Math.hypot(dx, dz);
    const min = o.r + TANK_R;
    if (d < min && t.speed > 2) {
      // Tunnelbohrer: bohrt sich durch Kisten und Felsen
      destroyObstacle(o);
      t.speed *= 0.9;
    } else if (d < min) {
      const nx = d > 0.001 ? dx / d : 1;
      const nz = d > 0.001 ? dz / d : 0;
      t.x = o.x + nx * min;
      t.z = o.z + nz * min;
      t.speed *= 0.5;
    }
  }

  for (const u of tanks) {
    if (u === t || !u.alive || u.under || t.under) continue;
    const dx = t.x - u.x;
    const dz = t.z - u.z;
    const d = Math.hypot(dx, dz);
    const min = TANK_R * 2;
    if (d < min && d > 0.001) {
      const push = (min - d) / 2;
      const nx = dx / d;
      const nz = dz / d;
      t.x += nx * push;
      t.z += nz * push;
      u.x -= nx * push;
      u.z -= nz * push;
      t.speed *= 0.7;
    }
  }

  for (const p of pickups) {
    if (p.active && !t.under && Math.hypot(p.x - t.x, p.z - t.z) < 2.4) grantPickup(t, p);
  }

  t.mesh.position.set(t.x, -DIVE_TARGET_DEPTH * t.depth, t.z);
  t.mesh.rotation.y = t.h;
  t.hpSprite.visible = onSurface;
  if (t.under && t.depth > 0.9 && Math.hypot(t.x - t.dotX, t.z - t.dotZ) > 2.2) {
    addTunnelDot(t.x, t.z);
    t.dotX = t.x;
    t.dotZ = t.z;
  }
  t.drill.rotation.z += dt * (Math.abs(t.speed) + 4) * 2;
  if (Math.ceil(Math.max(0, t.hp)) !== t.hpShown) drawHp(t);

  updateHook(t, dt);
  if (inp.fire && t.fireCd <= 0) fire(t);
}

// ---------- Kran mit Abrissbirne am Haken ----------
const CHAIN_L = 1.6;
const HOOK_G = 12;
function createHook(mesh, tall) {
  // Mast und Ausleger (Kran) oben auf dem Panzer, beim Spieler höher
  const top = tall ? 5.0 : 3.4;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, top, 6), mat('#f5c400'));
  mast.position.set(0, top / 2, -1.4);
  mesh.add(mast);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 4.5), mat('#f5c400'));
  jib.position.set(0, top, 0.6);
  mesh.add(jib);
  // Haken: Drehpunkt am Ausleger-Ende, Kette und Abrissbirne hängen daran
  const pivot = new THREE.Group();
  pivot.position.set(0, top - 0.1, 2.8);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, CHAIN_L, 4), mat('#888888'));
  chain.position.y = -CHAIN_L / 2;
  pivot.add(chain);
  const ball = new THREE.Mesh(G.wreck, mat('#555555'));
  ball.scale.setScalar(0.8);
  ball.position.y = -CHAIN_L - 0.7;
  pivot.add(ball);
  mesh.add(pivot);
  return { pivot, ball, F: 0, vF: 0, S: 0, vS: 0, prevSpeed: 0, prevH: null, hit: new Map() };
}

function updateHook(t, dt) {
  const hk = t.hook;
  if (!t.alive || dt <= 0) return;
  hk.pivot.visible = !t.under;
  // Pendel-Physik: Beschleunigen und Kurvenfahrt schwingen die Birne aus
  const aF = (t.speed - hk.prevSpeed) / dt;
  const yawRate = hk.prevH === null ? 0 : wrapAngle(t.h - hk.prevH) / dt;
  const aS = t.speed * yawRate;
  hk.prevSpeed = t.speed;
  hk.prevH = t.h;
  hk.vF += (-(HOOK_G / CHAIN_L) * Math.sin(hk.F) - (aF / CHAIN_L) * Math.cos(hk.F) - 1.2 * hk.vF) * dt;
  hk.F = clamp(hk.F + hk.vF * dt, -1.1, 1.1);
  hk.vS += (-(HOOK_G / CHAIN_L) * Math.sin(hk.S) - (aS / CHAIN_L) * Math.cos(hk.S) - 1.2 * hk.vS) * dt;
  hk.S = clamp(hk.S + hk.vS * dt, -1.1, 1.1);
  hk.pivot.rotation.x = hk.F;
  hk.pivot.rotation.z = hk.S;
  if (t.under) return;
  // Treffer: die schwingende Birne schleudert andere Panzer weg
  const v = new THREE.Vector3();
  hk.ball.getWorldPosition(v);
  for (const u of tanks) {
    if (u === t || !u.alive || u.under) continue;
    const cd = hk.hit.get(u) || 0;
    if (cd > 0) { hk.hit.set(u, cd - dt); continue; }
    if (v.y < 3 && Math.hypot(u.x - v.x, u.z - v.z) < TANK_R + 1.0) {
      damageTank(u, 5, t);
      const dx = u.x - v.x;
      const dz = u.z - v.z;
      const d = Math.hypot(dx, dz) || 1;
      u.x += (dx / d) * 4;
      u.z += (dz / d) * 4;
      hk.hit.set(u, 1.0);
      addEffect(v.x, v.z, 1.5, 0.3, '#777777');
    }
  }
}

// ---------- Spiel-Ablauf ----------
let msgTimer = null;
const msgEl = document.getElementById('msg');
function showMsg(text, sec = 1.8) {
  msgEl.textContent = text;
  msgEl.classList.remove('hidden');
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => msgEl.classList.add('hidden'), sec * 1000);
}

const hpEl = document.getElementById('hp');
const weaponEl = document.getElementById('weapon');
const timerEl = document.getElementById('timer');
const scoreEl = document.getElementById('score');

const diveBtnEl = document.getElementById('diveBtn');
diveBtnEl.addEventListener('click', () => {
  if (state === 'playing' && player) toggleDive(player);
});

function updateHud() {
  const p = player;
  diveBtnEl.textContent = p.under ? 'Auftauchen' : 'Abtauchen';
  hpEl.textContent = p.alive ? `❤ ${Math.max(0, Math.ceil(p.hp))}` : `💀 gleich wieder da (${Math.ceil(p.respawn)})`;
  weaponEl.textContent = `Waffe: ${WEAPON_NAME[p.weapon]}${UNLIMITED.includes(p.weapon) ? '' : ` (${p.ammo[p.weapon]})`}`;
  // Keine Zeitanzeige mehr
  scoreEl.textContent = `Kills: ${p.kills}`;
  updateWeaponBar();
  updateWarnings();
}

// Blinkendes Ausrufezeichen am Bildschirmrand: oben (vorne), unten (hinten), links, rechts
const warnEls = {
  top: document.getElementById('warnT'),
  bottom: document.getElementById('warnB'),
  left: document.getElementById('warnL'),
  right: document.getElementById('warnR')
};
function updateWarnings() {
  const p = player;
  const show = { top: false, bottom: false, left: false, right: false };
  if (p.alive) {
    const fx = Math.sin(p.h), fz = Math.cos(p.h);     // vorwärts
    const rx = -fz, rz = fx;                           // rechts auf dem Bildschirm
    for (const u of tanks) {
      if (u === p || !u.alive || u.under) continue;
      const ex = u.x - p.x;                            // Richtung vom Spieler zum Gegner
      const ez = u.z - p.z;
      const d = Math.hypot(ex, ez);
      if (d > 40 || d < 0.1) continue;
      // fährt der Gegner auf dich zu?
      const approach = (-Math.sin(u.h) * ex - Math.cos(u.h) * ez) / d;
      if (approach < 0.3) continue;
      const f = (ex * fx + ez * fz) / d;
      const r = (ex * rx + ez * rz) / d;
      if (Math.abs(r) > Math.abs(f)) {
        if (r > 0) show.right = true; else show.left = true;
      } else {
        if (f > 0) show.top = true; else show.bottom = true;
      }
    }
  }
  for (const k of Object.keys(warnEls)) warnEls[k].style.display = show[k] ? 'block' : 'none';
}

function update(dt) {
  roundLeft += dt;                       // Spielzeit läuft hoch, kein Ende

  for (const p of pickups) {
    if (!p.active) {
      p.respawn -= dt;
      if (p.respawn <= 0) { p.active = true; p.mesh.visible = true; }
    } else {
      p.mesh.rotation.y += dt * 2;
    }
  }

  for (const t of tanks) {
    if (!t.alive) {
      t.respawn -= dt;
      if (t.respawn <= 0) respawnTank(t);
      continue;
    }
    if (!t.isPlayer) {
      t.diveCD -= dt;
      if (t.diveCD <= 0) {
        toggleDive(t);
        t.diveCD = rnd(5, 10);
      }
    }
    const inp = t.isPlayer ? playerInput() : botInput(t);
    updateTank(t, dt, inp);
  }

  updateSoldiers(dt);
  updateWreckers(dt);
  updateUfos(dt);
  updateBigTbms(dt);
  updateProjectiles(dt);
  updateEffects(dt);
  updateHud();

}

function showOverlay(id) {
  for (const o of ['menu', 'pause', 'results']) {
    document.getElementById(o).classList.toggle('hidden', o !== id);
  }
}

function renderColorRow() {
  const row = document.getElementById('colorRow');
  row.innerHTML = '';
  COLORS.forEach((c, i) => {
    const b = document.createElement('div');
    b.className = 'swatch' + (i === save.car ? ' selected' : '');
    b.style.background = c;
    b.addEventListener('click', () => {
      save.car = i;
      persist();
      showMenu();
    });
    row.appendChild(b);
  });
}

function showMenu() {
  state = 'menu';
  try {
    renderColorRow();
    document.getElementById('menuStats').textContent =
      `Bester Wert: ${save.best || 0} Kills · Siege: ${save.wins || 0}`;
    showOverlay('menu');
    buildWorld(true);
  } catch (err) {
    if (window.kcwShowError) window.kcwShowError(err.message);
    console.error(err);
  }
}

function startRound() {
  try {
    showOverlay(null);
    buildWorld(false);
    state = 'playing';
    roundLeft = 0;
    fireHeld = false;
    showMsg('Los!', 1.2);
  } catch (err) {
    console.error(err);
    state = 'menu';
    showOverlay('menu');
    showMsg('Fehler: ' + err.message, 5);
  }
}

function togglePause() {
  if (state === 'playing') {
    state = 'paused';
    showOverlay('pause');
  } else if (state === 'paused') {
    state = 'playing';
    showOverlay(null);
  }
}

function endRound() {
  state = 'results';
  const ranking = [...tanks].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const list = document.getElementById('resultList');
  list.innerHTML = '';
  ranking.forEach((t, i) => {
    const li = document.createElement('li');
    const dot = document.createElement('i');
    dot.style.background = t.color;
    li.appendChild(dot);
    li.appendChild(document.createTextNode(`${i + 1}. ${t.name}: ${t.kills} Kills, ${t.deaths} Tode`));
    list.appendChild(li);
  });
  save.best = Math.max(save.best || 0, player.kills);
  if (ranking[0] === player) save.wins = (save.wins || 0) + 1;
  persist();
  showOverlay('results');
}

// ---------- Kamera ----------
function updateCamera(dt) {
  if (state === 'menu') {
    menuAngle += dt * 0.4;
    camera.position.set(Math.cos(menuAngle) * 18, 9, Math.sin(menuAngle) * 18);
    camera.lookAt(0, 1.5, 0);
    return;
  }
  if (!player) return;
  const sx = Math.sin(player.h);
  const sz = Math.cos(player.h);
  camera.position.set(player.x - sx * 12, 9, player.z - sz * 12);
  camera.lookAt(player.x + sx * 4, 1, player.z + sz * 4);
}

// ---------- Schleife ----------
try { showMenu(); } catch (err) { if (window.kcwShowError) window.kcwShowError(err.message); }
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state === 'playing') update(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
