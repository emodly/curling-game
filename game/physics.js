/* physics.js — stone motion: friction, late curl, elastic collisions, scoring. */
/* ---------------- physics ---------------- */
function makeStone(team) {
  return {
    x: CX, y: HACK_Y, vx: 0, vy: 0, team,
    spin: team === 'you' ? G.spin : 1,
    angle: 0, out: false, trail: [], born: G.time,
  };
}

function speedOf(s) { return Math.hypot(s.vx, s.vy); }

/* ---------------- Frostlines ----------------
   Every throw carves one glowing groove. A later stone within
   FROST_RIDE_R of a live groove point rides it: the groove steers the
   stone along its direction, cuts friction and kills most curl. Riding
   shatters the groove behind the stone, so each line carries exactly
   one ride — yours or the opponent's, whoever gets there first. */
function frostPointNear(s) {
  if (!G.frostOn || !G.frostlines.length) return null;
  let best = null, bestD2 = FROST_RIDE_R * FROST_RIDE_R;
  for (const line of G.frostlines) {
    if (line.id === s.lineId) continue; // never ride the line you are carving
    const pts = line.pts;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p.alive) continue;
      const dy = p.y - s.y;
      if (dy > FROST_RIDE_R || dy < -FROST_RIDE_R) continue;
      const dx = p.x - s.x;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = { line, index: i, p }; }
    }
  }
  return best;
}

/* Direction a groove runs at a point, aligned with the stone's motion. */
function frostTangent(hit, s) {
  const pts = hit.line.pts;
  const a = pts[Math.max(0, hit.index - 1)];
  const b = pts[Math.min(pts.length - 1, hit.index + 1)];
  let tx = b.x - a.x, ty = b.y - a.y;
  const len = Math.hypot(tx, ty) || 1;
  tx /= len; ty /= len;
  if (tx * s.vx + ty * s.vy < 0) { tx = -tx; ty = -ty; }
  return { x: tx, y: ty };
}

/* Start carving a groove for a thrown stone. */
function beginFrostline(s) {
  s.lineId = ++G.frostSeq;
  if (!G.frostOn) return null;
  const line = { id: s.lineId, team: s.team, pts: [{ x: s.x, y: s.y, alive: true }] };
  G.frostlines.push(line);
  return line;
}

/* Extend the thrown stone's groove as it slides. */
function carveFrostline(s) {
  if (!G.frostOn || speedOf(s) < 25) return;
  const line = G.frostlines.find(l => l.id === s.lineId);
  if (!line) return;
  const last = line.pts[line.pts.length - 1];
  if (Math.hypot(s.x - last.x, s.y - last.y) >= FROST_SAMPLE) {
    line.pts.push({ x: s.x, y: s.y, alive: true });
  }
}

/* Riding shatters the groove: live points the stone has passed crack
   apart and can never carry another stone. Returns points shattered. */
function shatterFrostline(s) {
  if (!G.frostOn) return 0;
  let broken = 0;
  for (const line of G.frostlines) {
    if (line.id === s.lineId) continue;
    for (const p of line.pts) {
      if (p.alive && Math.hypot(p.x - s.x, p.y - s.y) < FROST_RIDE_R + 4) {
        p.alive = false; broken++;
      }
    }
  }
  return broken;
}

/* A hogged / free-guard-violating throw has its groove resurfaced away. */
function removeFrostline(s) {
  if (s) G.frostlines = G.frostlines.filter(l => l.id !== s.lineId);
}

function liveFrostlines() {
  return G.frostlines.filter(l => l.pts.some(p => p.alive));
}

/* Advance one stone. Returns true while it is still moving. */
function stepStone(s, dt, sweeping) {
  const sp = speedOf(s);
  if (sp <= 0) return false;
  const ux = s.vx / sp, uy = s.vy / sp;
  // Frostline groove: steer along the carved line, kill most curl.
  const frost = frostPointNear(s);
  s.onFrost = !!frost;
  if (frost && sp > 30) {
    const t = frostTangent(frost, s);
    const cur = Math.atan2(s.vy, s.vx);
    const want = Math.atan2(t.y, t.x);
    let diff = want - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = clamp(diff, -FROST_STEER * dt, FROST_STEER * dt);
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const vx = s.vx * cos - s.vy * sin;
    s.vy = s.vx * sin + s.vy * cos;
    s.vx = vx;
  }
  // Curl: lateral acceleration grows as the stone slows (real curl behaviour).
  const curliness = Math.max(0, 1 - sp / 420);
  const lat = s.spin * 30 * curliness * (sweeping ? 0.45 : 1) * (frost ? 0.2 : 1);
  s.vx += -uy * lat * dt;
  s.vy += ux * lat * dt;
  // Friction (a groove carries the stone like hard sweeping)
  const fric = FRICTION * Math.min(sweeping ? SWEEP_FRICTION : 1, frost ? FROST_FRICTION : 1);
  const nsp = Math.max(0, speedOf(s) - fric * dt);
  if (nsp <= 3.5) { s.vx = 0; s.vy = 0; return false; }
  const k = nsp / speedOf(s);
  s.vx *= k; s.vy *= k;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.angle += s.spin * dt * (0.6 + sp / 260);
  return true;
}

function collideStones(stones, silent) {
  const list = (stones || G.stones).filter(s => !s.out);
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
      a.touched = true; b.touched = true;
      if (!silent) {
        AudioFX.collide(rel / 320);
        spawnImpact((a.x + b.x) / 2, (a.y + b.y) / 2, rel);
        if (rel > 190) G.shake = Math.min(5, rel / 70);
      }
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

function currentScore(stones) {
  const live = (stones || G.stones).filter(s => !s.out && distToButton(s) <= HOUSE_R + STONE_R);
  if (!live.length) return { team: null, points: 0, counting: [] };
  const sorted = live.slice().sort((a, b) => distToButton(a) - distToButton(b));
  const best = sorted[0];
  const oppBest = sorted.find(s => s.team !== best.team);
  const limit = oppBest ? distToButton(oppBest) : Infinity;
  const counting = sorted.filter(s => s.team === best.team && distToButton(s) < limit);
  return { team: best.team, points: counting.length, counting };
}


/* Hog-line rule: a thrown stone that stops short of the far hog line
   without touching another stone is removed from play. */
function applyHogRule(thrown) {
  if (!thrown || thrown.out || thrown.touched) return false;
  if (thrown.y - STONE_R > HOG_Y) { thrown.out = true; return true; }
  return false;
}

/* Free-guard zone: the area between the hog line and the tee line,
   outside the house. Until the fifth stone of the end, the opponent
   may not remove a guard sitting there. */
function inFreeGuardZone(s) {
  return !s.out && s.y > HOUSE_Y && s.y < HOG_Y &&
    distToButton(s) > HOUSE_R + STONE_R;
}
function snapshotStones() {
  return G.stones.map(s => ({ s, x: s.x, y: s.y, out: s.out }));
}
function restoreStones(snap) {
  for (const r of snap) { r.s.x = r.x; r.s.y = r.y; r.s.out = r.out; r.s.vx = 0; r.s.vy = 0; }
}
