/* game.js — match flow, input handling and the main loop. */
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
  renderScorecard();
}

function renderScorecard() {
  if (!els.endsTable) return;
  const live = currentScore();
  els.sittingLabel.textContent = live.team
    ? `${teamName(live.team)} sitting ${live.points}`
    : 'House is empty';
  let head = '<tr><th>Team</th>';
  for (let e = 1; e <= G.totalEnds; e++) head += `<th>${e}</th>`;
  head += '<th>Total</th></tr>';
  els.endsTable.querySelector('thead').innerHTML = head;
  const row = (team, label) => {
    let html = `<th><span class="dot ${team === 'you' ? 'red' : 'yellow'}"></span> ${label}</th>`;
    for (let e = 1; e <= G.totalEnds; e++) {
      const rec = G.endScores[e - 1];
      const now = e === G.end && !rec ? ' class="now"' : '';
      html += `<td${now}>${rec ? rec[team] : (e === G.end ? '·' : '')}</td>`;
    }
    html += `<td class="total">${G.score[team]}</td>`;
    return html;
  };
  document.getElementById('rowYou').innerHTML = row('you', 'You');
  document.getElementById('rowAi').innerHTML = row('ai', 'AI');
  const report = document.getElementById('houseReport');
  if (report) {
    const inHouse = G.stones.filter(s => !s.out && distToButton(s) <= HOUSE_R + STONE_R);
    const guards = G.stones.filter(s => inFreeGuardZone(s));
    const best = inHouse.slice().sort((a, b) => distToButton(a) - distToButton(b))[0];
    const lines = [];
    lines.push(best
      ? `Shot stone: ${teamName(best.team)} — ${Math.max(0, Math.round(distToButton(best) - STONE_R))} px from the button`
      : 'No stones in the house yet');
    lines.push(`In the house: You ${inHouse.filter(s => s.team === 'you').length} · AI ${inHouse.filter(s => s.team === 'ai').length}`);
    lines.push(`Guards up: ${guards.length} · Hammer: ${teamName(G.hammer)}`);
    lines.push(`Stones left: You ${STONES_PER_TEAM - G.thrown.you} · AI ${STONES_PER_TEAM - G.thrown.ai}`);
    lines.push(G.frostOn
      ? `❄ Frostlines live: ${liveFrostlines().length} — ride one in, it shatters behind you`
      : '❄ Frostlines off — classic ice');
    report.innerHTML = lines.map(l => `<li>${l}</li>`).join('');
  }
}

function newGame() {
  G.demoFreeze = false;
  G.score = { you: 0, ai: 0 };
  G.endScores = [];
  G.end = 1;
  G.hammer = 'you';
  G.totalEnds = parseInt(els.endsSelect.value, 10) || 3;
  els.banner.classList.add('hidden');
  startEnd();
  toast('New game — good curling!');
}

