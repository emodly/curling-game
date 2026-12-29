'use strict';
/* Curling Clash — an original browser curling game.
   Pure static site: no build step, no external assets.
   Physics: friction, late curl, elastic stone collisions, sweeping. */

const W = 440, H = 780;                 // logical sheet size (CSS pixels)
const CX = W / 2;                       // centre line x
const HOUSE_Y = 168;                    // button (centre of the house)
const HOUSE_R = 86;                     // outer ring radius
const STONE_R = 15;
const HACK_Y = 692;                     // throwing position
const HOG_Y = 478;                      // hog line
const BACK_Y = HOUSE_Y - HOUSE_R - 26;  // back line: stones fully past it are out
const SHEET_L = 26, SHEET_R = W - 26;   // side lines
const STONES_PER_TEAM = 4;
const FRICTION = 92;                    // px/s^2 deceleration on clean ice
const SWEEP_FRICTION = 0.42;            // friction multiplier while sweeping
const MIN_SPEED = 150, MAX_SPEED = 640;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const els = {
  status: document.getElementById('statusLine'),
  scoreYou: document.getElementById('scoreYou'),
  scoreAi: document.getElementById('scoreAi'),
  stonesYou: document.getElementById('stonesYou'),
  stonesAi: document.getElementById('stonesAi'),
  endLabel: document.getElementById('endLabel'),
  hammerLabel: document.getElementById('hammerLabel'),
  powerWrap: document.getElementById('powerWrap'),
  powerFill: document.getElementById('powerFill'),
  banner: document.getElementById('banner'),
  bannerTitle: document.getElementById('bannerTitle'),
  bannerText: document.getElementById('bannerText'),
  bannerBtn: document.getElementById('bannerBtn'),
  toast: document.getElementById('toast'),
  sweepBtn: document.getElementById('sweepBtn'),
  spinControl: document.getElementById('spinControl'),
  endsSelect: document.getElementById('endsSelect'),
  difficultySelect: document.getElementById('difficultySelect'),
  soundBtn: document.getElementById('soundBtn'),
  newGameBtn: document.getElementById('newGameBtn'),
  helpBtn: document.getElementById('helpBtn'),
  helpOverlay: document.getElementById('helpOverlay'),
  helpClose: document.getElementById('helpClose'),
};

/* ---------------- state ---------------- */
const G = {
  stones: [],            // stones in play {x,y,vx,vy,team,spin,angle,out,trail[]}
  current: null,         // stone being aimed / sliding
  phase: 'aim',          // aim | sliding | aiAim | endOver | gameOver
  turn: 'you',           // whose throw
  hammer: 'you',         // team with last stone this end
  thrown: { you: 0, ai: 0 },
  score: { you: 0, ai: 0 },
  end: 1,
  totalEnds: 3,
  spin: 1,               // chosen curl: -1 left, 0 straight, 1 right
  aim: null,             // {angle, power01} while dragging / keyboard aiming
  dragStart: null,
  sweeping: 0,           // 0..1 sweep intensity
  sweepHeld: false,
  particles: [],
  shake: 0,
  aiTimer: 0,
  aiPlan: null,
  message: '',
  soundOn: true,
  time: 0,
  lastThrowSpeed: 0,
};

function other(team) { return team === 'you' ? 'ai' : 'you'; }
function teamName(team) { return team === 'you' ? 'You' : 'AI'; }

/* ---------------- audio (all synthesized) ---------------- */
const AudioFX = (() => {
  let ac = null, master = null, slideGain = null, slideFilter = null;
  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    // looping filtered noise = stone sliding on ice
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    slideFilter = ac.createBiquadFilter(); slideFilter.type = 'bandpass';
    slideFilter.frequency.value = 900; slideFilter.Q.value = 0.7;
    slideGain = ac.createGain(); slideGain.gain.value = 0;
    src.connect(slideFilter).connect(slideGain).connect(master);
    src.start();
    return true;
  }
  function noiseBurst(dur, freq, gainVal, type) {
    if (!G.soundOn || !ensure()) return;
    const len = Math.max(1, (ac.sampleRate * dur) | 0);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq;
    const g = ac.createGain(); g.gain.value = gainVal;
    src.connect(f).connect(g).connect(master); src.start();
  }
  function tone(freq, dur, gainVal, delay, type) {
    if (!G.soundOn || !ensure()) return;
    const t0 = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator(); osc.type = type || 'sine'; osc.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gainVal, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master); osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  return {
    unlock() { if (G.soundOn) ensure(); },
    setSlide(speed01, sweeping) {
      if (!ac || !slideGain) return;
      const target = G.soundOn ? Math.min(0.20, speed01 * 0.22) : 0;
      slideGain.gain.setTargetAtTime(target, ac.currentTime, 0.08);
      slideFilter.frequency.setTargetAtTime(650 + speed01 * 900 + (sweeping ? 500 : 0), ac.currentTime, 0.1);
    },
    throwStone() { noiseBurst(0.35, 500, 0.18, 'lowpass'); },
    collide(strength) {
      const s = Math.min(1, strength);
      noiseBurst(0.07, 2400, 0.10 + s * 0.30, 'highpass');
      tone(190 + s * 120, 0.12, 0.10 + s * 0.16, 0, 'triangle');
    },
    sweep() { noiseBurst(0.16, 3200, 0.05, 'highpass'); },
    score(good) {
      const notes = good ? [523, 659, 784, 1047] : [392, 330, 262];
      notes.forEach((n, i) => tone(n, 0.35, 0.14, i * 0.11, 'triangle'));
    },
    click() { tone(880, 0.06, 0.06, 0, 'sine'); },
  };
})();

