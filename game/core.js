'use strict';
/* Hammerfall — an original browser curling game.
   Pure static site: no build step, no external assets.
   Physics: friction, late curl, elastic stone collisions, sweeping. */

const W = 520, H = 780;                 // logical sheet size (CSS pixels)
const CX = W / 2;                       // centre line x
const HOUSE_Y = 168;                    // button (centre of the house)
const HOUSE_R = 104;                     // outer ring radius
const STONE_R = 19;
const HACK_Y = 692;                     // throwing position
const HOG_Y = 478;                      // hog line
const BACK_Y = HOUSE_Y - HOUSE_R - 26;  // back line: stones fully past it are out
const SHEET_L = 26, SHEET_R = W - 26;   // side lines
const STONES_PER_TEAM = 4;
const FRICTION = 92;                    // px/s^2 deceleration on clean ice
const SWEEP_FRICTION = 0.42;            // friction multiplier while sweeping
const MIN_SPEED = 175, MAX_SPEED = 525; // draw weight sits mid-range, takeout near the top
/* Frostlines — the twist: every throw carves one glowing groove into the
   ice. A later stone that rides a groove is steered along it with far less
   friction, and the groove shatters behind it, so each line can be ridden
   once — by either team. 8 throws an end carve 8 frostlines. */
const FROST_RIDE_R = 18;                // px from a groove point that counts as riding
const FROST_FRICTION = 0.55;            // friction multiplier while riding a groove
const FROST_STEER = 2.1;                // rad/s the groove bends a riding stone's path
const FROST_SAMPLE = 20;                // px between carved groove points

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
  arenaSelect: document.getElementById('arenaSelect'),
  frostSelect: document.getElementById('frostSelect'),
  soundBtn: document.getElementById('soundBtn'),
  newGameBtn: document.getElementById('newGameBtn'),
  helpBtn: document.getElementById('helpBtn'),
  helpOverlay: document.getElementById('helpOverlay'),
  helpClose: document.getElementById('helpClose'),
  sittingLabel: document.getElementById('sittingLabel'),
  endsTable: document.getElementById('endsTable'),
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
  endScores: [],       // [{you, ai}] per finished end, for the scorecard
  preThrow: null,      // stone snapshot before a throw (free-guard-zone restore)
  throwOrder: 0,       // stones thrown this end, both teams (free-guard zone)
  arena: 'aurora',     // aurora | classic | midnight — 3 sheet themes
  frostOn: true,       // Frostlines twist on/off (toggle in controls)
  frostlines: [],      // carved grooves [{id, team, pts:[{x,y,alive}]}]
  frostSeq: 0,         // groove id counter (a stone never rides its own line)
  frostRiding: false,  // a stone is riding a groove right now (for the label)
  frostToasted: false, // riding toast shown once per end
};

function other(team) { return team === 'you' ? 'ai' : 'you'; }
function teamName(team) { return team === 'you' ? 'You' : 'AI'; }

