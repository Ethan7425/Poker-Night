// Your chips as real 3D objects on the felt (three.js). The scene has three
// zones: your stack, your bet in front of the betting line, and the pot.
// layout() says how many chips of each value every zone holds; chips then
// move between zones instead of popping in and out. While you wait for your
// turn the chips in your stack are yours to play with: throw them around,
// riffle, build a spiral, blow them up, tidy up.
(function (PN) {

const H = 0.27; // chip height, radius is 1
const LINE_Z = 0.35; // chips released past this line are bet
const CAPS = { stack: 16, bet: 14, pot: 9 };
const FAR = -15;

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 8;
  return t;
}

function faceTexture(value, color, ink, onRedraw) {
  const label = value >= 1000 ? `${value / 1000}k` : String(value);
  const draw = (g) => {
    g.setTransform(1, 0, 0, 1, 128, 128);
    g.setLineDash([]);
    g.fillStyle = color; g.fillRect(-128, -128, 256, 256);
    g.fillStyle = ink;
    for (let i = 0; i < 6; i += 1) {
      const a = Math.PI / 2 + (i * Math.PI) / 3;
      g.beginPath(); g.arc(0, 0, 130, a - 0.2, a + 0.2); g.arc(0, 0, 96, a + 0.2, a - 0.2, true); g.fill();
    }
    g.strokeStyle = ink; g.globalAlpha = 0.55; g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 84, 0, 7); g.stroke();
    g.setLineDash([5, 9]); g.beginPath(); g.arc(0, 0, 76, 0, 7); g.stroke();
    g.globalAlpha = 1;
    g.font = `${label.length > 3 ? 50 : label.length > 2 ? 66 : 84}px Limelight, Georgia, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, 0, 6);
  };
  const texture = makeCanvas(256, 256, draw);
  // The first game can start before the font has arrived.
  if (document.fonts && !document.fonts.check('84px Limelight')) {
    document.fonts.load('84px Limelight', label).then(() => { draw(texture.image.getContext('2d')); texture.needsUpdate = true; onRedraw(); }, () => {});
  }
  return texture;
}

function edgeTexture(color, ink) {
  return makeCanvas(384, 8, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 384, 8);
    g.fillStyle = ink;
    for (let i = 0; i <= 6; i += 1) g.fillRect(i * 64 - 12, 0, 24, 8);
  });
}

// Throws when WebGL is unavailable; callers fall back to plain buttons.
function createChipScene(host, { denominations, onChip, onBet, canPlay = () => false }) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'chips3d';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xfff6e0, 0x2a5a45, 0.75));
  const lamp = new THREE.DirectionalLight(0xfff1d6, 0.85);
  lamp.position.set(-6, 16, -1);
  lamp.target.position.set(0, 0, -1);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  lamp.shadow.radius = 4;
  lamp.shadow.bias = -0.0015;
  scene.add(lamp, lamp.target);

  const board = new THREE.Group(); // everything that turns when you drag the felt
  scene.add(board);
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.38 }));
  felt.rotation.x = -Math.PI / 2;
  felt.receiveShadow = true;
  board.add(felt);
  const line = new THREE.Mesh(
    new THREE.RingGeometry(18, 18.09, 160),
    new THREE.MeshBasicMaterial({ color: 0xe6bd55, transparent: true, opacity: 0.55 }),
  );
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.01, 18 + LINE_Z);
  board.add(line);

  // ---- chip models ----
  const bevel = 0.05;
  const side = new THREE.LatheGeometry([
    [1 - bevel, 0], [1, bevel], [1, H - bevel], [1 - bevel, H],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const face = new THREE.CircleGeometry(1 - bevel, 48);
  face.rotateX(-Math.PI / 2);
  face.translate(0, H, 0);
  const sorted = [...denominations].filter((d) => d.value > 0).sort((a, b) => a.value - b.value);
  const materials = new Map(sorted.map((d) => {
    const ink = PN.chipTextColor(d.color);
    const opts = { roughness: 0.42, metalness: 0.02 };
    return [d.value, {
      face: new THREE.MeshStandardMaterial({ ...opts, map: faceTexture(d.value, d.color, ink, () => wake()) }),
      side: new THREE.MeshStandardMaterial({ ...opts, map: edgeTexture(d.color, ink) }),
    }];
  }));

  function makeChip(value) {
    const g = new THREE.Group();
    const m = materials.get(value);
    const a = new THREE.Mesh(side, m.side);
    const b = new THREE.Mesh(face, m.face);
    a.castShadow = true; a.receiveShadow = true; b.receiveShadow = true;
    g.add(a, b);
    g.rotation.y = (Math.random() - 0.5) * 0.9;
    board.add(g);
    const chip = { value, g, zone: null, anim: null, free: false, body: null, jx: (Math.random() - 0.5) * 0.09, jz: (Math.random() - 0.5) * 0.09 };
    a.userData.chip = chip; b.userData.chip = chip;
    return chip;
  }

  // ---- where chips sit ----
  const perRow = Math.max(3, Math.ceil(sorted.length / 2));
  const gap = 2.45;

  function stackSpot(value) {
    const i = sorted.findIndex((d) => d.value === value);
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, sorted.length - row * perRow);
    return { x: ((i % perRow) - (inRow - 1) / 2) * gap, z: 4.7 - row * 2.5 };
  }

  function pileSpot(zone, order, total) {
    const cols = Math.min(total, zone === 'bet' ? 3 : 4);
    const row = Math.floor(order / cols);
    const inRow = Math.min(cols, total - row * cols);
    return {
      x: ((order % cols) - (inRow - 1) / 2) * (zone === 'bet' ? 2.2 : 2.02),
      z: (zone === 'bet' ? -1.7 : -5.9) - row * 2.15,
    };
  }

  // ---- animation: only runs while something moves ----
  const chips = new Set();
  let frame = 0;
  const calm = PN.calm();

  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function moveTo(chip, x, y, z, { delay = 0, arc = 0, dur = 420, spin = 0, then } = {}) {
    chip.body = null;
    const from = chip.g.position.clone();
    chip.anim = { from, x, y, z, spin, rx: chip.g.rotation.x, rz: chip.g.rotation.z, t0: performance.now() + (calm ? 0 : delay), dur: calm ? 1 : dur, arc, then };
    wake();
  }

  let lastTick = 0;
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, (now - lastTick) / 1000 || 0.016);
    lastTick = now;
    let busy = fly(dt);
    chips.forEach((chip) => {
      const a = chip.anim;
      if (!a) return;
      busy = true;
      const t = Math.min(1, Math.max(0, (now - a.t0) / a.dur));
      const e = 1 - (1 - t) ** 3;
      chip.g.position.set(
        a.from.x + (a.x - a.from.x) * e,
        a.from.y + (a.y - a.from.y) * e + Math.sin(Math.PI * e) * a.arc,
        a.from.z + (a.z - a.from.z) * e,
      );
      // Whatever way up it was, it ends lying flat.
      chip.g.rotation.x = a.rx * (1 - e) + a.spin * e;
      chip.g.rotation.z = a.rz * (1 - e);
      if (t >= 1) { chip.g.rotation.x = 0; chip.anim = null; if (a.then) a.then(); }
    });
    renderer.render(scene, camera);
    if (busy) wake();
  }

  function discard(chip) {
    board.remove(chip.g);
    chips.delete(chip);
  }

  // ---- matching chips to what each zone should hold ----
  const piles = { stack: new Map(), bet: new Map(), pot: new Map() };
  const pileOf = (zone, value) => {
    if (!piles[zone].has(value)) piles[zone].set(value, []);
    return piles[zone].get(value);
  };
  let firstLayout = true;

  // zones: { stack, bet, pot }, each { [value]: count }. `from` is where
  // chips of others come from, and go to: a seat's direction, or nothing.
  function layout(zones, { from = null } = {}) {
    const away = from ? { x: from.x * 7, z: -6 - from.y * 8 } : { x: 0, z: FAR };
    const spare = [];
    const missing = [];
    Object.keys(piles).forEach((zone) => sorted.forEach(({ value }) => {
      const pile = pileOf(zone, value);
      const want = Math.min(CAPS[zone], zones[zone][value] || 0);
      while (pile.length > want) spare.push(pile.pop());
      if (pile.length < want) missing.push({ zone, value, n: want - pile.length });
    }));

    let step = 0;
    missing.forEach(({ zone, value, n }) => {
      for (let k = 0; k < n; k += 1) {
        const i = spare.findIndex((c) => c.value === value);
        let chip = i >= 0 ? spare.splice(i, 1)[0] : null;
        if (!chip) {
          chip = makeChip(value);
          chips.add(chip);
          const spot = zone === 'stack' && firstLayout ? stackSpot(value) : { x: away.x + (Math.random() - 0.5) * (from ? 1 : 9), z: away.z };
          chip.g.position.set(spot.x, firstLayout ? 9 : 2, spot.z);
        }
        chip.zone = zone;
        chip.free = false;
        chip.moving = { delay: step * (firstLayout ? 14 : 28), arc: firstLayout ? 0 : 2.2 };
        step += 1;
        pileOf(zone, value).push(chip);
      }
    });
    // Nobody here holds these any more: they slide off to another player.
    spare.forEach((chip, i) => {
      chip.zone = null;
      moveTo(chip, away.x + (Math.random() - 0.5) * (from ? 1.5 : 12), 0.5, away.z, { delay: i * 18, dur: 600, arc: 1, then: () => discard(chip) });
    });

    Object.keys(piles).forEach((zone) => {
      const used = sorted.filter(({ value }) => pileOf(zone, value).length).map((d) => d.value).reverse();
      sorted.forEach(({ value }) => {
        const spot = zone === 'stack' ? stackSpot(value) : pileSpot(zone, used.indexOf(value), used.length);
        pileOf(zone, value).forEach((chip, k) => {
          if (chip.free) return;
          const x = spot.x + chip.jx; const y = k * H; const z = spot.z + chip.jz;
          const end = chip.anim || chip.g.position;
          if (Math.abs(end.x - x) + Math.abs(end.y - y) + Math.abs(end.z - z) > 0.001) moveTo(chip, x, y, z, chip.moving);
          chip.moving = undefined;
        });
      });
    });
    firstLayout = false;
    wake();
  }

  // ---- touch: tap a stack, or drag a chip over the line ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.6);
  let grab = null;

  function aim(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (grab) return;
    aim(e);
    const hit = ray.intersectObjects(board.children, true).find((h) => h.object.userData.chip?.zone);
    const target = hit?.object.userData.chip;
    const pile = target?.zone === 'stack' ? pileOf('stack', target.value) : null;
    grab = {
      id: e.pointerId, x: e.clientX, y: e.clientY, yaw: board.rotation.y, moved: false,
      zone: target?.zone, chip: !pile ? null : target.free ? target : pile.filter((c) => !c.free).pop() || target,
      playing: canPlay(), trail: [],
    };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 8) return;
    grab.moved = true;
    if (grab.chip) {
      aim(e);
      const p = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
      if (p) {
        board.worldToLocal(p);
        grab.chip.anim = null; grab.chip.body = null;
        grab.chip.g.position.copy(p);
        grab.trail = [...grab.trail.slice(-4), { x: p.x, z: p.z, at: e.timeStamp }];
      }
    } else if (!grab.zone) {
      board.rotation.y = Math.max(-0.45, Math.min(0.45, grab.yaw + (e.clientX - grab.x) * 0.004));
    }
    wake();
  });

  function release(e) {
    if (!grab || e.pointerId !== grab.id) return;
    const { chip, moved, zone, playing, trail } = grab;
    grab = null;
    if (e.type === 'pointercancel') { settle(chip); return; }
    if (chip && playing) {
      if (moved) toss(chip, trail);
      else flip(chip);
    } else if (chip) {
      const wantsBet = !moved || chip.g.position.z < LINE_Z;
      if (!wantsBet || !onChip(chip.value)) settle(chip, !moved);
    } else if (zone === 'bet' && !moved) onBet();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // Puts a chip back on its stack, with a little hop when it was tapped.
  function settle(chip, hop = false) {
    if (!chip || chip.zone !== 'stack') return;
    chip.free = false;
    const spot = stackSpot(chip.value);
    const k = pileOf('stack', chip.value).indexOf(chip);
    moveTo(chip, spot.x + chip.jx, k * H, spot.z + chip.jz, { arc: hop ? 0.8 : 0.3, dur: 280 });
  }

  // ---- playing with your chips. Only looks: amounts never change. ----
  const G = 34; // gravity
  const YARD = { x: 0, near: 5.3, far: 0.9 }; // your side of the betting line
  const mine = () => [...piles.stack.values()].flat();

  // The height a chip comes to rest at: on the felt, or on chips below it.
  function groundAt(chip) {
    let y = 0;
    const p = chip.g.position;
    mine().forEach((o) => {
      if (o === chip || o.body || (o.anim && !o.free)) return;
      const q = o.g.position;
      if (Math.hypot(q.x - p.x, q.z - p.z) < 1.5 && q.y <= p.y + H * 0.5) y = Math.max(y, q.y + H);
    });
    return y;
  }

  // Moves everything that is flying around. Returns whether anything is.
  function fly(dt) {
    let any = false;
    chips.forEach((chip) => {
      const b = chip.body;
      if (!b) return;
      any = true;
      const p = chip.g.position; const r = chip.g.rotation;
      b.vy -= G * dt;
      p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
      r.x += b.wx * dt; r.z += b.wz * dt; r.y += b.wy * dt;
      if (Math.abs(p.x) > YARD.x) { p.x = Math.sign(p.x) * YARD.x; b.vx *= -0.5; }
      if (p.z > YARD.near) { p.z = YARD.near; b.vz *= -0.5; }
      if (p.z < YARD.far) { p.z = YARD.far; b.vz *= -0.5; }
      const floor = b.vy < 0 ? groundAt(chip) : 0;
      if (p.y > floor || b.vy > 0) return;
      p.y = floor;
      b.vx *= 0.55; b.vz *= 0.55; b.wx *= 0.4; b.wz *= 0.4; b.wy *= 0.5;
      if (b.vy < -7) { b.vy *= -0.38; return; }
      chip.body = null;
      // Fall the rest of the way onto whichever side is closer.
      r.x = Math.atan2(Math.sin(r.x), Math.cos(r.x));
      r.z = Math.atan2(Math.sin(r.z), Math.cos(r.z));
      moveTo(chip, p.x, floor, p.z, { dur: 170 });
    });
    return any;
  }

  function launch(chip, vx, vy, vz, spin = 14) {
    chip.free = true;
    chip.anim = null;
    const s = () => (Math.random() - 0.5) * spin;
    chip.body = { vx, vy, vz, wx: s(), wy: s(), wz: s() };
    wake();
  }

  function toss(chip, trail) {
    const a = trail[0]; const b = trail[trail.length - 1];
    const dt = a && b ? (b.at - a.at) / 1000 : 0;
    const v = (d) => (dt > 0 ? Math.max(-16, Math.min(16, d / dt)) : 0);
    launch(chip, a ? v(b.x - a.x) : 0, 1, a ? v(b.z - a.z) : 0, 8);
  }

  // Coin flip on the spot.
  function flip(chip) {
    const p = chip.g.position.clone();
    PN.playChipTick();
    moveTo(chip, p.x, p.y, p.z, { arc: 3.2, dur: 620, spin: Math.PI * 4 });
  }

  function tidy() {
    let i = 0;
    mine().forEach((chip) => {
      if (!chip.free) return;
      const spot = stackSpot(chip.value);
      const k = pileOf('stack', chip.value).indexOf(chip);
      chip.free = false;
      moveTo(chip, spot.x + chip.jx, k * H, spot.z + chip.jz, { delay: i * 9, arc: 1.6, dur: 420 });
      i += 1;
    });
    return i > 0;
  }

  // Splits everything in two piles and riffles them into one another.
  function riffle() {
    const all = mine().slice(0, 28);
    const half = Math.ceil(all.length / 2);
    const now = 380;
    all.forEach((chip, i) => {
      chip.free = true;
      const left = i < half;
      const k = left ? i : i - half;
      const x = left ? -1.5 : 1.5;
      moveTo(chip, x, k * H, 4.4, {
        delay: i * 8, arc: 1.2, dur: now, then: () => {
          if (!chip.free) return;
          const n = left ? k * 2 : k * 2 + 1;
          moveTo(chip, 0, n * H, 4.4, { delay: 260 + n * 34 + (all.length - i) * 8, arc: 0.8, dur: 240 });
        },
      });
    });
  }

  // A staircase of chips winding upwards.
  function spiral() {
    mine().slice(0, 60).forEach((chip, k) => {
      chip.free = true;
      const a = k * 0.62;
      moveTo(chip, Math.cos(a) * 2.6, k * H * 0.34 + (k % 2) * 0.02, 3.2 + Math.sin(a) * 1.8, { delay: k * 26, arc: 2.4, dur: 460 });
    });
  }

  function blowUp() {
    mine().forEach((chip) => {
      const p = chip.g.position;
      const a = Math.atan2(p.z - 3.6, p.x) + (Math.random() - 0.5) * 1.4;
      const power = 3 + Math.random() * 7;
      launch(chip, Math.cos(a) * power, 11 + Math.random() * 11, Math.sin(a) * power * 0.7, 26);
    });
  }

  // name: 'shuffle' | 'spiral' | 'burst' | 'tidy'
  function play(name) {
    ({ shuffle: riffle, spiral, burst: blowUp, tidy })[name]();
  }

  // ---- camera: fit your stacks to the width, keep the pot in view ----
  function fit() {
    const w = host.clientWidth; const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const halfW = ((perRow - 1) / 2) * gap + 1.35;
    YARD.x = halfW - 0.4;
    const tilt = 0.9;
    const at = (x, y, z) => new THREE.Vector3(x, y, z).project(camera);
    for (let dist = 13; dist < 70; dist += 0.5) {
      let target = -2;
      for (let i = 0; i < 12; i += 1) {
        camera.position.set(0, Math.sin(tilt) * dist, target + Math.cos(tilt) * dist);
        camera.lookAt(0, 0, target);
        camera.updateMatrixWorld();
        target -= (at(0, 0, 5.9).y + 0.96) * dist * 0.35;
      }
      if (at(halfW, 0, 5.2).x <= 0.97 && at(0, 1.4, -6.9).y <= (h < 420 ? 0.42 : 0.3)) break;
    }
    // The pot's caption sits right above its chips.
    host.style.setProperty('--pot-y', `${((1 - at(0, 1.4, -6.9).y) / 2) * h}px`);
    wake();
  }
  const watcher = new ResizeObserver(fit);
  watcher.observe(host);
  fit();

  function destroy() {
    watcher.disconnect();
    cancelAnimationFrame(frame);
    frame = -1;
    materials.forEach((m) => Object.values(m).forEach((x) => { x.map.dispose(); x.dispose(); }));
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }

  return { layout, play, tidy, destroy };
}

PN.createChipScene = createChipScene;

})(window.PN = window.PN || {});
