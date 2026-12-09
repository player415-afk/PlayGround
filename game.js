import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(73, window.innerWidth / window.innerHeight, 0.1, 100);
camera.rotation.order = 'YXZ';
scene.add(camera);
const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);

const levels = [
  { name: 'THE BLACKWOOD', place: 'The Blackwood', theme: 'forest', sky: 0x101915, ground: 0x202820, fog: 0x111915, accent: 0xcdf09e, orb: 0xd7f0aa, monster: 'The Stalker', warning: 'THE STALKER ONLY MOVES WHEN YOU LOOK AWAY.', copy: 'The trees are closer together than they were yesterday. Find three lights and follow the old path out.', start: [0, 0], hunter: [9, 2], orbs: [[-6, -7], [7, -5], [-7, 5]], exit: [0, -12] },
  { name: 'THE DROWNED CHAPEL', place: 'The Drowned Chapel', theme: 'chapel', sky: 0x10151a, ground: 0x242d30, fog: 0x11181c, accent: 0xa6d7dc, orb: 0xb9eff1, monster: 'The Wraith', warning: 'THE WRAITH CAN ONLY FOLLOW YOU WHEN YOU MOVE.', copy: 'The water remembers every footstep. Stay still when the shape gets close. Gather the lights and find the nave doors.', start: [0, 1], hunter: [8, 8], orbs: [[-7, -7], [7, -5], [-5, 7]], exit: [0, -12] },
  { name: 'THE STARLESS OBSERVATORY', place: 'The Starless Observatory', theme: 'observatory', sky: 0x11101c, ground: 0x282536, fog: 0x171421, accent: 0xe7b6ff, orb: 0xf0c7ff, monster: 'The Hollow', warning: 'THE HOLLOW HUNTS THE NOISE YOU LEAVE BEHIND.', copy: 'Something is listening beneath the observatory. Running gives away your last position. Find the lights. Don’t let it hear you.', start: [0, 0], hunter: [-9, 7], orbs: [[-7, -7], [7, -6], [6, 6]], exit: [0, -12] },
];

const game = {
  state: 'title', levelIndex: 0, sceneObjects: [], obstacles: [], orbs: [], monster: null, exit: null,
  player: new THREE.Vector3(0, 0, 0), yaw: 0, pitch: 0, keys: {}, joystick: { x: 0, y: 0 }, flashlight: false, flashlightLight: null,
  dragging: false, lastTouch: null, runTouch: false, elapsed: 0, collected: 0, threat: 0,
  lastNoise: new THREE.Vector3(), noiseTimer: 0, messageTimer: 0, heartbeatTimer: 0, bob: 0, gameClock: 0,
};

const mat = (color, roughness = 1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const shared = {
  orbCore: new THREE.SphereGeometry(0.17, 18, 14), orbRing: new THREE.TorusGeometry(0.34, 0.018, 6, 36),
  eye: new THREE.SphereGeometry(0.075, 12, 10),
};
function mesh(geometry, material, parent = scene) { const m = new THREE.Mesh(geometry, material); parent.add(m); return m; }
function addProp(object, x, z, radius = 0.6) { object.position.set(x, object.position.y, z); game.sceneObjects.push(object); game.obstacles.push({ x, z, r: radius }); return object; }
function group(parent = scene) { const g = new THREE.Group(); parent.add(g); return g; }
function box(parent, x, y, z, sx, sy, sz, material, rotationY = 0) { const m = mesh(new THREE.BoxGeometry(sx, sy, sz), material, parent); m.position.set(x, y, z); m.rotation.y = rotationY; return m; }
function cylinder(parent, x, y, z, rt, rb, h, material, sides = 10) { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, sides), material, parent); m.position.set(x, y, z); return m; }

