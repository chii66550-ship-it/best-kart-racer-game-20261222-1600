// Lantern Bay Kart Cup - game state, physics, AI rivals, items and input.
// A pseudo-3D kart racer: 8 racers, 3 laps around a dusk harbour loop,
// item boxes, coins, drifting mini-turbos and a live standings ticker.

import {
  W, H, SEG_LEN, PLAYER_Z, CAM_DEPTH, MAX_SPEED, BOOST_SPEED, OFFROAD_SPEED,
  ACCEL, BRAKE, DECEL, CENTRIFUGAL, LAPS, RACERS, ITEM_KEYS,
  clamp, lerp, fmtTime, BUTTONS, inButton,
} from "./config.js";
import { buildTrack, findSegment, wrapDelta } from "./track.js";
import { render } from "./render.js";
import { KartAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = new KartAudio();
const track = buildTrack();
const L = track.trackLength;
const mod = (a, n) => ((a % n) + n) % n;

// Grid slots in starting order; the player starts 8th and fights forward.
const GRID = [
  { dist: -450, offset: -0.46 }, { dist: -450, offset: 0.46 },
  { dist: -920, offset: -0.46 }, { dist: -920, offset: 0.46 },
  { dist: -1390, offset: -0.46 }, { dist: -1390, offset: 0.46 },
  { dist: -1860, offset: -0.46 }, { dist: -1885, offset: 0.46 },
];
const GRID_ORDER = [1, 2, 3, 4, 5, 6, 7, 0]; // racer index per slot

const state = {
  track,
  allRacers: RACERS,
  mode: "title",
  paused: false,
  muted: false,
  time: 0,
  position: 0,
  playerDist: 0,
  playerX: 0,
  speed: 0,
  steerVis: 0,
  camDepth: CAM_DEPTH,
  skyOffset: 0,
  hillOffset: 0,
  shake: 0,
  rank: 8,
  lap: 1,
  raceTime: 0,
  lapStart: 0,
  lastLap: null,
  bestLap: null,
  finalTime: null,
  coins: 0,
  item: null,
  rouletteT: 0,
  rouletteIx: 0,
  boostT: 0,
  shieldT: 0,
  magnetT: 0,
  spinT: 0,
  driftCharge: 0,
  driftDir: 0,
  countT: 0,
  message: null,
  rivals: [],
  projectiles: [],
  slicks: [],
  particles: [],
  standingsLive: [],
  shot: false,
};

const keys = new Set();
let bumpCooldown = 0;
let exhaustTimer = 0;
let rouletteTickTimer = 0;
let confettiTimer = 0;
let lastCountBeep = 99;

function setMessage(text, dur = 1.9) {
  state.message = { text, t: dur, dur };
}

function spawnParticle(p) {
  if (state.particles.length < 420) state.particles.push(p);
}

function burst(x, y, colors, count, speed, shape = "circle", size = 5) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    spawnParticle({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.55 + Math.random() * 0.5, maxLife: 1.0,
      color: colors[i % colors.length], size: size * (0.6 + Math.random() * 0.9),
      grav: 340, shape, rot: Math.random() * 6.28,
    });
  }
}

function resetRace() {
  state.mode = "countdown";
  state.paused = false;
  state.countT = 3.85;
  lastCountBeep = 99;
  state.raceTime = 0;
  state.lap = 1;
  state.lapStart = 0;
  state.lastLap = null;
  state.bestLap = null;
  state.finalTime = null;
  state.coins = 0;
  state.item = null;
  state.rouletteT = 0;
  state.boostT = state.shieldT = state.magnetT = state.spinT = 0;
  state.driftCharge = 0;
  state.speed = 0;
  state.steerVis = 0;
  state.shake = 0;
  state.projectiles = [];
  state.slicks = [];
  state.particles = [];
  state.message = null;
  for (const p of track.pickups) p.taken = 0;

  state.rivals = [];
  GRID_ORDER.forEach((racerIx, slot) => {
    const g = GRID[slot];
    if (racerIx === 0) {
      state.playerDist = g.dist;
      state.playerX = g.offset;
    } else {
      state.rivals.push({
        racer: RACERS[racerIx],
        number: slot + 1,
        dist: g.dist,
        offset: g.offset,
        targetOffset: g.offset,
        speed: 0,
        steerVis: 0,
        spinT: 0,
        boostT: 0,
        shieldT: 0,
        laneT: 1 + Math.random() * 3,
        itemT: 6 + slot * 2.2 + Math.random() * 4,
        finishTime: null,
      });
    }
  });
  syncPosition();
  updateStandings();
}