/* ---------------- physics ---------------- */
function makeStone(team) {
  return {
    x: CX, y: HACK_Y, vx: 0, vy: 0, team,
    spin: team === 'you' ? G.spin : 1,
    angle: 0, out: false, trail: [], born: G.time,
  };
}

function speedOf(s) { return Math.hypot(s.vx, s.vy); }

/* Advance one stone. Returns true while it is still moving. */
function stepStone(s, dt, sweeping) {
  const sp = speedOf(s);
  if (sp <= 0) return false;
  const ux = s.vx / sp, uy = s.vy / sp;
  // Curl: lateral acceleration grows as the stone slows (real curl behaviour).
  const curliness = Math.max(0, 1 - sp / 420);
  const lat = s.spin * 30 * curliness * (sweeping ? 0.45 : 1);
  s.vx += -uy * lat * dt;
  s.vy += ux * lat * dt;
  // Friction
  const fric = FRICTION * (sweeping ? SWEEP_FRICTION : 1);
  const nsp = Math.max(0, speedOf(s) - fric * dt);
  if (nsp <= 3.5) { s.vx = 0; s.vy = 0; return false; }
  const k = nsp / speedOf(s);
  s.vx *= k; s.vy *= k;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.angle += s.spin * dt * (0.6 + sp / 260);
  return true;
}

function collideStones() {
  const list = G.stones.filter(s => !s.out);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      const minDist = STONE_R * 2;
      if (dist === 0) { dx = 0.01; dy = 0; dist = 0.01; }
      if (dist >= minDist) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (minDist - dist) / 2 + 0.1;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      // Equal-mass elastic collision along the normal, slight energy loss.
      const van = a.vx * nx + a.vy * ny;
      const vbn = b.vx * nx + b.vy * ny;
      const rel = van - vbn;
      if (rel <= 0) continue;
      const rest = 0.94;
      const impulse = rel * (1 + rest) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A touch of spin transfer keeps hits lively.
      b.spin = clamp(b.spin + a.spin * 0.25, -1.4, 1.4);
      AudioFX.collide(rel / 320);
      spawnImpact((a.x + b.x) / 2, (a.y + b.y) / 2, rel);
      if (rel > 190) G.shake = Math.min(5, rel / 70);
    }
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function checkOutOfPlay(s) {
  if (s.x < SHEET_L - STONE_R * 0.4 || s.x > SHEET_R + STONE_R * 0.4) s.out = true;
  if (s.y < BACK_Y) s.out = true;
  if (s.y > H + STONE_R) s.out = true;
}

/* Simulate a throw for the dotted preview (ignores other stones). */
function previewPath(angle, power01, spin) {
  const speed = MIN_SPEED + power01 * (MAX_SPEED - MIN_SPEED);
  const ghost = {
    x: CX, y: HACK_Y,
    vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed,
    spin, angle: 0,
  };
  const pts = [];
  for (let i = 0; i < 260; i++) {
    if (!stepStone(ghost, 1 / 60, false)) break;
    if (i % 5 === 0) pts.push({ x: ghost.x, y: ghost.y });
    if (ghost.y < BACK_Y - 10 || ghost.x < SHEET_L - 20 || ghost.x > SHEET_R + 20) break;
  }
  pts.push({ x: ghost.x, y: ghost.y, end: true });
  return pts;
}

/* Speed needed to stop near a target distance, given friction. */
function speedForDistance(dist, sweepBoost) {
  return Math.sqrt(2 * FRICTION * dist) * (sweepBoost || 1);
}

/* ---------------- scoring ---------------- */
function distToButton(s) { return Math.hypot(s.x - CX, s.y - HOUSE_Y); }

function currentScore() {
  const live = G.stones.filter(s => !s.out && distToButton(s) <= HOUSE_R + STONE_R);
  if (!live.length) return { team: null, points: 0, counting: [] };
  const sorted = live.slice().sort((a, b) => distToButton(a) - distToButton(b));
  const best = sorted[0];
  const oppBest = sorted.find(s => s.team !== best.team);
  const limit = oppBest ? distToButton(oppBest) : Infinity;
  const counting = sorted.filter(s => s.team === best.team && distToButton(s) < limit);
  return { team: best.team, points: counting.length, counting };
}

/* ---------------- game flow ---------------- */
function setStatus(text) { els.status.textContent = text; }

