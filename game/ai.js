/* ai.js — AI shot planning by simulation.
   The AI tries candidate draws, guards and takeouts against a clone of
   the sheet (same physics, silent collisions), scores each outcome, and
   plays the best one with difficulty-scaled execution error. */

function cloneSheet() {
  return G.stones.filter(s => !s.out).map(s => ({
    x: s.x, y: s.y, vx: 0, vy: 0, team: s.team,
    spin: s.spin, angle: s.angle, out: false, trail: [],
  }));
}

/* Simulate one throw on a cloned sheet; returns the resulting stones. */
function simulateThrow(sheet, angle, power01, spin) {
  const stones = sheet.map(s => ({ ...s, trail: [] }));
  const speed = MIN_SPEED + power01 * (MAX_SPEED - MIN_SPEED);
  const thrown = {
    x: CX, y: HACK_Y,
    vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed,
    team: 'ai', spin, angle: 0, out: false, trail: [],
  };
  stones.push(thrown);
  for (let i = 0; i < 60 * 14; i++) {
    let moving = false;
    for (const s of stones) {
      if (!s.out && stepStone(s, 1 / 60, false)) moving = true;
    }
    collideStones(stones, true);
    for (const s of stones) checkOutOfPlay(s);
    if (!moving) break;
  }
  if (!thrown.touched && thrown.y - STONE_R > HOG_Y) thrown.out = true;
  return stones;
}

/* How good is this sheet for the AI? Counting stones dominate, then
   closeness to the button, then guards protecting a lead. */
function evaluateSheet(stones) {
  const result = currentScore(stones);
  let value = 0;
  if (result.team === 'ai') value += 100 * result.points;
  if (result.team === 'you') value -= 100 * result.points;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToButton(s);
    const sign = s.team === 'ai' ? 1 : -1;
    if (d <= HOUSE_R + STONE_R) value += sign * Math.max(0, 40 - d * 0.35);
    else if (inFreeGuardZone(s)) value += sign * 6;
  }
  return value;
}

function candidateShots() {
  const shots = [];
  const add = (targetX, targetY, weight, kind) => {
    const spin = targetX >= CX ? -1 : 1;
    const dist = Math.hypot(targetX - CX, HACK_Y - targetY);
    const aimX = targetX - spin * (kind === 'takeout' ? 12 : 30);
    const angle = Math.atan2(aimX - CX, HACK_Y - targetY);
    const speed = speedForDistance(dist) * weight;
    const power01 = clamp((speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED), 0.05, 1);
    shots.push({ angle, power01, spin, kind });
  };
  // Draws: button, front of house, either side of the tee.
  add(CX, HOUSE_Y, 1.0, 'draw');
  add(CX - 22, HOUSE_Y + 18, 1.0, 'draw');
  add(CX + 22, HOUSE_Y + 18, 1.0, 'draw');
  add(CX, HOUSE_Y + 44, 1.0, 'draw');
  add(CX - 34, HOUSE_Y - 12, 1.02, 'draw');
  add(CX + 34, HOUSE_Y - 12, 1.02, 'draw');
  // Guards in front of the house.
  add(CX, HOUSE_Y + HOUSE_R + 36, 1.0, 'guard');
  add(CX - 26, HOUSE_Y + HOUSE_R + 30, 1.0, 'guard');
  add(CX + 26, HOUSE_Y + HOUSE_R + 30, 1.0, 'guard');
  // Frostline riders: aim into a live groove partway up the sheet and let
  // it carry the stone in. The simulation runs the same groove physics,
  // so a line that leads to the button scores itself into the plan.
  if (G.frostOn) {
    for (const line of liveFrostlines().slice(-3)) {
      const entry = line.pts.filter(p => p.alive)
        .sort((a, b) => Math.abs(a.y - 400) - Math.abs(b.y - 400))[0];
      if (entry) add(entry.x, entry.y - 120, 0.92, 'frostline');
    }
  }
  // Takeouts on every player stone in or near the house, two weights.
  for (const s of G.stones) {
    if (s.out || s.team !== 'you') continue;
    if (distToButton(s) > HOUSE_R + STONE_R * 2) continue;
    add(s.x, s.y, 1.30, 'takeout');
    add(s.x, s.y, 1.48, 'takeout');
    add(s.x + 10, s.y, 1.36, 'takeout');
    add(s.x - 10, s.y, 1.36, 'takeout');
  }
  return shots;
}

function planAiThrow() {
  const diff = els.difficultySelect.value;
  const err = diff === 'easy' ? 0.05 : diff === 'hard' ? 0.010 : 0.024;
  const powerErr = diff === 'easy' ? 0.09 : diff === 'hard' ? 0.02 : 0.045;
  const sheet = cloneSheet();
  const before = evaluateSheet(sheet);
  let best = null;
  for (const shot of candidateShots()) {
    const value = evaluateSheet(simulateThrow(sheet, shot.angle, shot.power01, shot.spin));
    // Small preference for draws keeps early ends constructive.
    const adjusted = value + (shot.kind === 'draw' ? 2 : 0);
    if (!best || adjusted > best.adjusted) best = { ...shot, adjusted, value };
  }
  const plan = best || { angle: 0, power01: 0.4, spin: 1, kind: 'draw' };
  plan.takeout = plan.kind === 'takeout';
  plan.gain = (plan.value ?? before) - before;
  plan.angle += (Math.random() * 2 - 1) * err;
  plan.power01 = clamp(plan.power01 * (1 + (Math.random() * 2 - 1) * powerErr), 0.05, 1);
  return plan;
}
