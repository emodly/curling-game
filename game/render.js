/* render.js — canvas rendering: ice, stones, aim preview, sweep effect. */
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
/* 3 arenas: same sheet, three looks. Aurora is the loud one. */
const ARENAS = {
  aurora:   { ice: ['#f4fbff', '#d8f3ff', '#bfe9ff'], board: ['#2a0a5e', '#7b1fa2', '#00838f'],
              rings: ['#283593', '#ffffff', '#e91e63', '#ffffff'], label: 'HAMMERFALL · AURORA ARENA ·' },
  classic:  { ice: ['#eef7fe', '#d9edfb', '#c4e2f6'], board: ['#12406e', '#0b6bcb', '#12406e'],
              rings: ['#2f6fb4', '#ffffff', '#d7263d', '#ffffff'], label: 'HAMMERFALL · CLASSIC ICE ·' },
  midnight: { ice: ['#dbeafe', '#b8d4f2', '#93bce6'], board: ['#020617', '#0f2a52', '#020617'],
              rings: ['#1e3a8a', '#f8fafc', '#dc2626', '#f8fafc'], label: 'HAMMERFALL · MIDNIGHT ARENA ·' },
};
function arena() { return ARENAS[G.arena] || ARENAS.aurora; }
function buildIce() {
  iceLayer = document.createElement('canvas');
  iceLayer.width = W * 2; iceLayer.height = H * 2;
  const c = iceLayer.getContext('2d');
  c.scale(2, 2);
  // Base ice with a soft vertical sheen
  const grad = c.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, arena().ice[0]);
  grad.addColorStop(0.45, arena().ice[1]);
  grad.addColorStop(1, arena().ice[2]);
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  // Surround / boards
  const board = c.createLinearGradient(0, 0, 0, H);
  board.addColorStop(0, arena().board[0]); board.addColorStop(0.5, arena().board[1]); board.addColorStop(1, arena().board[2]);
  c.fillStyle = board;
  c.fillRect(0, 0, SHEET_L - 8, H);
  c.fillRect(SHEET_R + 8, 0, W - SHEET_R - 8, H);
  c.save();
  c.fillStyle = 'rgba(255,255,255,.85)';
  c.font = '800 10px system-ui, sans-serif';
  c.textAlign = 'center';
  c.translate(10, H / 2); c.rotate(-Math.PI / 2);
  c.fillText(arena().label + ' RIDE THE FROSTLINE ·', 0, 0);
  c.restore();
  c.save();
  c.fillStyle = 'rgba(255,255,255,.85)';
  c.font = '800 10px system-ui, sans-serif';
  c.textAlign = 'center';
  c.translate(W - 10, H / 2); c.rotate(Math.PI / 2);
  c.fillText('· CARVE · RIDE · SHATTER ·', 0, 0);
  c.restore();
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
    [HOUSE_R, arena().rings[0]], [HOUSE_R * 0.66, arena().rings[1]],
    [HOUSE_R * 0.38, arena().rings[2]], [HOUSE_R * 0.16, arena().rings[3]],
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

/* Frostlines: glowing carved grooves. Live segments glow in the carving
   team's colour with a white core; shattered points leave pale cracks. */