let toastTimer = 0;
function toast(text) {
  els.toast.textContent = text;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2100);
}

function updateHUD() {
  els.scoreYou.textContent = G.score.you;
  els.scoreAi.textContent = G.score.ai;
  els.endLabel.textContent = `End ${G.end} / ${G.totalEnds}`;
  els.hammerLabel.textContent = `Hammer: ${teamName(G.hammer)}`;
  const dots = (team, cls) => {
    let html = '';
    for (let i = 0; i < STONES_PER_TEAM; i++) {
      html += `<i class="${i < STONES_PER_TEAM - G.thrown[team] ? cls : ''}"></i>`;
    }
    return html;
  };
  els.stonesYou.innerHTML = dots('you', 'on-red');
  els.stonesAi.innerHTML = dots('ai', 'on-yellow');
  els.sweepBtn.disabled = G.phase !== 'sliding';
}

function newGame() {
  G.score = { you: 0, ai: 0 };
  G.end = 1;
  G.hammer = 'you';
  G.totalEnds = parseInt(els.endsSelect.value, 10) || 3;
  els.banner.classList.add('hidden');
  startEnd();
  toast('New game — good curling!');
}

function startEnd() {
  G.stones = [];
  G.thrown = { you: 0, ai: 0 };
  G.particles = [];
  els.banner.classList.add('hidden');
  // Team without hammer throws first.
  G.turn = other(G.hammer);
  beginTurn();
}

function beginTurn() {
  G.sweeping = 0; G.sweepHeld = false;
  G.aim = null; G.dragStart = null;
  if (G.thrown.you >= STONES_PER_TEAM && G.thrown.ai >= STONES_PER_TEAM) {
    finishEnd();
    return;
  }
  G.current = makeStone(G.turn);
  if (G.turn === 'you') {
    G.phase = 'aim';
    setStatus(`End ${G.end} · Your throw (${G.thrown.you + 1}/${STONES_PER_TEAM}) — drag from the stone and release`);
  } else {
    G.phase = 'aiAim';
    G.aiTimer = 0.85;
    G.aiPlan = planAiThrow();
    setStatus(`End ${G.end} · AI is lining up its throw…`);
  }
  updateHUD();
}

function launchCurrent(angle, power01, spin) {
  const s = G.current;
  const speed = MIN_SPEED + power01 * (MAX_SPEED - MIN_SPEED);
  s.vx = Math.sin(angle) * speed;
  s.vy = -Math.cos(angle) * speed;
  s.spin = spin;
  s.trail = [];
  G.lastThrowSpeed = speed;
  G.stones.push(s);
  G.thrown[s.team]++;
  G.phase = 'sliding';
  G.aim = null;
  els.powerWrap.classList.remove('show');
  AudioFX.throwStone();
  setStatus(s.team === 'you'
    ? 'Stone away! Sweep to carry it farther 🧹'
    : 'AI stone away — watch the curl…');
  updateHUD();
}

function finishThrow() {
  if (G.phase !== 'sliding') return;
  G.phase = 'settling'; // guard: frame loop must not re-enter while we wait
  AudioFX.setSlide(0, false);
  G.stones.forEach(checkOutOfPlay);
  const live = currentScore();
  if (live.team) {
    setStatus(live.team === 'you'
      ? `You are sitting ${live.points} — nice position!`
      : `AI is sitting ${live.points}. Take it out or draw closer.`);
  }
  G.current = null;
  G.turn = other(G.turn);
  // If one side is out of stones, the other keeps throwing.
  if (G.thrown[G.turn] >= STONES_PER_TEAM) G.turn = other(G.turn);
  setTimeout(beginTurn, 420);
}

function finishEnd() {
  if (G.phase === 'endOver' || G.phase === 'gameOver') return;
  const result = currentScore();
  G.phase = 'endOver';
  let title, text;
  if (result.team) {
    G.score[result.team] += result.points;
    title = result.team === 'you' ? `You score ${result.points}! 🎉` : `AI scores ${result.points}`;
    text = `End ${G.end}: ${teamName(result.team)} take${result.team === 'you' ? '' : 's'} ${result.points} point${result.points > 1 ? 's' : ''}. ` +
      `Score — You ${G.score.you} : ${G.score.ai} AI.`;
    G.hammer = other(result.team);
    AudioFX.score(result.team === 'you');
  } else {
    title = 'Blank end';
    text = `Nobody scores in end ${G.end}. Score — You ${G.score.you} : ${G.score.ai} AI. Hammer stays with ${teamName(G.hammer)}.`;
    AudioFX.score(false);
  }
  updateHUD();
  if (G.end >= G.totalEnds) {
    G.phase = 'gameOver';
    const winner = G.score.you === G.score.ai ? null : (G.score.you > G.score.ai ? 'you' : 'ai');
    els.bannerTitle.textContent = winner === null ? "It's a draw! 🤝"
      : winner === 'you' ? 'You win the match! 🏆' : 'AI wins the match';
    els.bannerText.textContent = `${text} Final score — You ${G.score.you} : ${G.score.ai} AI.`;
    els.bannerBtn.textContent = 'Play again';
    setStatus('Match over — thanks for playing!');
    if (winner === 'you') confetti();
  } else {
    els.bannerTitle.textContent = title;
    els.bannerText.textContent = text;
    els.bannerBtn.textContent = `Start end ${G.end + 1}`;
    setStatus(title);
  }
  els.banner.classList.remove('hidden');
}