function syncPosition() {
  state.position = mod(state.playerDist - PLAYER_Z, L);
}

function updateStandings() {
  const entries = [
    { racer: RACERS[0], isPlayer: true, number: 8, dist: state.playerDist, finishLabel: "" },
    ...state.rivals.map((r) => ({
      racer: r.racer, isPlayer: false, number: r.number, dist: r.dist, finishLabel: "",
    })),
  ];
  entries.sort((a, b) => b.dist - a.dist);
  state.standingsLive = entries;
  state.rank = entries.findIndex((e) => e.isPlayer) + 1;
}

// ---------------------------------------------------------------- items --
function rollItem() {
  // Racers at the back draw stronger comeback items.
  const back = (state.rank - 1) / 7;
  const weights = {
    turbo: 1 + back * 2.4,
    bubble: 1 + back * 1.8,
    slick: 1.5 - back * 0.7,
    shield: 1.3 - back * 0.4,
    magnet: 0.9 + back * 0.9,
  };
  let total = 0;
  for (const k of ITEM_KEYS) total += weights[k];
  let roll = Math.random() * total;
  for (const k of ITEM_KEYS) {
    roll -= weights[k];
    if (roll <= 0) return k;
  }
  return "turbo";
}

function useItem() {
  if (state.mode !== "race" || state.paused || !state.item || state.spinT > 0) return;
  const item = state.item;
  state.item = null;
  if (item === "turbo") {
    state.boostT = Math.max(state.boostT, 2.2);
    audio.boost();
    setMessage("STARFRUIT TURBO!", 1.1);
  } else if (item === "bubble") {
    state.projectiles.push({
      dist: state.playerDist + 340, offset: state.playerX,
      speed: state.speed + 4700, owner: "player", traveled: 0,
    });
    audio.fire();
  } else if (item === "slick") {
    state.slicks.push({ dist: state.playerDist - 360, offset: state.playerX, owner: "player", age: 0 });
    audio.drop();
  } else if (item === "shield") {
    state.shieldT = 8;
    audio.shieldUp();
    setMessage("PEARL SHIELD!", 1.1);
  } else if (item === "magnet") {
    state.magnetT = 8;
    audio.shieldUp();
    setMessage("COIN MAGNET!", 1.1);
  }
}

function spinOut(victim, isPlayer) {
  if (isPlayer) {
    if (state.shieldT > 0) {
      setMessage("SHIELD BLOCKED IT!", 1.2);
      audio.shieldUp();
      burst(W / 2, H - 190, ["#80ffdb", "#ffffff"], 16, 240, "star", 7);
      return;
    }
    if (state.spinT > 0) return;
    state.spinT = 1.5;
    state.boostT = 0;
    state.shake = 10;
    audio.spin();
    audio.thud();
    setMessage("SPUN OUT!", 1.2);
    burst(W / 2, H - 210, ["#ffd166", "#ffffff"], 14, 260, "star", 8);
  } else {
    if (victim.shieldT > 0 || victim.spinT > 0) return;
    victim.spinT = 1.6;
    victim.boostT = 0;
  }
}