function clearLevel() {
  for (const o of game.sceneObjects) scene.remove(o);
  game.sceneObjects.length = 0; game.obstacles.length = 0; game.orbs.length = 0;
  if (game.monster) scene.remove(game.monster.group);
  if (game.exit) scene.remove(game.exit);
  game.monster = null; game.exit = null;
  for (const light of [...scene.children].filter((o) => o.isLight && o.userData.levelLight)) scene.remove(light);
}
function levelLight(color, intensity, distance, x, y, z) {
  const light = new THREE.PointLight(color, intensity, distance, 2); light.position.set(x, y, z); light.userData.levelLight = true; scene.add(light); return light;
}
function buildFloor(config) {
  const groundMat = mat(config.ground, 0.96);
  const floor = mesh(new THREE.PlaneGeometry(34, 34, 1, 1), groundMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.12; game.sceneObjects.push(floor);
  const edgeMat = mat(config.ground, 0.95);
  for (let i = -1; i <= 1; i += 2) {
    const wall1 = box(scene, i * 16.4, 1, 0, .45, 2, 33, edgeMat); game.sceneObjects.push(wall1);
    const wall2 = box(scene, 0, 1, i * 16.4, 33, 2, .45, edgeMat); game.sceneObjects.push(wall2);
  }
  game.obstacles.push({ x: 0, z: -16.3, r: 0 }, { x: 0, z: 16.3, r: 0 }, { x: -16.3, z: 0, r: 0 }, { x: 16.3, z: 0, r: 0 });
  const pathMat = mat(config.accent, 0.85, { transparent: true, opacity: .045, emissive: config.accent, emissiveIntensity: .12 });
  const path = mesh(new THREE.PlaneGeometry(2.1, 27), pathMat); path.rotation.x = -Math.PI / 2; path.position.set(0, -.105, -1.7); game.sceneObjects.push(path);
}
function buildForest() {
  const bark = mat(0x302a22), bark2 = mat(0x413b2b), leaf = mat(0x26372c, 1, { emissive: 0x0d1d12, emissiveIntensity: .18 });
  for (let i = 0; i < 31; i++) {
    const angle = i * 2.4, radius = 9 + (i % 5) * 1.25;
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
    if (Math.abs(x) < 2.2 && z > -11) continue;
    const g = group();
    const h = 4.5 + (i % 4) * .75;
    cylinder(g, 0, h / 2, 0, .18 + (i % 3) * .035, .28, h, i % 2 ? bark : bark2, 7);
    for (let b = 0; b < 3; b++) {
      const branch = cylinder(g, 0, h * (.52 + b * .12), 0, .06, .12, 1.5, bark, 6);
      branch.rotation.z = (b % 2 ? -1 : 1) * .8; branch.rotation.x = (b - 1) * .45; branch.position.x = b % 2 ? -.52 : .52;
    }
    for (let c = 0; c < 3; c++) {
      const crown = mesh(new THREE.ConeGeometry(1.25 - c * .12, 2.3, 7), leaf, g);
      crown.position.set((c - 1) * .25, h + 1.1 - c * .55, (c % 2) * .3);
    }
    addProp(g, x, z, .6);
  }
  for (let i = 0; i < 18; i++) {
    const x = (Math.sin(i * 19.2) * 10), z = Math.cos(i * 6.7) * 11;
    if (Math.abs(x) < 3.2 && z > -9) continue;
    const stone = mesh(new THREE.DodecahedronGeometry(.35 + (i % 3) * .18, 0), mat(0x394239)); stone.position.set(x, .05, z); stone.scale.y = .45; game.sceneObjects.push(stone);
  }
  // Old lantern posts mark the trail without making it safe.
  for (const z of [-10, -4, 3, 10]) {
    const post = group(); cylinder(post, 0, .75, 0, .07, .11, 1.5, bark, 7);
    const lamp = mesh(new THREE.SphereGeometry(.12, 10, 8), mat(0x9cae75, .5, { emissive: 0x718b54, emissiveIntensity: 1.7 }), post); lamp.position.y = 1.55;
    post.position.set((z % 2 ? -2.6 : 2.6), 0, z); game.sceneObjects.push(post); levelLight(0x9ebd78, .35, 3, post.position.x, 1.6, z);
  }
}
function buildChapel() {
  const stone = mat(0x485052), darkStone = mat(0x303a3d), glass = [0x759ca5, 0x9a607d, 0xc4a36a].map(c => mat(c, .4, { emissive: c, emissiveIntensity: .32 }));
  // Broken nave walls and tall lancet-like windows.
  for (const side of [-1, 1]) {
    for (let z = -10; z <= 10; z += 5) {
      const pillar = group(); cylinder(pillar, 0, 2.2, 0, .24, .38, 4.4, stone, 8); cylinder(pillar, 0, 4.35, 0, .48, .48, .25, darkStone, 8);
      pillar.position.set(side * 10, 0, z); addProp(pillar, side * 10, z, .75);
      const win = box(scene, side * 10.02, 2.7, z + 2.35, .13, 2.2, 1.05, glass[(Math.abs(z) + side + 3) % 3 | 0]); game.sceneObjects.push(win);
      levelLight([0x83bac4, 0xd293ad, 0xe0c17f][(Math.abs(z) + side + 3) % 3 | 0], .38, 4, side * 8.8, 2.8, z + 2.35);
    }
  }
  for (const z of [-11, -7, -3, 1, 5, 9]) {
    if (z > -4 && z < 5) continue;
    for (const side of [-1, 1]) {
      const bench = box(scene, side * 4.4, .45, z, 2.7, .18, .72, darkStone, side * -.06); game.sceneObjects.push(bench);
      for (const dx of [-1, 1]) { const leg = box(scene, side * 4.4 + dx * .9, .18, z, .14, .55, .14, stone); game.sceneObjects.push(leg); }
      game.obstacles.push({ x: side * 4.4, z, r: .75 });
    }
  }
  const altar = group(); box(altar, 0, .55, 0, 2.5, 1.1, 1.25, stone); box(altar, 0, 1.15, 0, 2.8, .18, 1.5, darkStone); altar.position.set(0, 0, -8.7); game.sceneObjects.push(altar); game.obstacles.push({ x: 0, z: -8.7, r: 1.5 });
  const cross = box(scene, 0, 3.2, -8.55, .2, 3, .2, mat(0x79878a)); box(scene, 0, 3.8, -8.55, 1.3, .2, .2, mat(0x79878a)); game.sceneObjects.push(cross, scene.children[scene.children.length - 1]);
  // Shallow reflective-looking pools.
  const water = mat(0x263d43, .23, { metalness: .34, emissive: 0x0c2024, emissiveIntensity: .18 });
  for (const [x, z] of [[-7, 1], [7, 2], [-6, -5], [6, -8]]) { const pool = mesh(new THREE.CircleGeometry(1.4, 24), water); pool.rotation.x = -Math.PI / 2; pool.position.set(x, -.075, z); pool.scale.set(1.2, .7, 1); game.sceneObjects.push(pool); }
}
function buildObservatory() {
  const rockMat = mat(0x373247), brass = mat(0x776b8a, .55, { metalness: .42 }), crystalMat = mat(0x8e6ab1, .4, { emissive: 0x583a80, emissiveIntensity: .38 });
  // Fallen meteor fragments around the open observatory courtyard.
  for (let i = 0; i < 24; i++) {
    const a = i * 2.399, r = 8.5 + (i % 4) * 1.7, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 3.1 && z > -10) continue;
    const rock = mesh(new THREE.DodecahedronGeometry(.55 + (i % 4) * .18, 0), i % 3 === 0 ? crystalMat : rockMat);
    rock.position.set(x, .1, z); rock.rotation.set(i * .37, a, i * .12); rock.scale.set(1, .65 + (i % 3) * .25, .75); game.sceneObjects.push(rock); game.obstacles.push({ x, z, r: .55 });
  }
  // Concentric astronomical rings, deliberately broken into arcs.
  for (let ring = 0; ring < 3; ring++) {
    const radius = 3.1 + ring * 1.25, tube = .035 + ring * .01;
    const arc = mesh(new THREE.TorusGeometry(radius, tube, 7, 64, Math.PI * 1.58), brass);
    arc.position.set(0, 1.1 + ring * .6, -1.5); arc.rotation.set(.3 + ring * .35, ring * .55, .15); game.sceneObjects.push(arc);
  }
  for (let i = 0; i < 5; i++) {
    const shard = mesh(new THREE.OctahedronGeometry(.32 + (i % 2) * .15), crystalMat); const a = i * 1.256;
    shard.position.set(Math.cos(a) * 4.4, .5 + (i % 3) * .35, -1.5 + Math.sin(a) * 4.4); shard.rotation.set(.2, a, .4); game.sceneObjects.push(shard); game.obstacles.push({ x: shard.position.x, z: shard.position.z, r: .35 });
    levelLight(0x966bc6, .35, 3, shard.position.x, 1, shard.position.z);
  }
  const plinth = cylinder(scene, 0, .45, -1.5, 1.15, 1.35, .9, rockMat, 8); game.sceneObjects.push(plinth); game.obstacles.push({ x: 0, z: -1.5, r: 1.35 });
  const telescope = group(); cylinder(telescope, 0, .2, 0, .24, .34, 3, brass, 10).rotation.z = -.55; cylinder(telescope, 0, 1.52, -.65, .48, .35, .25, brass, 10).rotation.z = -.55;
  telescope.position.set(-7, 0, -9); telescope.rotation.y = .55; addProp(telescope, -7, -9, .8);
  for (const [x, z, rot] of [[-10, 1, .25], [10, -4, -.35], [-9, 10, .7], [10, 10, -.5]]) {
    const arch = group(); cylinder(arch, -1.2, 1.5, 0, .15, .2, 3, brass, 8); cylinder(arch, 1.2, 1.5, 0, .15, .2, 3, brass, 8); box(arch, 0, 3, 0, 2.6, .18, .2, brass);
    arch.position.set(x, 0, z); arch.rotation.y = rot; addProp(arch, x, z, 1.2);
  }
}

