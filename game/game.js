'use strict';
/* Chili Circuit — an original top-down kart racer.
   Race 7 rival karts over 3 laps of a chili-pepper circuit.
   Drive: arrows / WASD. Item: Space. Pause: P. Restart: R. Mute: M.
   Item boxes hand out a chili boost or a soap-bubble slick to drop. */

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

/* ---------- track: closed Catmull-Rom loop ---------- */
const CTRL = [
  [0, -620], [520, -660], [900, -430], [820, -60], [1080, 260], [820, 560],
  [330, 470], [60, 700], [-420, 640], [-760, 330], [-560, -40], [-880, -360], [-460, -560],
];
const ROAD = 190;
const center = [];
for (let i = 0; i < CTRL.length; i++) {
  const p0 = CTRL[(i + CTRL.length - 1) % CTRL.length], p1 = CTRL[i];
  const p2 = CTRL[(i + 1) % CTRL.length], p3 = CTRL[(i + 2) % CTRL.length];
  for (let s = 0; s < 24; s++) {
    const t = s / 24, t2 = t * t, t3 = t2 * t;
    center.push([
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ]);
  }
}
const N = center.length;
function tangent(i) {
  const a = center[(i + N - 1) % N], b = center[(i + 1) % N];
  const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
  return [dx / m, dy / m];
}
function nearestIdx(x, y, hint) {
  let best = hint, bd = 1e18;
  for (let k = -40; k <= 40; k++) {
    const i = (hint + k + N) % N;
    const dx = center[i][0] - x, dy = center[i][1] - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/* ---------- racers ---------- */
const NAMES = ['You', 'Pepper', 'Noodle', 'Biscuit', 'Mango', 'Pickle', 'Tofu', 'Waffle'];
const COLORS = ['#e23b3b', '#3b7de2', '#f2a03d', '#7d4fd0', '#2fae72', '#e25fa2', '#d8c93a', '#4fc3d0'];
const LAPS = 3;
let karts = [], boxes = [], slicks = [], state = 'count', countT = 3.6, raceT = 0, muted = false;
const keys = {};

function makeKart(i) {
  const slot = i === 0 ? 7 : i - 1; // player starts last: a finish to earn
  const row = Math.floor(slot / 2), lane = slot % 2 ? 46 : -46;
  const idx = (N - 14 - row * 7 + N) % N;
  const [tx, ty] = tangent(idx);
  return {
    i, name: NAMES[i], color: COLORS[i],
    x: center[idx][0] - ty * lane, y: center[idx][1] + tx * lane,
    ang: Math.atan2(ty, tx), vx: 0, vy: 0, idx, prog: idx - N,
    lap: 1, item: null, boost: 0, spin: 0, finished: 0,
    skill: 0.86 + (i % 5) * 0.035, lane: (i % 3 - 1) * 42,
  };
}
function reset() {
  karts = NAMES.map((_, i) => makeKart(i));
  boxes = [];
  for (let s = 0; s < 8; s++) {
    const idx = Math.floor(N * (s + 0.62) / 8) % N;
    boxes.push({ idx, x: center[idx][0], y: center[idx][1], taken: 0 });
  }
  slicks = []; state = 'count'; countT = 3.6; raceT = 0;
}
const player = () => karts.find(k => k.name === 'You');
function rankOf(k) {
  return 1 + karts.filter(o => o !== k && (o.finished && !k.finished || o.prog > k.prog)).length;
}

/* ---------- sound (tiny WebAudio blips) ---------- */
let audio = null;
function beep(freq, dur, type) {
  if (muted || shot) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.06, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* no audio, no problem */ }
}

/* ---------- simulation ---------- */
function stepKart(k, dt, input) {
  const [tx, ty] = tangent(k.idx);
  const offRoad = Math.hypot(k.x - center[k.idx][0], k.y - center[k.idx][1]) > ROAD / 2;
  let maxSpeed = (k.name === 'You' ? 470 : 470 * k.skill) * (offRoad ? 0.45 : 1);
  if (k.boost > 0) { maxSpeed += 260; k.boost -= dt; }
  if (k.spin > 0) { k.spin -= dt; k.ang += dt * 9; input = { gas: 0, steer: 0 }; }
  const fx = Math.cos(k.ang), fy = Math.sin(k.ang);
  const fwd = k.vx * fx + k.vy * fy;
  if (input.gas) { k.vx += fx * 620 * dt; k.vy += fy * 620 * dt; }
  if (input.brake) { k.vx -= fx * 520 * dt; k.vy -= fy * 520 * dt; }
  k.ang += input.steer * dt * 2.5 * Math.min(1, Math.abs(fwd) / 190) * (fwd < 0 ? -1 : 1);
  // grip: kill sideways slide, keep a little drift
  const sx = -fy, sy = fx, side = k.vx * sx + k.vy * sy;
  k.vx -= sx * side * Math.min(1, dt * 7); k.vy -= sy * side * Math.min(1, dt * 7);
  const sp = Math.hypot(k.vx, k.vy);
  if (sp > maxSpeed) { k.vx *= maxSpeed / sp; k.vy *= maxSpeed / sp; }
  k.vx *= (1 - dt * 0.35); k.vy *= (1 - dt * 0.35);
  k.x += k.vx * dt; k.y += k.vy * dt;
  const prev = k.idx;
  k.idx = nearestIdx(k.x, k.y, k.idx);
  let d = k.idx - prev; if (d > N / 2) d -= N; if (d < -N / 2) d += N;
  k.prog += d;
  k.lap = Math.min(LAPS, Math.max(1, Math.floor(k.prog / N) + 1));
  if (!k.finished && k.prog >= LAPS * N) { k.finished = raceT; if (k.name === 'You') { state = 'finish'; beep(880, 0.5, 'triangle'); } }
  // item boxes
  for (const b of boxes) {
    if (b.taken <= 0 && Math.hypot(k.x - b.x, k.y - b.y) < 44 && !k.item) {
      k.item = Math.random() < 0.55 ? 'chili' : 'bubble';
      b.taken = 6;
      if (k.name === 'You') beep(990, 0.12, 'triangle');
    }
  }
  for (const s of slicks) {
    if (!s.spent && s.owner !== k && s.age > 0.4 && Math.hypot(k.x - s.x, k.y - s.y) < 34 && k.spin <= 0) {
      k.spin = 0.9; k.vx *= 0.3; k.vy *= 0.3; s.spent = true; // slick is spent on its victim
      if (k.name === 'You') beep(180, 0.3, 'sawtooth');
    }
  }
}
function aiInput(k) {
  const ahead = center[(k.idx + 26) % N];
  const [tx, ty] = tangent((k.idx + 26) % N);
  const gx = ahead[0] - ty * k.lane, gy = ahead[1] + tx * k.lane;
  let want = Math.atan2(gy - k.y, gx - k.x) - k.ang;
  while (want > Math.PI) want -= 2 * Math.PI;
  while (want < -Math.PI) want += 2 * Math.PI;
  if (k.item && Math.random() < 0.008) useItem(k);
  return { gas: Math.abs(want) < 1.9 ? 1 : 0, brake: Math.abs(want) > 2.2 ? 1 : 0, steer: Math.max(-1, Math.min(1, want * 2.2)) };
}
function useItem(k) {
  if (!k.item) return;
  if (k.item === 'chili') { k.boost = 1.6; if (k.name === 'You') beep(660, 0.2, 'triangle'); }
  else slicks.push({ x: k.x - Math.cos(k.ang) * 46, y: k.y - Math.sin(k.ang) * 46, owner: k, age: 0 });
  k.item = null;
}
function step(dt) {
  if (state === 'count') { countT -= dt; if (countT <= 0) { state = 'race'; beep(880, 0.3); } return; }
  if (state !== 'race') return;
  raceT += dt;
  for (const b of boxes) if (b.taken > 0) b.taken -= dt;
  for (const s of slicks) s.age += dt;
  slicks = slicks.filter(s => s.age < 25 && !s.spent);
  for (const k of karts) {
    if (k.name === 'You') {
      stepKart(k, dt, {
        gas: keys.ArrowUp || keys.KeyW ? 1 : 0,
        brake: keys.ArrowDown || keys.KeyS ? 1 : 0,
        steer: (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0),
      });
    } else stepKart(k, dt, aiInput(k));
  }
  // gentle kart-to-kart bumps
  for (let a = 0; a < karts.length; a++) for (let b = a + 1; b < karts.length; b++) {
    const A = karts[a], B = karts[b], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 52) {
      const push = (52 - d) / 2, ux = dx / d, uy = dy / d;
      A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push;
    }
  }
}

