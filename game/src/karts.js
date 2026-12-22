// Emberlantern Grand Prix: the eight racers and the AI that drives seven of them.
import { pointAt } from './tracks.js';

export const RACERS = [
  { name: 'YOU', driver: 'Ember', body: '#e23b3b', helmet: '#ffd23d', skill: 1.0 },
  { name: 'MIRA', driver: 'Mira', body: '#2e86ab', helmet: '#f7f2e2', skill: 0.985 },
  { name: 'KOBO', driver: 'Kobo', body: '#f2a03d', helmet: '#2b2430', skill: 0.975 },
  { name: 'SABLE', driver: 'Sable', body: '#7b4fa6', helmet: '#ffd9a0', skill: 0.99 },
  { name: 'PIP', driver: 'Pip', body: '#3fae6a', helmet: '#ffffff', skill: 0.96 },
  { name: 'JUNO', driver: 'Juno', body: '#e86aa8', helmet: '#2e86ab', skill: 0.98 },
  { name: 'TAM', driver: 'Tam', body: '#f7f2e2', helmet: '#e23b3b', skill: 0.955 },
  { name: 'ORLO', driver: 'Orlo', body: '#33415c', helmet: '#7fe0d4', skill: 0.97 },
];

export function createKart(def, slot, isPlayer) {
  return {
    name: def.name, driver: def.driver, body: def.body, helmet: def.helmet, skill: def.skill,
    slot, isPlayer, x: 0, y: 0, angle: 0, vx: 0, vy: 0, wheelSpin: 0,
    index: 0, frac: 0, total: 0, lap: 1, position: slot + 1, finished: false, finishTime: 0,
    item: null, shieldT: 0, starT: 0, spinT: 0, boostT: 0, gustT: 0,
    drifting: false, driftDir: 0, driftCharge: 0, flame: 0, gateT: 0, onShortcut: false,
    offTrack: false, lateralPref: (slot % 2 === 0 ? -1 : 1) * (18 + slot * 5),
    aiPhase: slot * 1.37, itemTimer: 2 + slot, hitFlash: 0, bestLap: 0, lapStart: 0,
  };
}

// Staggered two-wide grid just behind the start line, player at the back: a comeback race.
export function placeOnGrid(track, karts) {
  karts.forEach((kart, i) => {
    const row = Math.floor(i / 2), side = i % 2 === 0 ? -42 : 42;
    const frac = 1 - (row + 1) * 0.0086 - (i % 2) * 0.0016;
    const p = pointAt(track, frac, side);
    kart.x = p.x; kart.y = p.y; kart.angle = Math.atan2(p.ty, p.tx);
    kart.vx = 0; kart.vy = 0; kart.index = p.index; kart.frac = frac;
    kart.total = frac - 1; kart.lap = 1; kart.position = i + 1;
  });
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// AI follows a racing line: a lookahead point on the spline with a personal lateral
// offset, braking for curvature it can see ahead and drifting the long bends.
export function aiInput(track, kart, state, dt) {
  const speed = Math.hypot(kart.vx, kart.vy);
  const look = 0.012 + speed * 0.000045;
  const weave = Math.sin(state.time * 0.55 + kart.aiPhase) * 26;
  let lateral = kart.lateralPref + weave;
  for (const puddle of state.puddles) {
    if (Math.hypot(puddle.x - kart.x, puddle.y - kart.y) < 150) lateral += puddle.x > kart.x ? -55 : 55;
  }
  const target = pointAt(track, kart.frac + look, Math.max(-62, Math.min(62, lateral)));
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angleWrap(want - kart.angle);
  const ahead = pointAt(track, kart.frac + 0.03, 0);
  const here = pointAt(track, kart.frac, 0);
  const curve = Math.abs(angleWrap(Math.atan2(ahead.ty, ahead.tx) - Math.atan2(here.ty, here.tx)));
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  // Stuck against a barrier or spun into the grass: reverse out, then rejoin.
  kart.stuckT = speed < 18 && kart.spinT <= 0 ? (kart.stuckT || 0) + dt : 0;
  if (kart.stuckT > 0.85) {
    if (kart.stuckT > 1.65) kart.stuckT = 0;
    return { steer: -steer || 1, throttle: false, brake: true, drift: false, useItem: false, skillScale: kart.skill };
  }
  const drift = curve > 0.42 && speed > 190 && Math.abs(steer) > 0.45;
  kart.itemTimer -= dt;
  let useItem = false;
  if (kart.item && kart.itemTimer <= 0) { useItem = true; kart.itemTimer = 3 + Math.random() * 5; }
  return {
    steer,
    throttle: Math.abs(diff) < 1.15 || speed < 70,
    brake: curve > 0.85 && speed > 265,
    drift,
    useItem,
    skillScale: rubberBand(kart, state),
  };
}

// Mild rubber-banding keeps the pack honest without teleporting anyone.
function rubberBand(kart, state) {
  const player = state.karts.find((k) => k.isPlayer);
  if (!player || kart.isPlayer) return kart.skill;
  const gap = kart.total - player.total;
  if (gap < -0.22) return kart.skill * 1.045;
  if (gap > 0.22) return kart.skill * 0.965;
  return kart.skill;
}

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  return sorted;
}