function drawFrostlines() {
  if (!G.frostOn || !G.frostlines.length) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const line of G.frostlines) {
    const glow = line.team === 'you' ? 'rgba(255,45,85,' : 'rgba(255,176,0,';
    // shattered cracks first, under the glow
    ctx.strokeStyle = 'rgba(70,110,150,.55)';
    ctx.lineWidth = 1.6;
    for (const p of line.pts) {
      if (p.alive) continue;
      ctx.beginPath();
      ctx.moveTo(p.x - 7, p.y - 5); ctx.lineTo(p.x + 2, p.y + 1); ctx.lineTo(p.x + 8, p.y - 4);
      ctx.moveTo(p.x - 3, p.y + 7); ctx.lineTo(p.x + 1, p.y + 1); ctx.lineTo(p.x + 6, p.y + 6);
      ctx.stroke();
    }
    // live groove: wide soft glow, team colour, white-hot core
    const runs = [];
    let run = [];
    for (const p of line.pts) {
      if (p.alive) run.push(p);
      else { if (run.length > 1) runs.push(run); run = []; }
    }
    if (run.length > 1) runs.push(run);
    const pulse = 0.75 + 0.25 * Math.sin(G.time * 4 + line.id);
    for (const [width, style] of [
      [17, `${glow}${0.20 * pulse})`],
      [9, `${glow}${0.55 * pulse})`],
      [3.5, 'rgba(255,255,255,.95)'],
    ]) {
      ctx.strokeStyle = style; ctx.lineWidth = width;
      for (const r of runs) {
        ctx.beginPath();
        ctx.moveTo(r[0].x, r[0].y);
        for (const p of r) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }
    // arrowhead at the live end: this groove leads to the house
    const live = line.pts.filter(p => p.alive);
    if (live.length > 2) {
      const end = live[live.length - 1];
      const prev = live[live.length - 3];
      const a = Math.atan2(end.y - prev.y, end.x - prev.x);
      ctx.fillStyle = `${glow}0.9)`;
      ctx.beginPath();
      ctx.moveTo(end.x + Math.cos(a) * 13, end.y + Math.sin(a) * 13);
      ctx.lineTo(end.x + Math.cos(a + 2.6) * 10, end.y + Math.sin(a + 2.6) * 10);
      ctx.lineTo(end.x + Math.cos(a - 2.6) * 10, end.y + Math.sin(a - 2.6) * 10);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

/* Big cover-readable label while a stone rides a groove. */
function drawFrostLabel(s) {
  if (!s) return;
  ctx.save();
  ctx.font = '900 23px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = '❄ RIDING THE FROSTLINE!';
  const x = clamp(s.x, 150, W - 150);
  const y = Math.max(46, s.y - STONE_R - 58);
  ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(10,30,60,.92)';
  ctx.strokeText(label, x, y);
  ctx.fillStyle = '#7df9ff';
  ctx.fillText(label, x, y);
  ctx.restore();
}

function drawStone(s, opts) {
  opts = opts || {};
  const { x, y } = s;
  // Trail
  if (s.trail && s.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = STONE_R * 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(s.trail[0].x, s.trail[0].y);
    for (const p of s.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.strokeStyle = s.team === 'you' ? 'rgba(215,38,61,.55)' : 'rgba(244,180,0,.6)';
    ctx.lineWidth = STONE_R * 0.95;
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
  // Riding a frostline groove: icy halo
  if (s.onFrost && speedOf(s) > 0) {
    ctx.beginPath(); ctx.arc(x, y, STONE_R + 7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,229,255,.9)';
    ctx.lineWidth = 4; ctx.stroke();
  }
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
  const allPts = previewPath(angle, power01, spin);
  // Show the line and curl, not the landing spot: weight stays a skill.
  const pts = allPts.slice(0, Math.max(4, Math.floor(allPts.length * 0.55)));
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
    ctx.beginPath(); ctx.arc(end.x, end.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11,107,203,.55)'; ctx.fill();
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
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(s.x + sway + i * 13, s.y - STONE_R - 26);
    ctx.lineTo(s.x - sway * 0.6 + i * 13, s.y - STONE_R - 6);
    ctx.stroke();
  }
  ctx.font = '44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🧹', s.x + sway, s.y - STONE_R - 40);
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.92)';
  ctx.strokeText('SWEEP!', s.x + 52, s.y - STONE_R - 44);
  ctx.fillStyle = '#d7263d';
  ctx.fillText('SWEEP!', s.x + 52, s.y - STONE_R - 44);
  ctx.restore();
}

function render() {
  ctx.save();
  if (G.shake > 0.1) {
    ctx.translate((Math.random() * 2 - 1) * G.shake, (Math.random() * 2 - 1) * G.shake);
  }
  if (!iceLayer) buildIce();
  ctx.drawImage(iceLayer, 0, 0, W, H);
  drawFrostlines();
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
    if (G.frostRiding) drawFrostLabel(moving);
  }
  for (const p of G.particles) {
    const a = Math.max(0, 1 - p.age / p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fillStyle = `${p.color}${a})`; ctx.fill();
  }
  ctx.restore();
}