function startEnd() {
  G.stones = [];
  G.frostlines = []; // fresh sheet every end: 8 throws carve 8 new lines
  G.frostRiding = false;
  G.frostToasted = false;
  G.thrown = { you: 0, ai: 0 };
  G.throwOrder = 0;
  G.preThrow = null;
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
  s.touched = false;
  beginFrostline(s); // this throw carves its own glowing groove
  G.preThrow = snapshotStones();
  G.throwOrder++;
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
  const thrownStone = G.current;
  if (applyHogRule(thrownStone)) {
    removeFrostline(thrownStone);
    toast('Hogged! Stone removed — it must cross the hog line');
  } else if (G.throwOrder <= 4 && G.preThrow && thrownStone) {
    // Free-guard zone: an opponent guard removed before the fifth
    // stone is restored and the thrown stone is taken out instead.
    const removedGuard = G.preThrow.some(r =>
      !r.out && r.s.team !== thrownStone.team &&
      inFreeGuardZone({ ...r.s, x: r.x, y: r.y, out: false }) &&
      (r.s.out || !inFreeGuardZone(r.s)));
    if (removedGuard) {
      restoreStones(G.preThrow);
      thrownStone.out = true;
      removeFrostline(thrownStone);
      toast('Free-guard zone! Guard restored, stone removed');
    }
  }
  G.preThrow = null;
  G.frostRiding = false;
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
  G.endScores[G.end - 1] = {
    you: result.team === 'you' ? result.points : 0,
    ai: result.team === 'ai' ? result.points : 0,
  };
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
function setArena(name) {
  G.arena = ARENAS[name] ? name : 'aurora';
  document.body.dataset.arena = G.arena;
  if (els.arenaSelect) els.arenaSelect.value = G.arena;
  iceLayer = null; buildIce();
}
if (els.arenaSelect) els.arenaSelect.addEventListener('change', () => {
  setArena(els.arenaSelect.value);
  toast(`Arena: ${els.arenaSelect.selectedOptions[0].textContent}`);
});
if (els.frostSelect) els.frostSelect.addEventListener('change', () => {
  G.frostOn = els.frostSelect.value === 'on';
  if (!G.frostOn) { G.frostlines = []; G.frostRiding = false; }
  toast(G.frostOn
    ? '❄ Frostlines ON — every throw carves a groove to ride'
    : 'Frostlines OFF — classic curling ice');
  updateHUD();
});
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
    const aiSweeping = G.current && G.current.team === 'ai' &&
      speedOf(G.current) > 40 &&
      G.current.y - (speedOf(G.current) ** 2) / (2 * FRICTION) > HOUSE_Y - 10;
    if (G.sweepHeld || keys.Space || aiSweeping) {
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
    let riding = false;
    for (const s of G.stones) {
      if (s.out) continue;
      fastest = Math.max(fastest, speedOf(s));
      if (speedOf(s) > 8) {
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 46) s.trail.shift();
      }
      // Frostlines: the thrown stone carves; any stone riding a groove
      // shatters it behind itself (one ride per line, either team).
      if (s === G.current) carveFrostline(s);
      if (s.onFrost && speedOf(s) > 25) {
        riding = true;
        if (shatterFrostline(s) > 0 && Math.random() < 0.7) {
          spawnImpact(s.x, s.y + STONE_R * 0.6, 60);
        }
      }
      checkOutOfPlay(s);
    }
    if (riding && !G.frostRiding && !G.frostToasted) {
      G.frostToasted = true;
      toast('❄ Riding the Frostline — the groove carries it!');
    }
    G.frostRiding = riding;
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
/* A carved groove along a quadratic curve, for demo scenes. */
function demoFrostline(team, x0, y0, cxp, cyp, x1, y1, shatterAfterY) {
  const pts = [];
  const steps = 30;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cxp + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cyp + t * t * y1;
    pts.push({ x, y, alive: !(shatterAfterY && y > shatterAfterY) });
  }
  const line = { id: ++G.frostSeq, team, pts };
  G.frostlines.push(line);
  return line;
}
function setupScene(name) {
  G.score = { you: 2, ai: 1 };
  G.endScores = [{ you: 2, ai: 1 }];
  G.end = 2; G.totalEnds = 3; G.hammer = 'you';
  G.thrown = { you: 2, ai: 2 };
  G.stones = [];
  placeStone('ai', CX - 34, HOUSE_Y + 20, -1);
  placeStone('you', CX + 12, HOUSE_Y - 8, 1);   // shot stone, on the button
  placeStone('ai', CX + 58, HOUSE_Y + 48, 1);
  placeStone('you', CX - 56, HOUSE_Y + HOUSE_R + 52, -1); // guard
  // Frostlines carved by the throws so far: red to the button, yellow
  // into the house, red out to the guard. In the action scene the red
  // button line is being ridden — shattered behind the stone.
  G.frostlines = [];
  demoFrostline('you', CX - 6, HACK_Y - 6, CX - 88, 430, CX + 12, HOUSE_Y - 8,
    name === 'action' ? 345 : 0);
  demoFrostline('ai', CX + 8, HACK_Y - 6, CX + 96, 440, CX - 34, HOUSE_Y + 20, 0);
  demoFrostline('you', CX - 4, HACK_Y - 6, CX - 120, 520, CX - 56, HOUSE_Y + HOUSE_R + 52, 0);
  if (name === 'aim') {
    G.turn = 'you'; G.phase = 'aim';
    G.current = makeStone('you');
    G.aim = { angle: -0.045, power01: 0.62 };
    setStatus('End 2 · Your throw (3/4) — ride a frostline in ❄');
  } else if (name === 'action') {
    G.turn = 'you'; G.phase = 'sliding';
    // Riding the red frostline into the house, groove shattering behind.
    const s = placeStone('you', CX - 38, 322, 1);
    s.vx = 30; s.vy = -238;
    s.onFrost = true;
    for (let i = 0; i < 20; i++) spawnImpact(s.x + (i % 5 - 2) * 13, s.y + 22 + (i % 3) * 9, 90);
    G.current = s;
    G.thrown.you = 3;
    G.sweeping = 0;
    G.frostRiding = true;
    G.demoFreeze = true;
    setStatus('❄ Riding the Frostline — the groove carries it to the button!');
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
setArena(new URLSearchParams(location.search).get('arena') || 'aurora');
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
if (scene) {
  setupScene(scene);
} else {
  newGame();
}
requestAnimationFrame(frame);

// Exposed for automated checks / debugging.
window.__curling = { G, newGame, currentScore, previewPath, setupScene, setArena, launchCurrent, liveFrostlines, planAiThrow };