// --------------------------------------------------------------- update --
function updatePlayer(dt) {
  const seg = findSegment(track.segments, state.playerDist);
  const speedPct = state.speed / MAX_SPEED;
  const steering = (keys.has("left") ? -1 : 0) + (keys.has("right") ? 1 : 0);
  const accelerating = keys.has("up");
  const braking = keys.has("down");

  state.steerVis = lerp(state.steerVis, steering, Math.min(1, dt * 9));

  if (state.spinT > 0) {
    state.speed = Math.max(850, state.speed - 5200 * dt);
  } else {
    // Steering: full authority at speed, gentle at a crawl.
    const steerRate = 2.65 * clamp(speedPct * 1.6, 0.22, 1);
    state.playerX += steering * steerRate * dt;
    // The bend throws the kart outward; braking into hard curves matters.
    state.playerX -= dt * 2 * speedPct * seg.curve * CENTRIFUGAL;

    // Drifting: hold a direction at speed to charge a mini-turbo.
    if (steering !== 0 && speedPct > 0.60) {
      if (state.driftDir !== steering) { state.driftDir = steering; state.driftCharge = 0; }
      state.driftCharge = Math.min(1.25, state.driftCharge + dt / 1.05);
      if (Math.random() < 0.75) {
        spawnParticle({
          x: W / 2 - steering * 150 + (Math.random() - 0.5) * 40, y: H - 42,
          vx: -steering * (120 + Math.random() * 160), vy: -40 - Math.random() * 90,
          life: 0.4, maxLife: 0.4, color: state.driftCharge >= 1 ? "#4cc9f0" : "#ffd166",
          size: 3.6, grav: 260, shape: "circle",
        });
      }
    } else {
      if (state.driftCharge >= 1 && state.speed > 1500) {
        state.boostT = Math.max(state.boostT, 0.9);
        audio.boost();
        setMessage("DRIFT TURBO!", 1.0);
      }
      state.driftCharge = 0;
      state.driftDir = 0;
    }

    const offroad = Math.abs(state.playerX) > 1.02;
    const topSpeed = state.boostT > 0 ? BOOST_SPEED : offroad ? OFFROAD_SPEED : MAX_SPEED;
    if (accelerating) state.speed += ACCEL * dt * (state.boostT > 0 ? 1.5 : 1);
    else if (braking) state.speed += BRAKE * dt;
    else state.speed += DECEL * dt;
    if (offroad && state.speed > OFFROAD_SPEED) {
      state.speed -= 3600 * dt;
      state.shake = Math.max(state.shake, 3.2);
      if (Math.random() < 0.6) {
        spawnParticle({
          x: W / 2 + (Math.random() - 0.5) * 260, y: H - 30,
          vx: (Math.random() - 0.5) * 120, vy: -70 - Math.random() * 120,
          life: 0.55, maxLife: 0.55, color: "#c9a86a", size: 7, grav: 200, shape: "circle", grow: true,
        });
      }
    }
    state.speed = clamp(state.speed, 0, topSpeed);
    state.playerX = clamp(state.playerX, -2.35, 2.35);
  }

  state.playerDist += state.speed * dt;
  syncPosition();

  // Exhaust puffs scale with effort.
  exhaustTimer -= dt;
  if (state.speed > 300 && exhaustTimer <= 0) {
    exhaustTimer = state.boostT > 0 ? 0.016 : 0.05;
    spawnParticle({
      x: W / 2 + (Math.random() < 0.5 ? -59 : 59), y: H - 44,
      vx: (Math.random() - 0.5) * 36, vy: 66 + Math.random() * 50,
      life: 0.5, maxLife: 0.5, color: state.boostT > 0 ? "#ffb703" : "rgba(230,225,255,0.8)",
      size: state.boostT > 0 ? 7 : 6, grav: -60, shape: "circle", grow: true,
    });
  }

  // Lap bookkeeping.
  const lapNow = Math.floor(state.playerDist / L) + 1;
  if (lapNow > state.lap && state.playerDist < LAPS * L) {
    state.lastLap = state.raceTime - state.lapStart;
    state.lapStart = state.raceTime;
    if (!state.bestLap || state.lastLap < state.bestLap) state.bestLap = state.lastLap;
    state.lap = Math.min(lapNow, LAPS);
    if (state.lap === LAPS) {
      setMessage("FINAL LAP!", 2.2);
      audio.lapJingle(true);
    } else {
      setMessage(`LAP ${state.lap}!`, 1.8);
      audio.lapJingle(false);
    }
  }

  if (state.playerDist >= LAPS * L) finishRace();
}