function buildOrb(config, x, z, index) {
  const root = group();
  const coreMat = mat(config.orb, .28, { emissive: config.orb, emissiveIntensity: 2.4, metalness: .12 });
  const core = mesh(shared.orbCore, coreMat, root); core.position.y = 1.05;
  const ring = mesh(shared.orbRing, mat(config.accent, .35, { emissive: config.accent, emissiveIntensity: 1.6 }), root); ring.position.y = 1.05; ring.rotation.x = Math.PI / 2.35;
  const ring2 = mesh(shared.orbRing, mat(0xe5f2d2, .45, { emissive: config.accent, emissiveIntensity: .8 }), root); ring2.position.y = 1.05; ring2.rotation.x = Math.PI / 3; ring2.scale.setScalar(.68);
  const glow = new THREE.PointLight(config.orb, 1.25, 4, 2); glow.position.y = 1.1; root.add(glow);
  root.position.set(x, 0, z); root.userData.index = index; root.userData.baseY = 0;
  game.orbs.push(root); game.sceneObjects.push(root);
}
function buildExit(config, x, z) {
  const root = group();
  const frameMat = mat(config.accent, .48, { emissive: config.accent, emissiveIntensity: .5 });
  const left = cylinder(root, -1.05, 1.5, 0, .13, .18, 3, frameMat, 8);
  const right = cylinder(root, 1.05, 1.5, 0, .13, .18, 3, frameMat, 8);
  const top = box(root, 0, 3, 0, 2.35, .18, .2, frameMat);
  left.rotation.z = .04; right.rotation.z = -.04; root.position.set(x, 0, z);
  const portal = mesh(new THREE.PlaneGeometry(1.9, 2.7), mat(config.accent, .3, { emissive: config.accent, emissiveIntensity: 1.7, transparent: true, opacity: .46, side: THREE.DoubleSide }), root);
  portal.position.set(0, 1.45, .05);
  const ring = mesh(new THREE.TorusGeometry(1.25, .045, 8, 36), mat(config.accent, .4, { emissive: config.accent, emissiveIntensity: 1.3 }), root);
  ring.position.set(0, 1.55, .1); ring.scale.y = 1.2;
  const light = new THREE.PointLight(config.accent, .7, 5, 2); light.position.set(0, 1.4, 0); root.add(light);
  root.userData.portal = portal; root.userData.ring = ring; root.userData.ready = false;
  game.exit = root; game.sceneObjects.push(root);
}
function buildMonster(config, x, z) {
  const root = group();
  const dark = mat(config.theme === 'chapel' ? 0x111c21 : config.theme === 'observatory' ? 0x17121e : 0x111713, .84, { emissive: config.theme === 'chapel' ? 0x071318 : 0x080908, emissiveIntensity: .25 });
  const bone = mat(config.theme === 'chapel' ? 0x566e73 : config.theme === 'observatory' ? 0x4a365a : 0x393e31, .75, { emissive: config.accent, emissiveIntensity: .13 });
  const eyeMat = mat(config.accent, .2, { emissive: config.accent, emissiveIntensity: 3.2 });
  const torso = mesh(new THREE.CapsuleGeometry(.43, .9, 5, 8), dark, root); torso.position.y = 1.2;
  const head = mesh(new THREE.SphereGeometry(.31, 14, 12), dark, root); head.position.set(0, 2.06, -.06);
  for (const side of [-1, 1]) {
    const eye = mesh(shared.eye, eyeMat, root); eye.position.set(side * .13, 2.09, -.335); eye.scale.set(.72, .62, .5);
    const limb = cylinder(root, side * .43, .92, .03, .065, .13, 1.35, bone, 7); limb.rotation.z = side * -.22;
    if (config.theme === 'chapel') {
      const trailing = mesh(new THREE.ConeGeometry(.33, 1.25, 7), dark, root); trailing.position.set(side * .16, .15, .12); trailing.rotation.x = Math.PI;
    } else if (config.theme === 'forest') {
      const antler = cylinder(root, side * .25, 2.47, -.04, .035, .07, .72, bone, 5); antler.rotation.z = side * -.43;
    } else {
      const shard = mesh(new THREE.ConeGeometry(.13, .75, 5), bone, root); shard.position.set(side * .26, 2.48, -.04); shard.rotation.z = side * -.48;
    }
  }
  if (config.theme === 'chapel') {
    const veil = mesh(new THREE.ConeGeometry(.68, 1.65, 9), dark, root); veil.position.set(0, .35, .04); veil.rotation.x = Math.PI;
    torso.scale.set(.82, 1.3, .82);
  }
  if (config.theme === 'observatory') {
    const halo = mesh(new THREE.TorusGeometry(.48, .035, 6, 24), bone, root); halo.position.y = 2.35; halo.rotation.x = .55;
    for (let i = 0; i < 3; i++) { const rib = cylinder(root, Math.sin(i * 2.1) * .35, .75, Math.cos(i * 2.1) * .25, .045, .07, .9, bone, 5); rib.rotation.z = i * 1.8; }
  }
  const glow = new THREE.PointLight(config.accent, 1.0, 4.5, 2); glow.position.set(0, 1.9, -.1); root.add(glow);
  root.position.set(x, 0, z); root.userData.baseX = x; root.userData.baseZ = z;
  scene.add(root);
  game.monster = { group: root, speed: config.theme === 'forest' ? 1.45 : config.theme === 'chapel' ? 1.22 : 1.15, phase: Math.random() * 5, lastTarget: new THREE.Vector3(x, 0, z), teleportTimer: 6, visible: true };
}
function buildLevel(index) {
  clearLevel();
  const config = levels[index];
  scene.background = new THREE.Color(config.sky); scene.fog = new THREE.FogExp2(config.fog, .035);
  scene.add(new THREE.HemisphereLight(config.accent, config.ground, .5));
  const ambient = scene.children[scene.children.length - 1]; ambient.userData.levelLight = true;
  const moon = new THREE.DirectionalLight(config.accent, .52); moon.position.set(-5, 10, 4); moon.userData.levelLight = true; scene.add(moon);
  buildFloor(config);
  if (config.theme === 'forest') buildForest(); else if (config.theme === 'chapel') buildChapel(); else buildObservatory();
  config.orbs.forEach((p, i) => buildOrb(config, p[0], p[1], i));
  buildExit(config, config.exit[0], config.exit[1]);
  buildMonster(config, config.hunter[0], config.hunter[1]);
  game.player.set(config.start[0], 0, config.start[1]); game.yaw = 0; game.pitch = 0;
  game.flashlight = false;
  if (game.flashlightLight) scene.remove(game.flashlightLight);
  game.flashlightLight = new THREE.SpotLight(config.accent, 0, 14, .34, .55, 1.35);
  game.flashlightLight.position.set(0, 1.55, 0);
  game.flashlightLight.target.position.set(0, 0, -2);
  camera.add(game.flashlightLight);
  camera.add(game.flashlightLight.target);
  $('flashlight-button').classList.remove('active');
  $('flashlight-button').setAttribute('aria-pressed', 'false');
  camera.position.set(game.player.x, 1.62, game.player.z); camera.rotation.set(0, 0, 0);
  game.collected = 0; game.threat = 0; game.lastNoise.copy(game.player); game.noiseTimer = 0; game.elapsed = 0;
  $('hud-level').textContent = config.name; $('orb-count').innerHTML = '00 <small>/ 03</small>';
  $('threat-meter-fill').style.width = '4%'; $('hint-text').textContent = 'FIND THE LIGHTS';
  updateExit(false);
}
function updateExit(ready) {
  if (!game.exit) return;
  game.exit.userData.ready = ready;
  const portal = game.exit.userData.portal;
  portal.material.opacity = ready ? .82 : .16;
  portal.material.emissiveIntensity = ready ? 2.6 : .45;
  game.exit.userData.ring.material.emissiveIntensity = ready ? 2.3 : .5;
  $('hint-text').textContent = ready ? 'THE EXIT IS OPEN · FIND THE GATE' : game.collected > 0 ? 'THE LIGHTS ARE CALLING' : 'FIND THE LIGHTS';
}
function syncBriefing() {
  const config = levels[game.levelIndex];
  $('brief-kicker').textContent = `FIELD NOTE 0${game.levelIndex + 1} · ${config.monster.toUpperCase()}`;
  $('brief-title').textContent = config.place; $('brief-copy').textContent = config.copy;
  $('brief-warning').textContent = config.warning;
  $('continue-button').innerHTML = game.levelIndex === 0 ? 'STEP INTO THE DARK <span>↗</span>' : 'DESCEND FURTHER <span>↗</span>';
}