/* ---------------- AI ---------------- */
function planAiThrow() {
  const diff = els.difficultySelect.value;
  const err = diff === 'easy' ? 0.055 : diff === 'hard' ? 0.012 : 0.028;
  const powerErr = diff === 'easy' ? 0.10 : diff === 'hard' ? 0.025 : 0.055;
  const live = currentScore();
  const myBest = G.stones.filter(s => !s.out && s.team === 'ai')
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  const oppBest = G.stones.filter(s => !s.out && s.team === 'you')
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  const stonesLeft = STONES_PER_TEAM - G.thrown.ai;

  let targetX = CX + (Math.random() * 36 - 18);
  let targetY = HOUSE_Y + (Math.random() * 30 - 6);
  let takeout = false;

  // Take out the player's counting stone when it hurts, especially late.
  if (oppBest && distToButton(oppBest) < HOUSE_R && live.team === 'you' &&
      (live.points >= 2 || stonesLeft <= 2 || Math.random() < 0.55)) {
    takeout = true;
    targetX = oppBest.x; targetY = oppBest.y;
  } else if (myBest && distToButton(myBest) < 34 && Math.random() < 0.6) {
    // Guard a good stone: stop in front of the house.
    targetX = myBest.x + (Math.random() * 16 - 8);
    targetY = HOUSE_Y + HOUSE_R + 34;
  }

  const spin = targetX >= CX ? -1 : 1; // curl back toward the middle
  const dist = Math.hypot(targetX - CX, HACK_Y - targetY);
  // Aim off-line to allow for curl; takeouts need extra weight.
  const curlOffset = takeout ? 14 : 30;
  const aimX = targetX - spin * curlOffset;
  let angle = Math.atan2(aimX - CX, HACK_Y - targetY);
  let speed = speedForDistance(dist) * (takeout ? 1.38 : 1.0);
  angle += (Math.random() * 2 - 1) * err;
  speed *= 1 + (Math.random() * 2 - 1) * powerErr;
  const power01 = clamp((speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0.05, 1);
  return { angle, power01, spin, takeout };
}

/* ---------------- particles ---------------- */
function spawnImpact(x, y, strength) {
  const n = Math.min(16, 4 + (strength / 22) | 0);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 30 + Math.random() * 90;
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20,
      life: 0.45 + Math.random() * 0.3, age: 0, size: 1.5 + Math.random() * 2.5,
      color: 'rgba(255,255,255,', gravity: 160,
    });
  }
}
function spawnSweep(x, y) {
  for (let i = 0; i < 3; i++) {
    G.particles.push({
      x: x + (Math.random() * 44 - 22), y: y - 18 - Math.random() * 16,
      vx: (Math.random() * 2 - 1) * 60, vy: -30 - Math.random() * 50,
      life: 0.35, age: 0, size: 1.2 + Math.random() * 2,
      color: 'rgba(190,225,255,', gravity: 60,
    });
  }
}
function confetti() {
  const colors = ['rgba(215,38,61,', 'rgba(244,180,0,', 'rgba(47,157,244,', 'rgba(47,191,113,'];
  for (let i = 0; i < 130; i++) {
    G.particles.push({
      x: Math.random() * W, y: -10 - Math.random() * 160,
      vx: (Math.random() * 2 - 1) * 40, vy: 60 + Math.random() * 110,
      life: 2.4 + Math.random(), age: 0, size: 2.5 + Math.random() * 3.5,
      color: colors[i % colors.length], gravity: 26,
    });
  }
}
function stepParticles(dt) {
  for (const p of G.particles) {
    p.age += dt;
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  G.particles = G.particles.filter(p => p.age < p.life);
}

/* ---------------- rendering ---------------- */
let iceLayer = null;
function buildIce() {
  iceLayer = document.createElement('canvas');
  iceLayer.width = W * 2; iceLayer.height = H * 2;
  const c = iceLayer.getContext('2d');
  c.scale(2, 2);
  // Base ice with a soft vertical sheen
  const grad = c.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#eef7fe');
  grad.addColorStop(0.45, '#d9edfb');
  grad.addColorStop(1, '#c4e2f6');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  // Surround / boards
  c.fillStyle = '#9fc6e8';
  c.fillRect(0, 0, SHEET_L - 8, H);
  c.fillRect(SHEET_R + 8, 0, W - SHEET_R - 8, H);
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.fillRect(SHEET_L - 8, 0, 3, H);
  c.fillRect(SHEET_R + 5, 0, 3, H);
  // Pebble texture (deterministic pseudo-random)
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 5200; i++) {
    const x = SHEET_L + rnd() * (SHEET_R - SHEET_L);
    const y = rnd() * H;
    c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.5)' : 'rgba(140,185,225,.35)';
    c.beginPath(); c.arc(x, y, 0.7 + rnd() * 1.1, 0, Math.PI * 2); c.fill();
  }
  // Faint skate / broom streaks
  c.strokeStyle = 'rgba(255,255,255,.20)';
  for (let i = 0; i < 26; i++) {
    c.lineWidth = 1 + rnd() * 2;
    c.beginPath();
    const x = SHEET_L + 20 + rnd() * (SHEET_R - SHEET_L - 40);
    c.moveTo(x, rnd() * H * 0.5);
    c.bezierCurveTo(x + 14 - rnd() * 28, H * 0.4, x + 14 - rnd() * 28, H * 0.7, x, H * (0.75 + rnd() * 0.25));
    c.stroke();
  }
  const line = (y, color, width) => {
    c.strokeStyle = color; c.lineWidth = width;
    c.beginPath(); c.moveTo(SHEET_L, y); c.lineTo(SHEET_R, y); c.stroke();
  };
  // House rings
  const rings = [
    [HOUSE_R, '#2f6fb4'], [HOUSE_R * 0.66, '#ffffff'],
    [HOUSE_R * 0.38, '#d7263d'], [HOUSE_R * 0.16, '#ffffff'],
  ];
  for (const [r, col] of rings) {
    c.beginPath(); c.arc(CX, HOUSE_Y, r, 0, Math.PI * 2);
    c.fillStyle = col; c.fill();
    c.strokeStyle = 'rgba(16,35,59,.18)'; c.lineWidth = 1; c.stroke();
  }
  c.beginPath(); c.arc(CX, HOUSE_Y, 4, 0, Math.PI * 2);
  c.fillStyle = '#10233b'; c.fill();
  // Lines
  line(HOUSE_Y, 'rgba(16,35,59,.45)', 2);          // tee line
  line(BACK_Y, 'rgba(215,38,61,.75)', 3);          // back line
  line(HOG_Y, 'rgba(215,38,61,.85)', 5);           // hog line
  c.strokeStyle = 'rgba(16,35,59,.35)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(CX, 30); c.lineTo(CX, H - 26); c.stroke(); // centre line
  c.strokeStyle = 'rgba(16,35,59,.5)';
  c.beginPath(); c.moveTo(SHEET_L, 30); c.lineTo(SHEET_L, H - 26); c.stroke();
  c.beginPath(); c.moveTo(SHEET_R, 30); c.lineTo(SHEET_R, H - 26); c.stroke();
  // Hack
  c.fillStyle = '#33475e';
  roundRect(c, CX - 30, HACK_Y + 16, 60, 10, 5); c.fill();
  c.fillStyle = 'rgba(16,35,59,.55)';
  c.font = '700 11px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('HOG LINE', CX, HOG_Y - 8);
  c.fillText('THE HOUSE', CX, HOUSE_Y - HOUSE_R - 34);
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawStone(s, opts) {
  opts = opts || {};
  const { x, y } = s;
  // Trail
  if (s.trail && s.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = s.team === 'you' ? 'rgba(215,38,61,.20)' : 'rgba(244,180,0,.28)';
    ctx.lineWidth = STONE_R * 1.15; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(s.trail[0].x, s.trail[0].y);
    for (const p of s.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
  }
  // Shadow
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 6, STONE_R * 1.02, STONE_R * 0.82, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13,43,77,.30)';
  ctx.filter = 'blur(2px)';
  ctx.fill();
  ctx.restore();
  // Granite body
  const body = ctx.createRadialGradient(x - 5, y - 6, 3, x, y, STONE_R + 2);
  body.addColorStop(0, '#f2f5f8');
  body.addColorStop(0.55, '#c3cedb');
  body.addColorStop(0.85, '#7e93a9');
  body.addColorStop(1, '#5d7288');
  ctx.beginPath(); ctx.arc(x, y, STONE_R, 0, Math.PI * 2);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(16,35,59,.45)'; ctx.lineWidth = 1; ctx.stroke();
  // Running band
  ctx.beginPath(); ctx.arc(x, y, STONE_R * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(90,112,135,.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Coloured top + handle (rotates with spin)
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.angle || 0);
  const top = ctx.createRadialGradient(-3, -4, 2, 0, 0, STONE_R * 0.72);
  if (s.team === 'you') { top.addColorStop(0, '#ff8b98'); top.addColorStop(1, '#c21730'); }
  else { top.addColorStop(0, '#ffe08a'); top.addColorStop(1, '#e09c00'); }
  ctx.beginPath(); ctx.arc(0, 0, STONE_R * 0.68, 0, Math.PI * 2);
  ctx.fillStyle = top; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.stroke();
  // Handle: two posts + grip
  ctx.fillStyle = 'rgba(30,42,58,.9)';
  roundRect(ctx, -8.5, -3.2, 4.4, 6.4, 2); ctx.fill();
  roundRect(ctx, 4.1, -3.2, 4.4, 6.4, 2); ctx.fill();
  const grip = ctx.createLinearGradient(0, -5, 0, 5);
  grip.addColorStop(0, s.team === 'you' ? '#ff6b7d' : '#ffd23f');
  grip.addColorStop(1, s.team === 'you' ? '#b3122a' : '#c98a00');
  ctx.fillStyle = grip;
  roundRect(ctx, -9.5, -4.6, 19, 7.4, 3.7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  roundRect(ctx, -8, -4.2, 16, 2.4, 1.2); ctx.fill();
  ctx.restore();
  // Counting highlight
  if (opts.counting) {
    const pulse = 0.55 + 0.35 * Math.sin(G.time * 5);
    ctx.beginPath(); ctx.arc(x, y, STONE_R + 5, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(47,191,113,${pulse})`;
    ctx.lineWidth = 3; ctx.stroke();
  }
  if (opts.active) {
    const pulse = 0.5 + 0.3 * Math.sin(G.time * 4);
    ctx.beginPath(); ctx.arc(x, y, STONE_R + 8 + Math.sin(G.time * 4) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(11,107,203,${pulse})`;
    ctx.lineWidth = 2.5; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawAim() {
  if (!G.aim || !G.current) return;
  const { angle, power01 } = G.aim;
  const spin = G.turn === 'you' ? G.spin : (G.aiPlan ? G.aiPlan.spin : 1);
  const pts = previewPath(angle, power01, spin);
  ctx.save();
  pts.forEach((p, i) => {
    if (p.end) return;
    const t = i / Math.max(1, pts.length);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.4 - t * 1.6, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(11,107,203,${0.75 - t * 0.45})`;
    ctx.fill();
  });
  const end = pts[pts.length - 1];
  if (end) {
    ctx.beginPath(); ctx.arc(end.x, end.y, STONE_R * 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(11,107,203,.8)'; ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(end.x, end.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11,107,203,.9)'; ctx.fill();
  }
  // Launch arrow
  const s = G.current;
  const len = 34 + power01 * 66;
  const ex = s.x + Math.sin(angle) * len;
  const ey = s.y - Math.cos(angle) * len;
  ctx.strokeStyle = power01 > 0.82 ? '#d7263d' : power01 > 0.55 ? '#f47b20' : '#2fbf71';
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s.x, s.y - STONE_R - 4); ctx.lineTo(ex, ey); ctx.stroke();
  const headA = Math.atan2(ey - s.y, ex - s.x);
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(ex + Math.cos(headA) * 12, ey + Math.sin(headA) * 12);
  ctx.lineTo(ex + Math.cos(headA + 2.5) * 10, ey + Math.sin(headA + 2.5) * 10);
  ctx.lineTo(ex + Math.cos(headA - 2.5) * 10, ey + Math.sin(headA - 2.5) * 10);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  els.powerWrap.classList.add('show');
  els.powerFill.style.height = `${Math.round(power01 * 100)}%`;
}

function drawSweepEffect(s) {
  if (G.sweeping <= 0.05 || !s) return;
  ctx.save();
  const sway = Math.sin(G.time * 26) * 16;
  ctx.strokeStyle = `rgba(11,107,203,${0.35 + G.sweeping * 0.4})`;
  ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(s.x + sway + i * 13, s.y - STONE_R - 26);
    ctx.lineTo(s.x - sway * 0.6 + i * 13, s.y - STONE_R - 6);
    ctx.stroke();
  }
  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🧹', s.x + sway, s.y - STONE_R - 30);
  ctx.restore();
}

function render() {
  ctx.save();
  if (G.shake > 0.1) {
    ctx.translate((Math.random() * 2 - 1) * G.shake, (Math.random() * 2 - 1) * G.shake);
  }
  if (!iceLayer) buildIce();
  ctx.drawImage(iceLayer, 0, 0, W, H);
  const counting = new Set(currentScore().counting);
  // Settled stones first, moving stone last
  const sorted = G.stones.slice().sort((a, b) => speedOf(a) - speedOf(b));
  for (const s of sorted) {
    if (s.out) continue;
    drawStone(s, { counting: counting.has(s) });
  }
  if ((G.phase === 'aim' || G.phase === 'aiAim') && G.current) {
    drawAim();
    drawStone(G.current, { active: G.phase === 'aim' });
  }
  if (G.phase === 'sliding') {
    const moving = G.stones.filter(s => speedOf(s) > 0)
      .sort((a, b) => speedOf(b) - speedOf(a))[0];
    drawSweepEffect(moving);
  }
  for (const p of G.particles) {
    const a = Math.max(0, 1 - p.age / p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = `${p.color}${a})`; ctx.fill();
  }
  ctx.restore();
}

/* ---------------- input ---------------- */
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) / rect.width * W,
    y: (evt.clientY - rect.top) / rect.height * H,
  };
}

let lastPointer = null, lastPointerTime = 0;

canvas.addEventListener('pointerdown', (evt) => {
  AudioFX.unlock();
  canvas.setPointerCapture(evt.pointerId);
  const p = canvasPos(evt);
  lastPointer = p; lastPointerTime = performance.now();
  if (G.phase === 'aim' && G.turn === 'you') {
    G.dragStart = p;
    G.aim = { angle: 0, power01: 0 };
  }
});

canvas.addEventListener('pointermove', (evt) => {
  const p = canvasPos(evt);
  const now = performance.now();
  if (lastPointer && G.phase === 'sliding') {
    const dt = Math.max(1, now - lastPointerTime) / 1000;
    const v = Math.hypot(p.x - lastPointer.x, p.y - lastPointer.y) / dt;
    if (v > 260) {
      G.sweeping = clamp(G.sweeping + v / 2600, 0, 1);
      if (Math.random() < 0.5) AudioFX.sweep();
    }
  }
  lastPointer = p; lastPointerTime = now;
  if (G.phase === 'aim' && G.dragStart) {
    const dx = p.x - G.dragStart.x;
    const dy = G.dragStart.y - p.y; // upward drag = power
    const drag = Math.hypot(dx, Math.max(0, dy));
    G.aim = {
      angle: clamp(Math.atan2(dx, Math.max(24, dy)), -0.42, 0.42),
      power01: clamp(drag / 300, 0, 1),
    };
  }
});

function endDrag() {
  if (G.phase !== 'aim' || !G.dragStart) return;
  const aim = G.aim;
  G.dragStart = null;
  if (aim && aim.power01 > 0.06) {
    launchCurrent(aim.angle, aim.power01, G.spin);
  } else {
    G.aim = null;
    els.powerWrap.classList.remove('show');
    toast('Drag upward farther to throw');
  }
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', () => {
  G.dragStart = null; G.aim = null;
  els.powerWrap.classList.remove('show');
});

/* Keyboard: aim + power + throw, hold Space to sweep */
const keys = {};
window.addEventListener('keydown', (evt) => {
  if (evt.code === 'Space') evt.preventDefault();
  keys[evt.code] = true;
  AudioFX.unlock();
  if (G.phase === 'aim' && G.turn === 'you') {
    if (!G.aim) G.aim = { angle: 0, power01: 0.45 };
    if (evt.code === 'ArrowLeft') G.aim.angle = clamp(G.aim.angle - 0.012, -0.42, 0.42);
    if (evt.code === 'ArrowRight') G.aim.angle = clamp(G.aim.angle + 0.012, -0.42, 0.42);
    if (evt.code === 'ArrowUp') G.aim.power01 = clamp(G.aim.power01 + 0.03, 0.05, 1);
    if (evt.code === 'ArrowDown') G.aim.power01 = clamp(G.aim.power01 - 0.03, 0.05, 1);
    if (evt.code === 'Enter') launchCurrent(G.aim.angle, G.aim.power01, G.spin);
  }
});
window.addEventListener('keyup', (evt) => { keys[evt.code] = false; });

/* Controls */
els.spinControl.addEventListener('click', (evt) => {
  const btn = evt.target.closest('button[data-spin]');
  if (!btn) return;
  G.spin = parseInt(btn.dataset.spin, 10);
  els.spinControl.querySelectorAll('button').forEach(b =>
    b.classList.toggle('active', b === btn));
  AudioFX.unlock(); AudioFX.click();
  if (G.current && G.turn === 'you') G.current.spin = G.spin;
});
function setSweepHeld(held) {
  G.sweepHeld = held;
  els.sweepBtn.classList.toggle('sweeping', held && G.phase === 'sliding');
}
els.sweepBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); AudioFX.unlock(); setSweepHeld(true); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev =>
  els.sweepBtn.addEventListener(ev, () => setSweepHeld(false)));
els.newGameBtn.addEventListener('click', () => { AudioFX.unlock(); AudioFX.click(); newGame(); });
els.endsSelect.addEventListener('change', newGame);
els.difficultySelect.addEventListener('change', () => toast(`AI difficulty: ${els.difficultySelect.value}`));
els.soundBtn.addEventListener('click', () => {
  G.soundOn = !G.soundOn;
  els.soundBtn.textContent = G.soundOn ? '🔊' : '🔇';
  if (!G.soundOn) AudioFX.setSlide(0, false);
  else AudioFX.unlock();
});
els.helpBtn.addEventListener('click', () => els.helpOverlay.classList.remove('hidden'));
els.helpClose.addEventListener('click', () => els.helpOverlay.classList.add('hidden'));
els.helpOverlay.addEventListener('click', (e) => {
  if (e.target === els.helpOverlay) els.helpOverlay.classList.add('hidden');
});
els.bannerBtn.addEventListener('click', () => {
  AudioFX.unlock(); AudioFX.click();
  if (G.phase === 'gameOver') { newGame(); return; }
  G.end++;
  startEnd();
});

/* ---------------- main loop ---------------- */
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (G.demoFreeze) { render(); return; } // demo scene held still for screenshots
  const dt = Math.min(0.033, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  G.time += dt;
  G.shake *= Math.pow(0.001, dt); // fast decay
  if (G.shake < 0.05) G.shake = 0;

  if (G.phase === 'aiAim') {
    G.aiTimer -= dt;
    if (G.aiPlan) {
      // Show the AI's aim line briefly so its throw reads clearly.
      const t = clamp(1 - G.aiTimer / 0.85, 0, 1);
      G.aim = { angle: G.aiPlan.angle, power01: G.aiPlan.power01 * t };
    }
    if (G.aiTimer <= 0 && G.aiPlan) {
      const plan = G.aiPlan;
      G.aiPlan = null;
      launchCurrent(plan.angle, plan.power01, plan.spin);
    }
  }

  if (G.phase === 'sliding') {
    if (G.sweepHeld || keys.Space) {
      G.sweeping = clamp(G.sweeping + dt * 3.2, 0, 1);
      if (Math.random() < dt * 7) AudioFX.sweep();
    } else {
      G.sweeping = Math.max(0, G.sweeping - dt * 1.6);
    }
    els.sweepBtn.classList.toggle('sweeping', G.sweeping > 0.25);
    const sweeping = G.sweeping > 0.25;
    // Sub-step for stable collisions at high speed.
    const steps = 3;
    let anyMoving = false;
    let fastest = 0;
    for (let i = 0; i < steps; i++) {
      for (const s of G.stones) {
        if (s.out) continue;
        if (stepStone(s, dt / steps, sweeping && s === G.current)) anyMoving = true;
      }
      collideStones();
    }
    for (const s of G.stones) {
      if (s.out) continue;
      fastest = Math.max(fastest, speedOf(s));
      if (speedOf(s) > 8) {
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 46) s.trail.shift();
      }
      checkOutOfPlay(s);
    }
    if (sweeping && G.current && speedOf(G.current) > 20) {
      spawnSweep(G.current.x, G.current.y);
    }
    AudioFX.setSlide(fastest / MAX_SPEED, sweeping);
    if (!anyMoving && fastest <= 3.5) finishThrow();
  } else {
    G.sweeping = Math.max(0, G.sweeping - dt * 2);
  }

  stepParticles(dt);
  render();
}

/* ---------------- sizing (crisp on retina) ---------------- */
function fitCanvas() {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', fitCanvas);

/* ---------------- demo scenes for screenshots / testing ---------------- */
function placeStone(team, x, y, spin) {
  const s = makeStone(team);
  s.x = x; s.y = y; s.spin = spin || 1;
  s.angle = Math.random() * 0.8 - 0.4;
  G.stones.push(s);
  return s;
}
function setupScene(name) {
  G.score = { you: 2, ai: 1 };
  G.end = 2; G.totalEnds = 3; G.hammer = 'you';
  G.thrown = { you: 2, ai: 2 };
  G.stones = [];
  placeStone('ai', CX - 26, HOUSE_Y + 14, -1);
  placeStone('you', CX + 14, HOUSE_Y - 10, 1);
  placeStone('ai', CX + 52, HOUSE_Y + 42, 1);
  placeStone('you', CX - 8, HOUSE_Y + HOUSE_R + 40, -1); // guard
  if (name === 'aim') {
    G.turn = 'you'; G.phase = 'aim';
    G.current = makeStone('you');
    G.aim = { angle: -0.045, power01: 0.62 };
    setStatus('End 2 · Your throw (3/4) — drag from the stone and release');
  } else if (name === 'action') {
    G.turn = 'you'; G.phase = 'sliding';
    const s = placeStone('you', CX + 6, 392, 1);
    s.vx = 14; s.vy = -238;
    for (let i = 0; i < 30; i++) s.trail.push({ x: CX - 4 + i * 0.35, y: 560 - i * 5.6 });
    G.current = s;
    G.thrown.you = 3;
    G.sweeping = 0.9;
    G.demoFreeze = true;
    setStatus('Stone away! Sweep to carry it farther 🧹');
  } else if (name === 'house') {
    placeStone('you', CX + 30, HOUSE_Y + 30, 1);
    placeStone('ai', CX - 44, HOUSE_Y - 34, -1);
    G.turn = 'ai'; G.phase = 'aim';
    G.current = makeStone('ai');
    setStatus('You are sitting 2 — nice position!');
  } else if (name === 'score') {
    G.phase = 'endOver';
    els.bannerTitle.textContent = 'You score 2! 🎉';
    els.bannerText.textContent = 'End 2: You take 2 points. Score — You 4 : 1 AI.';
    els.bannerBtn.textContent = 'Start end 3';
    els.banner.classList.remove('hidden');
    setStatus('You score 2!');
  }
  updateHUD();
}

/* ---------------- init ---------------- */
fitCanvas();
buildIce();
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
if (scene) {
  setupScene(scene);
} else {
  newGame();
}
requestAnimationFrame(frame);

// Exposed for automated checks / debugging.
window.__curling = { G, newGame, currentScore, previewPath, setupScene };