function updateRivals(dt) {
  for (const r of state.rivals) {
    const ahead = findSegment(track.segments, r.dist + 1050);
    let target = MAX_SPEED * r.racer.skill;
    target *= 1 - Math.min(0.30, Math.abs(ahead.curve) * 0.042);
    // Mild rubber-banding keeps the pack honest but beatable.
    const gap = state.playerDist - r.dist;
    if (gap > 6500) target *= 1.055;
    else if (gap < -6500) target *= 0.95;
    if (r.boostT > 0) target = BOOST_SPEED * 0.93;
    if (r.spinT > 0) target = 820;
    const rate = r.spinT > 0 ? 4600 : 1550;
    r.speed += clamp(target - r.speed, -rate * dt, rate * dt);
    r.dist += r.speed * dt;
    if (r.finishTime == null && r.dist >= LAPS * L) r.finishTime = state.raceTime;

    r.laneT -= dt;
    if (r.laneT <= 0) {
      r.laneT = 1.6 + Math.random() * 3.2;
      r.targetOffset = -0.62 + Math.random() * 1.24;
    }
    // Dodge ink slicks just ahead.
    for (const s of state.slicks) {
      const dz = s.dist - r.dist;
      if (dz > 0 && dz < 850 && Math.abs(s.offset - r.offset) < 0.42)
        r.targetOffset = clamp(s.offset + (r.offset >= s.offset ? 0.72 : -0.72), -0.8, 0.8);
    }
    r.steerVis = clamp((r.targetOffset - r.offset) * 2.2, -1, 1);
    r.offset = lerp(r.offset, r.targetOffset, Math.min(1, dt * 0.85));
    r.spinT = Math.max(0, r.spinT - dt);
    r.boostT = Math.max(0, r.boostT - dt);
    r.shieldT = Math.max(0, r.shieldT - dt);

    // Rival item use.
    r.itemT -= dt;
    if (r.itemT <= 0 && state.mode === "race") {
      r.itemT = 8 + Math.random() * 8;
      const rel = r.dist - state.playerDist;
      if (rel < -700 && rel > -4600 && Math.random() < 0.62) {
        state.projectiles.push({ dist: r.dist + 340, offset: r.offset, speed: r.speed + 4700, owner: r, traveled: 0 });
      } else if (rel > 500 && rel < 3600 && Math.random() < 0.55) {
        state.slicks.push({ dist: r.dist - 360, offset: r.offset, owner: r, age: 0 });
      } else if (Math.random() < 0.6) {
        r.boostT = 1.9;
      } else {
        r.shieldT = 7;
      }
    }
  }
}

function updateProjectiles(dt) {
  state.projectiles = state.projectiles.filter((p) => {
    p.dist += p.speed * dt;
    p.traveled += p.speed * dt;
    if (p.traveled > 15000) return false;
    // Home toward the nearest kart ahead of the bubble.
    const targets = p.owner === "player"
      ? state.rivals.map((r) => ({ kart: r, dist: r.dist, offset: r.offset, isPlayer: false }))
      : [{ kart: null, dist: state.playerDist, offset: state.playerX, isPlayer: true }];
    let best = null;
    for (const t of targets) {
      const dz = t.dist - p.dist;
      if (dz > -80 && dz < 5600 && (!best || dz < best.dz)) best = { ...t, dz };
    }
    if (best) {
      p.offset = lerp(p.offset, best.offset, Math.min(1, dt * 2.4));
      if (Math.abs(best.dz) < 260 && Math.abs(best.offset - p.offset) < 0.36) {
        if (best.isPlayer) spinOut(null, true);
        else {
          spinOut(best.kart, false);
          if (best.dz > -400 && best.dz < 4200) audio.thud();
          setMessage(`${best.kart.racer.name} GOT BUBBLED!`, 1.2);
        }
        return false;
      }
    }
    return true;
  });
}