/* ---------- drawing ---------- */
function poly(pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function circle(x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}
function text(str, x, y, size, color, align) {
  ctx.font = 'bold ' + size + 'px sans-serif';
  ctx.textAlign = align || 'center'; ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
const TREES = [];
for (let i = 0; i < 90; i++) {
  const a = i * 2.39996, r = 260 + (i * 137) % 1050;
  const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.72;
  if (center.every(c => Math.hypot(c[0] - x, c[1] - y) > ROAD / 2 + 60)) TREES.push([x, y, 20 + (i % 4) * 7]);
}
function drawWorld(camX, camY) {
  ctx.fillStyle = '#3e8f4f'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2 - camX, H / 2 - camY);
  for (const [x, y, r] of TREES) { circle(x + 6, y + 8, r, '#2c6b3a'); circle(x, y, r, '#357a43'); circle(x - r * 0.3, y - r * 0.3, r * 0.55, '#43a055'); }
  // road: kerb, asphalt, dashes
  for (const [wdt, col] of [[ROAD + 26, '#e8e4da'], [ROAD + 14, '#c23b3b'], [ROAD, '#4a4a52']]) {
    ctx.beginPath();
    center.forEach((c, i) => i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]));
    ctx.closePath(); ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.lineJoin = 'round'; ctx.stroke();
  }
  ctx.strokeStyle = '#f5f2e8'; ctx.lineWidth = 6; ctx.setLineDash([34, 40]);
  ctx.beginPath();
  center.forEach((c, i) => i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]));
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  // start/finish checkers
  const [sx, sy] = center[0], [tx, ty] = tangent(0);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 2; c++) {
    const off = -ROAD / 2 + (r + 0.5) * ROAD / 8, along = (c - 0.5) * 22;
    ctx.save();
    ctx.translate(sx - ty * off + tx * along, sy + tx * off + ty * along);
    ctx.rotate(Math.atan2(ty, tx));
    ctx.fillStyle = (r + c) % 2 ? '#222' : '#fff';
    ctx.fillRect(-11, -ROAD / 16, 22, ROAD / 8);
    ctx.restore();
  }
  // item boxes
  for (const b of boxes) {
    if (b.taken > 0) continue;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(raceT * 2 + b.idx);
    ctx.fillStyle = '#ffd23d'; ctx.fillRect(-21, -21, 42, 42);
    ctx.fillStyle = '#e23b3b'; ctx.fillRect(-21, -7, 42, 14); ctx.fillRect(-7, -21, 14, 42);
    ctx.restore();
    text('?', b.x, b.y + 11, 30, '#fff');
  }
  for (const s of slicks) {
    if (s.spent) continue;
    circle(s.x, s.y, 26, 'rgba(170,220,255,0.75)');
    circle(s.x - 8, s.y - 8, 9, 'rgba(255,255,255,0.9)');
  }
  for (const k of karts) drawKart(k);
  ctx.restore();
}
function drawKart(k) {
  ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.ang);
  if (k.boost > 0) poly([[-30, -12], [-78 - Math.random() * 26, 0], [-30, 12]], '#ff8c2e');
  ctx.fillStyle = '#222';
  for (const [wx, wy] of [[18, -24], [18, 24], [-20, -25], [-20, 25]]) ctx.fillRect(wx - 11, wy - 8, 22, 16);
  poly([[34, 0], [16, -19], [-28, -19], [-34, 0], [-28, 19], [16, 19]], k.color);
  poly([[30, 0], [12, -12], [-6, -12], [-6, 12], [12, 12]], '#f5f2e8');
  circle(-14, 0, 13, '#f2c48d');                       // driver helmet
  poly([[-27, -13], [-27, 13], [-14, 0]], k.color);
  ctx.fillStyle = '#222'; ctx.fillRect(-40, -22, 9, 44); // spoiler
  ctx.restore();
  text(k.name, k.x, k.y - 44, 19, k.name === 'You' ? '#ffe45e' : '#ffffff');
}
function drawHUD() {
  const p = player();
  ctx.fillStyle = 'rgba(20,26,20,0.72)'; ctx.fillRect(18, 18, 300, 104);
  text('LAP ' + p.lap + '/' + LAPS, 42, 66, 38, '#fff', 'left');
  text('POS ' + rankOf(p) + '/8', 42, 106, 30, '#ffe45e', 'left');
  const mm = Math.floor(raceT / 60), ss = (raceT % 60).toFixed(1).padStart(4, '0');
  text(mm + ':' + ss, W - 36, 62, 36, '#fff', 'right');
  text(Math.round(Math.hypot(p.vx, p.vy) * 0.22) + ' km/h', W - 36, 102, 26, '#cfe8d4', 'right');
  // item slot
  ctx.fillStyle = 'rgba(20,26,20,0.72)'; ctx.fillRect(W / 2 - 52, H - 118, 104, 92);
  if (p.item === 'chili') { text('🌶', W / 2, H - 58, 52, '#fff'); text('SPACE: boost', W / 2, H - 34, 17, '#ffe45e'); }
  else if (p.item === 'bubble') { text('🫧', W / 2, H - 58, 52, '#fff'); text('SPACE: drop', W / 2, H - 34, 17, '#ffe45e'); }
  else text('item: —', W / 2, H - 66, 20, '#9db8a4');
  // minimap
  const mx = W - 252, my = H - 252, sc = 0.105;
  ctx.fillStyle = 'rgba(20,26,20,0.55)'; ctx.fillRect(mx - 14, my - 14, 252, 252);
  ctx.beginPath();
  center.forEach((c, i) => i ? ctx.lineTo(mx + 112 + c[0] * sc, my + 112 + c[1] * sc) : ctx.moveTo(mx + 112 + c[0] * sc, my + 112 + c[1] * sc));
  ctx.closePath(); ctx.strokeStyle = '#e8e4da'; ctx.lineWidth = 7; ctx.stroke();
  for (const k of karts) circle(mx + 112 + k.x * sc, my + 112 + k.y * sc, k.name === 'You' ? 7 : 5, k.color);
}
function draw() {
  const p = player();
  drawWorld(p.x, p.y);
  drawHUD();
  if (state === 'count') {
    text('CHILI CIRCUIT', W / 2, 150, 74, '#ffe45e');
    text('3 laps · 8 karts · chili boosts and bubble slicks', W / 2, 196, 27, '#ffffff');
    text(countT > 0.6 ? String(Math.ceil(countT - 0.6)) : 'GO!', W / 2, 330, 120, '#ffffff');
    text('Arrows / WASD drive · Space uses item', W / 2, H - 36, 24, '#ffffff');
  }
  if (state === 'finish') {
    ctx.fillStyle = 'rgba(16,22,16,0.78)'; ctx.fillRect(W / 2 - 330, 130, 660, 430);
    const place = rankOf(p);
    text(place === 1 ? '🏆 YOU WIN!' : 'Finished ' + place + ' of 8', W / 2, 225, 62, '#ffe45e');
    const order = [...karts].sort((a, b) => (b.finished ? 1 : 0) - (a.finished ? 1 : 0) || b.prog - a.prog);
    order.forEach((k, i) => text((i + 1) + '.  ' + k.name, W / 2 - 150, 292 + i * 34, 27, k.name === 'You' ? '#ffe45e' : '#ffffff', 'left'));
    text('Press R to race again', W / 2, 292 + 8 * 34 + 8, 24, '#cfe8d4');
  }
  if (state === 'pause') text('PAUSED — P to resume', W / 2, H / 2, 54, '#ffffff');
}

/* ---------- input / loop ---------- */
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space') { useItem(player()); e.preventDefault(); }
  if (e.code === 'KeyR') reset();
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'KeyP' && (state === 'race' || state === 'pause')) state = state === 'race' ? 'pause' : 'race';
});
addEventListener('keyup', e => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', () => { if (state === 'finish') reset(); else useItem(player()); });

reset();
if (shot) {
  // deterministic scenes for screenshots: drive the sim with AI for everyone
  state = 'race';
  const seconds = shot === 'start' ? 0 : shot === 'play' ? 14 : shot === 'item' ? 26 : 46;
  if (shot === 'start') { state = 'count'; countT = 2.6; }
  for (let t = 0; t < seconds; t += 1 / 60) {
    raceT += 1 / 60;
    for (const b of boxes) if (b.taken > 0) b.taken -= 1 / 60;
    for (const s of slicks) s.age += 1 / 60;
    for (const k of karts) stepKart(k, 1 / 60, aiInput(k));
  }
  if (shot === 'item') { player().item = 'chili'; player().boost = 1.2; }
  if (shot === 'finish') { state = 'finish'; if (!player().finished) player().finished = raceT; }
  draw();
} else {
  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt); draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