let audioContext = null;
function sound(frequency = 480, duration = .16, wave = 'sine', volume = .045) {
  try {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    const osc = audioContext.createOscillator(), gain = audioContext.createGain();
    osc.type = wave; osc.frequency.setValueAtTime(frequency, audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(50, frequency * .65), audioContext.currentTime + duration);
    gain.gain.setValueAtTime(volume, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + duration);
  } catch (_) { /* audio is a bonus; gameplay never depends on it */ }
}
function showMessage(text, duration = 1.8) {
  const el = $('center-message'); el.textContent = text; el.classList.add('show'); game.messageTimer = duration;
}
function setPlaying() {
  $('briefing').classList.remove('visible'); $('pause-pill').classList.add('hidden'); $('hud').classList.remove('hidden');
  game.state = 'playing'; game.lastTouch = null;
  if (!('ontouchstart' in window) && canvas.requestPointerLock) canvas.requestPointerLock();
  if (audioContext && audioContext.state === 'suspended') audioContext.resume();
  clock.getDelta();
}
function pauseGame() {
  if (game.state !== 'playing') return;
  game.state = 'paused'; $('pause-pill').classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}
function finishGame(won) {
  game.state = won ? 'won' : 'dead';
  if (document.pointerLockElement) document.exitPointerLock();
  $('hud').classList.add('hidden'); $('pause-pill').classList.add('hidden');
  $('end-kicker').textContent = won ? 'THE NIGHT RELEASES YOU' : 'THE DARK TAKES YOU';
  $('end-title').textContent = won ? 'You made it out.' : ['The woods keep you.', 'The water remembers.', 'The stars go quiet.'][game.levelIndex];
  $('end-copy').textContent = won ? 'Three places. Three lights. You carried the last one home.' : `${levels[game.levelIndex].monster} found you before the exit.`;
  $('end-button').innerHTML = won ? 'PLAY AGAIN <span>↗</span>' : 'TRY AGAIN <span>↗</span>';
  $('end-screen').classList.add('visible');
}
function movePlayer(dt) {
  let forward = (game.keys.KeyW || game.keys.ArrowUp ? 1 : 0) - (game.keys.KeyS || game.keys.ArrowDown ? 1 : 0) - game.joystick.y;
  let sideways = (game.keys.KeyD || game.keys.ArrowRight ? 1 : 0) - (game.keys.KeyA || game.keys.ArrowLeft ? 1 : 0) + game.joystick.x;
  const length = Math.hypot(forward, sideways); if (length > 1) { forward /= length; sideways /= length; }
  const running = !!(game.keys.ShiftLeft || game.keys.ShiftRight || game.runTouch);
  const speed = running ? 5.15 : 3.15;
  const dx = (Math.sin(game.yaw) * forward + Math.cos(game.yaw) * sideways) * speed * dt;
  const dz = (-Math.cos(game.yaw) * forward + Math.sin(game.yaw) * sideways) * speed * dt;
  const oldX = game.player.x, oldZ = game.player.z;
  game.player.x += dx; game.player.z += dz;
  for (const obstacle of game.obstacles) {
    const ox = game.player.x - obstacle.x, oz = game.player.z - obstacle.z;
    const dist = Math.hypot(ox, oz), min = .38 + obstacle.r;
    if (dist < min && dist > 0) {
      const push = min - dist; game.player.x += ox / dist * push; game.player.z += oz / dist * push;
    }
  }
  game.player.x = THREE.MathUtils.clamp(game.player.x, -15.1, 15.1); game.player.z = THREE.MathUtils.clamp(game.player.z, -15.1, 15.1);
  const moving = Math.abs(game.player.x - oldX) + Math.abs(game.player.z - oldZ) > .001;
  if (moving && running) { game.noiseTimer -= dt; if (game.noiseTimer <= 0) { game.lastNoise.copy(game.player); game.noiseTimer = .32; } }
  game.bob += dt * (moving ? running ? 13 : 9 : 2);
  camera.position.set(game.player.x, 1.62 + (moving ? Math.sin(game.bob) * (running ? .055 : .028) : 0), game.player.z);
  camera.rotation.set(game.pitch, game.yaw, 0, 'YXZ');
  game._moving = moving; game._running = running;
}
function updateMonster(dt) {
  const monster = game.monster, config = levels[game.levelIndex], root = monster.group;
  const dx = game.player.x - root.position.x, dz = game.player.z - root.position.z, distance = Math.hypot(dx, dz) || .001;
  const look = new THREE.Vector3(Math.sin(game.yaw), 0, -Math.cos(game.yaw));
  const toward = new THREE.Vector3(dx / distance, 0, dz / distance);
  const seen = toward.dot(look) > .57 && distance < 15;
  let targetX = game.player.x, targetZ = game.player.z, moveFactor = 1;
  if (config.theme === 'forest') {
    // The Stalker freezes as soon as the player faces it; the blink lights hint at it shifting.
    moveFactor = seen ? .035 : 1.22;
    if (!seen && distance > 5) moveFactor = .85;
    root.userData.seen = seen;
  } else if (config.theme === 'chapel') {
    // Movement gives the Wraith a trail to follow. Standing still is the only cover.
    moveFactor = game._moving ? 1.18 : .015;
    monster.teleportTimer -= dt;
    if (monster.teleportTimer <= 0 && distance > 5 && distance < 14) {
      const angle = Math.atan2(dz, dx) + (Math.random() - .5) * 1.4;
      root.position.set(game.player.x - Math.cos(angle) * 5, 0, game.player.z - Math.sin(angle) * 5);
      monster.teleportTimer = 8 + Math.random() * 5; showMessage('THE WATER MOVED.', 1.2);
    }
  } else {
    // The Hollow investigates the last sprinting footstep instead of tracking a quiet player.
    const noiseDist = Math.hypot(game.lastNoise.x - root.position.x, game.lastNoise.z - root.position.z);
    if (game._running && distance < 12) { game.lastNoise.set(game.player.x, 0, game.player.z); }
    targetX = game.lastNoise.x; targetZ = game.lastNoise.z;
    const targetDistance = Math.hypot(targetX - root.position.x, targetZ - root.position.z);
    moveFactor = targetDistance > .8 ? (noiseDist < 1.6 ? .24 : 1.05) : .15;
    if (distance < 3.5 && game._moving) { targetX = game.player.x; targetZ = game.player.z; moveFactor = 1.35; }
  }
  const vx = targetX - root.position.x, vz = targetZ - root.position.z;
  const len = Math.hypot(vx, vz) || 1;
  root.position.x += (vx / len) * monster.speed * moveFactor * dt;
  root.position.z += (vz / len) * monster.speed * moveFactor * dt;
  root.position.x = THREE.MathUtils.clamp(root.position.x, -14.5, 14.5); root.position.z = THREE.MathUtils.clamp(root.position.z, -14.5, 14.5);
  monster.phase += dt;
  root.position.y = Math.sin(monster.phase * 2.2) * .075;
  root.rotation.y = Math.atan2(game.player.x - root.position.x, game.player.z - root.position.z) + Math.PI;
  if (config.theme === 'chapel') root.visible = Math.sin(monster.phase * 2.4) > -.5 || distance < 3.5;
  else root.visible = true;
  const danger = THREE.MathUtils.clamp(1 - distance / 11, 0, 1);
  game.threat = THREE.MathUtils.lerp(game.threat, danger, dt * 2.2);
  const fill = $('threat-meter-fill'); fill.style.width = `${Math.max(3, game.threat * 100)}%`;
  fill.style.background = game.threat > .68 ? '#e18578' : game.threat > .4 ? '#e5ca8d' : '#c9e69b';
  if (game.threat > .82) {
    game.heartbeatTimer -= dt;
    if (game.heartbeatTimer <= 0) { sound(92, .35, 'triangle', .025); game.heartbeatTimer = .85; }
  }
  if (distance < 1.12) finishGame(false);
}
function updateCollectibles(dt) {
  for (let i = game.orbs.length - 1; i >= 0; i--) {
    const orb = game.orbs[i];
    orb.position.y = Math.sin(game.gameClock * 2.1 + i * 2) * .14;
    orb.rotation.y += dt * (i % 2 ? -1 : 1) * .65;
    if (Math.hypot(game.player.x - orb.position.x, game.player.z - orb.position.z) < 1.15) {
      scene.remove(orb); game.orbs.splice(i, 1); game.collected++;
      $('orb-count').innerHTML = `${String(game.collected).padStart(2, '0')} <small>/ 03</small>`;
      sound(540 + game.collected * 115, .34, 'sine', .07); showMessage(['LIGHT RECOVERED', 'TWO LIGHTS REMAIN', 'THE EXIT IS OPEN'][game.collected - 1]);
      if (game.collected === 3) updateExit(true);
    }
  }
  if (game.exit) {
    game.exit.userData.ring.rotation.z += dt * (game.exit.userData.ready ? .35 : .12);
    if (game.exit.userData.ready && Math.hypot(game.player.x - game.exit.position.x, game.player.z - game.exit.position.z) < 1.55) {
      if (game.levelIndex === levels.length - 1) finishGame(true);
      else {
        game.levelIndex++; buildLevel(game.levelIndex); syncBriefing(); game.state = 'briefing'; $('hud').classList.add('hidden'); $('briefing').classList.add('visible');
        sound(660, .5, 'triangle', .065);
      }
    }
  }
}