function updateSlicks(dt) {
  state.slicks = state.slicks.filter((s) => {
    s.age += dt;
    if (s.age > 26) return false;
    if (s.age < 0.45) return true;
    if (s.owner !== "player" && Math.abs(s.dist - state.playerDist) < 250 && Math.abs(s.offset - state.playerX) < 0.38) {
      spinOut(null, true);
      return false;
    }
    for (const r of state.rivals) {
      if (s.owner !== r && Math.abs(s.dist - r.dist) < 250 && Math.abs(s.offset - r.offset) < 0.38) {
        spinOut(r, false);
        return false;
      }
    }
    return true;
  });
}

function updatePickups(dt) {
  const playerLapZ = mod(state.playerDist, L);
  for (const p of track.pickups) {
    if (p.taken > 0) { p.taken -= dt; continue; }
    const dz = wrapDelta(p.z - playerLapZ, L);
    if (p.kind === "coin") {
      const magnetGrab = state.magnetT > 0 && dz > 0 && dz < 3100 && Math.abs(p.offset - state.playerX) < 1.55;
      if ((Math.abs(dz) < 210 && Math.abs(p.offset - state.playerX) < 0.36) || magnetGrab) {
        p.taken = 16;
        state.coins++;
        audio.coin();
        burst(W / 2 + (Math.random() - 0.5) * 120, H - 215, ["#ffd166", "#fff3b0"], 7, 170, "star", 6);
      }
    } else if (!state.item && state.rouletteT <= 0) {
      if (Math.abs(dz) < 240 && Math.abs(p.offset - state.playerX) < 0.44) {
        p.taken = 13;
        state.rouletteT = 0.95;
        rouletteTickTimer = 0;
        audio.pickup();
        burst(W / 2, H - 230, ["#4cc9f0", "#ffd166", "#ffffff"], 12, 220, "star", 6);
      }
    }
  }
  if (state.rouletteT > 0) {
    state.rouletteT -= dt;
    rouletteTickTimer -= dt;
    if (rouletteTickTimer <= 0) {
      rouletteTickTimer = 0.07;
      state.rouletteIx++;
      audio.rouletteTick();
    }
    if (state.rouletteT <= 0) {
      state.item = rollItem();
      audio.pickup();
    }
  }
}

function updateBumps(dt) {
  bumpCooldown = Math.max(0, bumpCooldown - dt);
  if (bumpCooldown > 0) return;
  for (const r of state.rivals) {
    const dz = r.dist - state.playerDist;
    if (Math.abs(dz) < 310 && Math.abs(r.offset - state.playerX) < 0.35) {
      bumpCooldown = 0.55;
      const push = state.playerX >= r.offset ? 1 : -1;
      state.playerX = clamp(state.playerX + push * 0.20, -2.35, 2.35);
      r.targetOffset = clamp(r.offset - push * 0.3, -0.8, 0.8);
      if (dz > 0) state.speed *= 0.80;
      r.speed *= 0.93;
      state.shake = Math.max(state.shake, 6);
      audio.bump();
      burst(W / 2 + push * 150, H - 120, ["#ffffff", "#ffd166"], 8, 200, "star", 6);
      break;
    }
  }
}

function finishRace() {
  state.mode = "results";
  state.finalTime = state.raceTime;
  state.lastLap = state.raceTime - state.lapStart;
  if (!state.bestLap || state.lastLap < state.bestLap) state.bestLap = state.lastLap;
  const entries = [
    { racer: RACERS[0], isPlayer: true, number: 8, dist: state.playerDist, finish: state.finalTime },
    ...state.rivals.map((r) => ({
      racer: r.racer, isPlayer: false, number: r.number, dist: r.dist,
      finish: r.finishTime != null ? r.finishTime
        : state.raceTime + Math.max(0, LAPS * L - r.dist) / Math.max(2600, r.speed),
    })),
  ];
  entries.sort((a, b) => a.finish - b.finish);
  const winnerTime = entries[0].finish;
  entries.forEach((e, i) => {
    e.finishLabel = i === 0 ? fmtTime(e.finish) : `+${(e.finish - winnerTime).toFixed(2)}`;
  });
  state.standingsLive = entries;
  state.rank = entries.findIndex((e) => e.isPlayer) + 1;
  audio.fanfare(state.rank === 1);
  if (state.rank <= 3) {
    for (let i = 0; i < 130; i++) spawnConfetti(true);
  }
}

