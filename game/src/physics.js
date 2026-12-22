// Emberlantern Grand Prix: arcade kart physics with intentful drifting.
// Hold drift through a bend to charge sparks (blue, orange, violet); releasing
// pays out a boost and fills the Flame meter that opens the shortcut gate.
import { nearestOnTrack, shortcutInfo } from './tracks.js';
import { applyHit } from './items.js';

export const DRIFT_TIERS = [
  { at: 0.55, colour: '#57b6ff', boost: 0.8, name: 'Spark' },
  { at: 1.1, colour: '#ff9a3d', boost: 1.5, name: 'Flame' },
  { at: 1.75, colour: '#c86bff', boost: 2.4, name: 'Ember' },
];

export function driftTier(charge) {
  let tier = -1;
  DRIFT_TIERS.forEach((t, i) => { if (charge >= t.at) tier = i; });
  return tier;
}

export function stepKart(state, kart, input, dt) {
  const track = state.track;
  kart.hitFlash = Math.max(0, kart.hitFlash - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.starT = Math.max(0, kart.starT - dt);
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.gustT = Math.max(0, kart.gustT - dt);
  kart.gateT = Math.max(0, kart.gateT - dt);

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let forwardSpeed = kart.vx * fx + kart.vy * fy;
  const speed = Math.hypot(kart.vx, kart.vy);

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += 11 * dt;
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    updateProgress(state, kart);
    return;
  }

  const wasDrifting = kart.drifting;
  kart.drifting = Boolean(input.drift && Math.abs(input.steer) > 0.25 && forwardSpeed > 118);
  if (kart.drifting && !wasDrifting) kart.driftDir = Math.sign(input.steer);
  if (kart.drifting) {
    kart.driftCharge += dt * (1.15 + Math.abs(input.steer) * 0.8);
  } else if (wasDrifting) {
    const tier = driftTier(kart.driftCharge);
    if (tier >= 0) {
      kart.boostT = Math.max(kart.boostT, DRIFT_TIERS[tier].boost);
      kart.flame = Math.min(100, kart.flame + 14 + tier * 10);
      state.events.push({ type: 'drift-boost', kart, tier });
    }
    kart.driftCharge = 0;
  }

  const steerRate = (kart.drifting ? 2.55 : 2.05) * Math.max(0.55, Math.min(1, Math.abs(forwardSpeed) / 130));
  kart.angle += input.steer * steerRate * dt * (forwardSpeed < -5 ? -1 : 1);

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  const skill = input.skillScale || kart.skill || 1;
  let maxSpeed = 338 * skill;
  if (kart.boostT > 0) maxSpeed = 472;
  if (kart.starT > 0) maxSpeed = Math.max(maxSpeed, 408);
  if (kart.offTrack && kart.boostT <= 0) maxSpeed = Math.min(maxSpeed, 158);

  if (input.throttle && forwardSpeed < maxSpeed) {
    const accel = kart.boostT > 0 ? 430 : 300;
    kart.vx += nfx * accel * dt; kart.vy += nfy * accel * dt;
  }
  if (input.brake) {
    if (forwardSpeed > 24) { kart.vx -= nfx * 420 * dt; kart.vy -= nfy * 420 * dt; }
    else if (forwardSpeed > -115) { kart.vx -= nfx * 190 * dt; kart.vy -= nfy * 190 * dt; }
  }

  // Grip: kill sideways velocity. Drifting keeps the slide, which is the whole feel.
  forwardSpeed = kart.vx * nfx + kart.vy * nfy;
  const lateralX = kart.vx - nfx * forwardSpeed;
  const lateralY = kart.vy - nfy * forwardSpeed;
  const grip = kart.drifting ? 2.1 : 9.5;
  const keep = Math.exp(-grip * dt);
  kart.vx = nfx * forwardSpeed + lateralX * keep;
  kart.vy = nfy * forwardSpeed + lateralY * keep;

  const drag = kart.offTrack ? 1.15 : 0.32;
  const dragKeep = Math.exp(-drag * dt * (forwardSpeed > maxSpeed ? 3.2 : 1));
  kart.vx *= dragKeep; kart.vy *= dragKeep;

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += (forwardSpeed * dt) / 9;
  if (speed > 40 && kart.starT > 0) kart.flame = Math.min(100, kart.flame + dt * 2);
  updateProgress(state, kart);
}