window.__gameDebug = { game, levels, updateExit, buildLevel, finishGame };
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .045);
  if (game.state === 'playing') {
    game.elapsed += dt; game.gameClock += dt;
    movePlayer(dt); updateMonster(dt); updateCollectibles(dt);
    if (game.messageTimer > 0) { game.messageTimer -= dt; if (game.messageTimer <= 0) $('center-message').classList.remove('show'); }
  } else {
    game.gameClock += dt * .45;
    for (const orb of game.orbs) { orb.position.y = Math.sin(game.gameClock * 2 + orb.userData.index) * .12; orb.rotation.y += dt * .18; }
    if (game.monster) { game.monster.phase += dt * .4; game.monster.group.position.y = Math.sin(game.monster.phase * 2) * .04; }
    if (game.exit) game.exit.userData.ring.rotation.z += dt * .08;
  }
  renderer.render(scene, camera);
}

const touchDevice = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
$('start-button').addEventListener('click', () => {
  game.levelIndex = 0; buildLevel(0); syncBriefing();
  $('title-screen').classList.remove('visible'); $('briefing').classList.add('visible');
  sound(320, .28, 'sine', .035);
});
$('continue-button').addEventListener('click', setPlaying);
$('end-button').addEventListener('click', () => {
  $('end-screen').classList.remove('visible'); game.levelIndex = 0; buildLevel(0); syncBriefing();
  $('briefing').classList.add('visible'); sound(360, .22, 'sine', .035);
});
window.addEventListener('keydown', (event) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  game.keys[event.code] = true;
  if (event.code === 'Escape') {
    event.preventDefault();
    if (game.state === 'playing') pauseGame();
    else if (game.state === 'paused') {
      game.state = 'playing'; $('pause-pill').classList.add('hidden');
      if (!touchDevice && canvas.requestPointerLock) canvas.requestPointerLock();
    }
  }
});
window.addEventListener('keyup', (event) => { game.keys[event.code] = false; });
window.addEventListener('blur', () => { game.keys = {}; if (game.state === 'playing' && !touchDevice) pauseGame(); });
document.addEventListener('pointerlockchange', () => {
  if (!touchDevice && game.state === 'playing' && !document.pointerLockElement) pauseGame();
});
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement && game.state === 'playing') {
    game.yaw -= event.movementX * .00225;
    game.pitch = THREE.MathUtils.clamp(game.pitch - event.movementY * .002, -1.25, 1.25);
  }
});
canvas.addEventListener('click', () => {
  if (game.state === 'paused') {
    game.state = 'playing'; $('pause-pill').classList.add('hidden');
    if (!touchDevice && canvas.requestPointerLock) canvas.requestPointerLock();
  } else if (game.state === 'playing' && !touchDevice && !document.pointerLockElement && canvas.requestPointerLock) canvas.requestPointerLock();
});
canvas.addEventListener('pointerdown', (event) => {
  if (!touchDevice || game.state !== 'playing') return;
  game.dragging = true; game.lastTouch = { x: event.clientX, y: event.clientY };
});
window.addEventListener('pointermove', (event) => {
  if (!touchDevice || !game.dragging || !game.lastTouch || game.state !== 'playing') return;
  const dx = event.clientX - game.lastTouch.x, dy = event.clientY - game.lastTouch.y;
  game.yaw -= dx * .005; game.pitch = THREE.MathUtils.clamp(game.pitch - dy * .004, -1.2, 1.2);
  game.lastTouch = { x: event.clientX, y: event.clientY };
});
window.addEventListener('pointerup', () => { game.dragging = false; game.lastTouch = null; });
const pad = $('touch-pad'), stick = document.querySelector('.touch-stick');
pad.addEventListener('pointerdown', (event) => { event.stopPropagation(); pad.setPointerCapture(event.pointerId); updateStick(event); });
pad.addEventListener('pointermove', (event) => { if (pad.hasPointerCapture(event.pointerId)) updateStick(event); });
function updateStick(event) {
  const rect = pad.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
  const max = rect.width * .32, dx = event.clientX - cx, dy = event.clientY - cy, dist = Math.hypot(dx, dy), scale = dist > max ? max / dist : 1;
  const x = dx * scale, y = dy * scale;
  stick.style.transform = `translate(${x}px, ${y}px)`;
  game.joystick.x = x / max; game.joystick.y = y / max;
}
function releaseStick() { game.joystick.x = 0; game.joystick.y = 0; stick.style.transform = ''; }
pad.addEventListener('pointerup', releaseStick); pad.addEventListener('pointercancel', releaseStick);
const runButton = $('run-button');
runButton.addEventListener('pointerdown', (event) => { event.preventDefault(); runButton.setPointerCapture(event.pointerId); game.runTouch = true; runButton.classList.add('active'); });
function stopRun() { game.runTouch = false; runButton.classList.remove('active'); }
runButton.addEventListener('pointerup', stopRun); runButton.addEventListener('pointercancel', stopRun); runButton.addEventListener('lostpointercapture', stopRun);
const flashlightButton = $('flashlight-button');
flashlightButton.addEventListener('click', () => {
  if (game.state !== 'playing') return;
  game.flashlight = !game.flashlight;
  if (game.flashlightLight) game.flashlightLight.intensity = game.flashlight ? 2.25 : 0;
  flashlightButton.classList.toggle('active', game.flashlight);
  flashlightButton.setAttribute('aria-pressed', String(game.flashlight));
  sound(game.flashlight ? 680 : 420, .09, 'square', .025);
});
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyF' && game.state === 'playing') flashlightButton.click();
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
});

buildLevel(0);
animate();