function spawnConfetti(anywhere = false) {
  const colors = ["#ff6b5e", "#ffd166", "#06d6a0", "#4cc9f0", "#ff8fab", "#9b5de5"];
  spawnParticle({
    x: Math.random() * W,
    y: anywhere ? Math.random() * H * 0.7 : -16,
    vx: (Math.random() - 0.5) * 90,
    vy: 90 + Math.random() * 150,
    life: 2.6 + Math.random() * 1.6, maxLife: 4.2,
    color: colors[Math.floor(Math.random() * colors.length)],
    size: 9 + Math.random() * 8, grav: 55, shape: "rect", rot: Math.random() * 6.28,
  });
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.vy += (p.grav || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.shape === "rect") p.rot += dt * 5;
  }
  state.particles = state.particles.filter((p) => p.life > 0 && p.y < H + 40);
}

function update(dt) {
  state.time += dt;
  if (state.message) state.message.t -= dt;
  state.shake = Math.max(0, state.shake - dt * 26);
  updateParticles(dt);

  if (state.mode === "title") {
    // Attract mode: the camera cruises the loop behind the logo.
    state.playerDist += 2450 * dt;
    state.playerX = Math.sin(state.time * 0.45) * 0.34;
    state.speed = 2450;
    state.rivals.forEach((r, i) => {
      r.dist = state.playerDist + 4300 + i * 1100;
      r.offset = Math.sin(state.time * 0.7 + i * 1.9) * 0.5;
      r.steerVis = Math.cos(state.time * 0.7 + i * 1.9) * 0.5;
    });
    syncPosition();
    const seg = findSegment(track.segments, state.playerDist);
    state.skyOffset += seg.curve * dt * 13;
    state.hillOffset += seg.curve * dt * 26;
    audio.engine(0, false);
    return;
  }

  if (state.mode === "results") {
    if (state.rank <= 3) {
      confettiTimer -= dt;
      if (confettiTimer <= 0) { confettiTimer = 0.09; spawnConfetti(); }
    }
    audio.engine(0, false);
    return;
  }

  if (state.paused) { audio.engine(0, false); return; }

  if (state.mode === "countdown") {
    state.countT -= dt;
    const n = Math.ceil(state.countT);
    if (n >= 1 && n <= 3 && n !== lastCountBeep) {
      lastCountBeep = n;
      audio.beep(false);
    }
    state.steerVis = lerp(state.steerVis, (keys.has("left") ? -1 : 0) + (keys.has("right") ? 1 : 0), dt * 8);
    if (state.countT <= 0) {
      state.mode = "race";
      audio.beep(true);
      if (keys.has("up")) {
        state.boostT = 0.85;
        setMessage("GO! ROCKET START!", 1.5);
        audio.boost();
      } else {
        setMessage("GO!", 1.2);
      }
    }
    audio.engine(keys.has("up") ? 0.55 : 0.12, true);
    return;
  }

  // Racing.
  state.raceTime += dt;
  state.boostT = Math.max(0, state.boostT - dt);
  state.shieldT = Math.max(0, state.shieldT - dt);
  state.magnetT = Math.max(0, state.magnetT - dt);
  state.spinT = Math.max(0, state.spinT - dt);

  updatePlayer(dt);
  if (state.mode !== "race") return; // finished inside updatePlayer
  updateRivals(dt);
  updateProjectiles(dt);
  updateSlicks(dt);
  updatePickups(dt);
  updateBumps(dt);
  updateStandings();

  const seg = findSegment(track.segments, state.playerDist);
  const speedPct = state.speed / MAX_SPEED;
  state.skyOffset += seg.curve * speedPct * dt * 30;
  state.hillOffset += seg.curve * speedPct * dt * 58;
  state.camDepth = lerp(state.camDepth, state.boostT > 0 ? 0.70 : CAM_DEPTH, Math.min(1, dt * 4));

  audio.engine(clamp(state.speed / BOOST_SPEED, 0, 1), true);
  audio.music(dt, true);
}