// Progress is accumulated from wrapped fraction deltas, so reversing over the line
// or cutting a corner cannot invent a lap. The shortcut chord maps onto its span.
export function updateProgress(state, kart) {
  const track = state.track;
  const near = nearestOnTrack(track, kart.x, kart.y, kart.index);
  const cut = shortcutInfo(track, kart.x, kart.y);
  const gateOpen = kart.gateT > 0 || kart.flame >= 100;
  let frac = near.frac;
  let dist = near.dist;
  kart.onShortcut = false;

  if (cut.dist < track.width / 2 && cut.t > 0.02 && cut.t < 0.98 && cut.dist < near.dist) {
    if (gateOpen || kart.total % 1 > track.def.shortcut.from) {
      if (kart.flame >= 100 && kart.gateT <= 0) {
        kart.flame = 38;
        kart.gateT = 9;
        state.events.push({ type: 'gate', kart });
      }
      frac = cut.frac;
      dist = cut.dist;
      kart.onShortcut = true;
    }
  }

  // A closed Flame Gate is a wall of lanterns at the chord entrance.
  if (!gateOpen && cut.t < 0.16 && cut.dist < track.width / 2 && near.dist > track.width / 2 - 6) {
    const push = (track.width / 2 - cut.dist) * 0.6 + 2;
    const dx = kart.x - cut.x, dy = kart.y - cut.y, m = Math.hypot(dx, dy) || 1;
    kart.x += (dx / m) * push; kart.y += (dy / m) * push;
    kart.vx *= 0.55; kart.vy *= 0.55;
    if (kart.isPlayer) state.events.push({ type: 'gate-closed', kart });
  }

  // Soft outer barrier keeps karts in the world without invisible walls on the road.
  const limit = track.width / 2 + 118;
  if (dist > limit && !kart.onShortcut) {
    const p = near.point;
    const dx = kart.x - p.x, dy = kart.y - p.y, m = Math.hypot(dx, dy) || 1;
    kart.x = p.x + (dx / m) * limit;
    kart.y = p.y + (dy / m) * limit;
    kart.vx *= 0.7; kart.vy *= 0.7;
    dist = limit;
  }

  kart.offTrack = dist > track.width / 2 - 8;
  kart.index = near.index;
  let delta = frac - kart.frac;
  if (delta > 0.5) delta -= 1;
  if (delta < -0.5) delta += 1;
  delta = Math.max(-0.02, Math.min(0.02, delta));
  const beforeLap = Math.floor(kart.total) + 1;
  kart.total += delta;
  kart.frac = frac;
  kart.lap = Math.max(1, Math.min(track.def.laps, Math.floor(kart.total) + 1));
  if (Math.floor(kart.total) + 1 > beforeLap && !kart.finished) {
    const lapTime = state.time - kart.lapStart;
    if (kart.lapStart > 0 && (kart.bestLap === 0 || lapTime < kart.bestLap)) kart.bestLap = lapTime;
    kart.lapStart = state.time;
    state.events.push({ type: 'lap', kart, lap: Math.floor(kart.total) + 1 });
  }
  if (!kart.finished && kart.total >= track.def.laps) {
    kart.finished = true;
    kart.finishTime = state.time;
    state.events.push({ type: 'finish', kart });
  }
}

export function collideKarts(state) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d > 46) continue;
      const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      if (a.starT > 0 && b.starT <= 0) applyHit(state, b, 'star');
      if (b.starT > 0 && a.starT <= 0) applyHit(state, a, 'star');
      const bounce = 46;
      a.vx -= ux * bounce; a.vy -= uy * bounce;
      b.vx += ux * bounce; b.vy += uy * bounce;
    }
  }
}