// ---------------------------------------------------------------- input --
const KEYMAP = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};

window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  audio.ensure();
  if (KEYMAP[e.code]) keys.add(KEYMAP[e.code]);
  if (e.repeat) return;
  if (e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") useItem();
  if (e.code === "Enter") {
    if (state.mode === "title" || state.mode === "results") resetRace();
  }
  if (e.code === "KeyP" && state.mode === "race") state.paused = !state.paused;
  if (e.code === "KeyM") {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  }
  if (e.code === "KeyR" && state.mode !== "title") resetRace();
});
window.addEventListener("keyup", (e) => {
  if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
});
canvas.addEventListener("pointerdown", (e) => {
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * W;
  const y = (e.clientY - rect.top) / rect.height * H;
  if (state.mode === "title") {
    if (inButton(BUTTONS.start, x, y) || y > 300) resetRace();
  } else if (state.mode === "results") {
    if (inButton(BUTTONS.again, x, y)) resetRace();
  } else if (state.mode === "race" && !state.paused) {
    useItem();
  }
});

// ------------------------------------------------------- shot staging ----
// ?shot=1..4 renders a deterministic staged frame through the real
// renderer (used for the entry screenshots). Simulation is paused.
function stageShot(n) {
  state.shot = true;
  state.time = 12.34;
  resetRace();
  state.skyOffset = 320;
  state.hillOffset = 640;

  const placeRivals = (specs) => {
    state.rivals.forEach((r, i) => {
      const s = specs[i] || { ahead: -2600 - i * 900, offset: 0 };
      r.dist = state.playerDist + s.ahead;
      r.offset = s.offset;
      r.targetOffset = s.offset;
      r.speed = 4800;
      r.spinT = s.spin || 0;
      r.boostT = s.boost || 0;
      r.shieldT = s.shield || 0;
      r.steerVis = s.steer || 0;
    });
  };
  const boxRowNear = (fraction) => {
    let best = null;
    for (const p of track.pickups) {
      if (p.kind !== "box" || p.offset !== 0) continue;
      const d = Math.abs(p.z / L - fraction);
      if (!best || d < best.d) best = { z: p.z, d };
    }
    return best.z;
  };

  if (n === 1) {
    // Cover: lap 2, boosting past the pack toward an item-box row.
    state.mode = "race";
    state.playerDist = L + boxRowNear(0.30) - 3600;
    state.playerX = -0.16;
    state.steerVis = 0.5;
    state.speed = 7150;
    state.boostT = 1.5;
    state.camDepth = 0.70;
    state.item = "bubble";
    state.lap = 2;
    state.raceTime = 84.36;
    state.lastLap = 41.20;
    state.bestLap = 40.85;
    state.coins = 17;
    state.driftCharge = 0.72;
    placeRivals([
      { ahead: 1700, offset: 0.42, steer: 0.4 },
      { ahead: 2900, offset: -0.38, steer: -0.3 },
      { ahead: -850, offset: -0.55 },
      { ahead: -1500, offset: 0.52, boost: 1 },
      { ahead: -2300, offset: 0.05 },
      { ahead: -3300, offset: -0.4 },
      { ahead: -4300, offset: 0.45 },
    ]);
    setMessage("LAP 2!", 1.8);
  } else if (n === 2) {
    // Starting grid under the gantry, countdown at 2.
    state.mode = "countdown";
    state.countT = 2.0;
    state.playerX = 0.12;
    state.speed = 0;
    state.raceTime = 0;
    state.lap = 1;
    state.coins = 0;
  } else if (n === 3) {
    // Item moment: bubble torpedo away, leader spinning, magnet on.
    state.mode = "race";
    state.playerDist = 2 * L + boxRowNear(0.56) - 4300;
    state.playerX = 0.05;
    state.steerVis = -0.35;
    state.speed = 5250;
    state.item = "magnet";
    state.magnetT = 5.2;
    state.shieldT = 0;
    state.lap = 3;
    state.raceTime = 126.40;
    state.lastLap = 40.92;
    state.bestLap = 40.21;
    state.coins = 23;
    placeRivals([
      { ahead: 3050, offset: 0.66, spin: 1.15, steer: 0.6 },
      { ahead: -950, offset: -0.52, boost: 1 },
      { ahead: -1750, offset: 0.48 },
      { ahead: -2650, offset: -0.15 },
      { ahead: -3700, offset: 0.4 },
      { ahead: -4800, offset: -0.45 },
      { ahead: -5900, offset: 0.1 },
    ]);
    state.projectiles.push({
      dist: state.playerDist + 2050, offset: 0.30, speed: 9900, owner: "player", traveled: 700,
    });
    state.slicks.push({ dist: state.playerDist + 3050, offset: -0.56, owner: "player", age: 2 });
    // A coin arc sweeping across the road ahead.
    let coinIx = 0;
    for (const p of track.pickups) {
      if (p.kind !== "coin" || coinIx >= 6) continue;
      p.z = mod(state.playerDist, L) + 2100 + coinIx * 560;
      p.seg = Math.floor(p.z / SEG_LEN) % track.segments.length;
      p.offset = -0.55 + coinIx * 0.22;
      p.taken = 0;
      coinIx++;
    }
    setMessage("FINAL LAP!", 2.2);
  } else {
    // Finish: cup won, podium, standings, confetti.
    state.mode = "results";
    state.playerDist = 3 * L + 2400;
    state.playerX = 0.1;
    state.speed = 0;
    state.lap = 3;
    state.raceTime = 121.47;
    state.finalTime = 121.47;
    state.lastLap = 39.86;
    state.bestLap = 39.86;
    state.coins = 26;
    placeRivals([
      { ahead: 1750, offset: -0.4 },
      { ahead: 3100, offset: 0.42 },
      { ahead: -900, offset: 0.5 },
      { ahead: -1700, offset: -0.45 },
      { ahead: -2600, offset: 0.1 },
      { ahead: -3600, offset: -0.3 },
      { ahead: -4700, offset: 0.45 },
    ]);
    const order = [0, ...state.rivals.map((r) => RACERS.indexOf(r.racer))];
    const gaps = [0, 1.84, 3.27, 5.02, 6.48, 8.15, 10.36, 12.90];
    state.standingsLive = order.map((racerIx, i) => ({
      racer: RACERS[racerIx],
      isPlayer: racerIx === 0,
      number: racerIx === 0 ? 8 : state.rivals.find((r) => r.racer === RACERS[racerIx]).number,
      dist: state.playerDist - i * 800,
      finishLabel: i === 0 ? fmtTime(state.finalTime) : `+${gaps[i].toFixed(2)}`,
    }));
    state.rank = 1;
    for (let i = 0; i < 150; i++) spawnConfetti(true);
  }
  if (n !== 4) updateStandings();
  syncPosition();
  render(ctx, state);
}

// ----------------------------------------------------------------- boot --
const params = new URLSearchParams(window.location.search);
const shotParam = params.get("shot");
resetRace();
state.mode = "title";
state.playerDist = L * 0.17;
syncPosition();
updateStandings();

if (shotParam) {
  const map = { start: 2, play: 1, end: 4 };
  stageShot(map[shotParam] || clamp(parseInt(shotParam, 10) || 1, 1, 4));
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    render(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.__lanternBay = { state, resetRace };
