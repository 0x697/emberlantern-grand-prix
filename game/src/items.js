// Emberlantern Grand Prix: six comeback items, item boxes and lantern tokens.
// Trailing racers roll stronger items; leaders roll defence. A hit spins a kart
// exactly once, a Bubble Shield eats one hit, a Star Lantern shrugs off all of them.
import { pointAt } from './tracks.js';

export const ITEMS = {
  boost: { name: 'Ember Boost', icon: '»', colour: '#ff8a3d', blurb: 'A lantern-flame surge' },
  shield: { name: 'Bubble Shield', icon: '◎', colour: '#7fe0d4', blurb: 'Eats one hit' },
  star: { name: 'Star Lantern', icon: '★', colour: '#ffd23d', blurb: 'Untouchable, and faster' },
  seeker: { name: 'Seeker Lantern', icon: '➤', colour: '#e86aa8', blurb: 'Homes on the kart ahead' },
  ink: { name: 'Ink Puddle', icon: '●', colour: '#33415c', blurb: 'Dropped behind you' },
  gust: { name: 'Gust Horn', icon: '≋', colour: '#f7f2e2', blurb: 'Spins karts beside you' },
};

const TABLES = [
  ['ink', 'shield', 'boost', 'ink', 'shield'],
  ['ink', 'boost', 'shield', 'seeker', 'gust'],
  ['boost', 'seeker', 'ink', 'gust', 'shield'],
  ['seeker', 'boost', 'gust', 'star', 'seeker'],
  ['star', 'seeker', 'boost', 'gust', 'star'],
];

export function rollItem(position, fieldSize = 8, rnd = Math.random) {
  const band = Math.min(4, Math.floor(((position - 1) / Math.max(1, fieldSize - 1)) * 5));
  const table = TABLES[band];
  return table[Math.floor(rnd() * table.length)];
}

export function makePickups(track) {
  const boxes = [];
  for (const frac of track.def.itemFracs) {
    for (const lateral of [-56, 0, 56]) {
      const p = pointAt(track, frac, lateral);
      boxes.push({ x: p.x, y: p.y, frac, lateral, active: true, respawnT: 0, spin: frac * 20 });
    }
  }
  const tokens = [];
  for (const frac of track.def.tokenFracs) {
    for (let i = -2; i <= 2; i++) {
      const p = pointAt(track, frac + i * 0.006, i * 26);
      tokens.push({ x: p.x, y: p.y, active: true, respawnT: 0 });
    }
  }
  return { boxes, tokens };
}

export function applyHit(state, kart, source) {
  if (kart.starT > 0 || kart.spinT > 0 || kart.finished) return 'shrugged';
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    state.events.push({ type: 'shield-pop', kart, source });
    return 'blocked';
  }
  kart.spinT = 1.05;
  kart.vx *= 0.25; kart.vy *= 0.25;
  kart.driftCharge = 0; kart.drifting = false;
  state.events.push({ type: 'spin', kart, source });
  return 'spun';
}

export function useItem(state, kart) {
  const item = kart.item;
  if (!item || kart.spinT > 0) return null;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  if (item === 'boost') { kart.boostT = Math.max(kart.boostT, 1.7); }
  if (item === 'shield') { kart.shieldT = 9; }
  if (item === 'star') { kart.starT = 6.5; kart.boostT = Math.max(kart.boostT, 2.5); }
  if (item === 'ink') {
    state.puddles.push({ x: kart.x - fx * 46, y: kart.y - fy * 46, owner: kart, life: 14 });
  }
  if (item === 'gust') {
    kart.gustT = 0.45;
    for (const other of state.karts) {
      if (other === kart) continue;
      if (Math.hypot(other.x - kart.x, other.y - kart.y) < 165) applyHit(state, other, 'gust');
    }
  }
  if (item === 'seeker') {
    const ahead = state.karts
      .filter((k) => k !== kart && !k.finished && k.total > kart.total)
      .sort((a, b) => a.total - b.total)[0];
    state.projectiles.push({
      x: kart.x + fx * 40, y: kart.y + fy * 40,
      vx: fx * 380, vy: fy * 380, owner: kart, target: ahead || null, life: 6,
    });
  }
  state.events.push({ type: 'item', kart, item });
  return item;
}

export function stepItems(state, dt) {
  for (const box of state.boxes) {
    box.spin += dt * 2.4;
    if (!box.active) { box.respawnT -= dt; if (box.respawnT <= 0) box.active = true; }
  }
  for (const token of state.tokens) {
    if (!token.active) { token.respawnT -= dt; if (token.respawnT <= 0) token.active = true; }
  }
  for (const kart of state.karts) {
    if (kart.finished) continue;
    for (const box of state.boxes) {
      if (box.active && !kart.item && Math.hypot(box.x - kart.x, box.y - kart.y) < 42) {
        box.active = false; box.respawnT = 6;
        kart.item = rollItem(kart.position, state.karts.length);
        kart.flame = Math.min(100, kart.flame + 6);
        state.events.push({ type: 'pickup', kart, item: kart.item });
      }
    }
    for (const token of state.tokens) {
      if (token.active && Math.hypot(token.x - kart.x, token.y - kart.y) < 36) {
        token.active = false; token.respawnT = 11;
        kart.flame = Math.min(100, kart.flame + 13);
        state.events.push({ type: 'token', kart });
      }
    }
    for (const puddle of state.puddles) {
      if (puddle.owner !== kart && Math.hypot(puddle.x - kart.x, puddle.y - kart.y) < 34) {
        if (applyHit(state, kart, 'ink') === 'spun') puddle.life = 0;
      }
    }
  }
  state.puddles = state.puddles.filter((p) => (p.life -= dt) > 0);
  for (const shot of state.projectiles) {
    shot.life -= dt;
    if (shot.target && !shot.target.finished) {
      const want = Math.atan2(shot.target.y - shot.y, shot.target.x - shot.x);
      const now = Math.atan2(shot.vy, shot.vx);
      let diff = want - now;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
      const speed = Math.min(560, Math.hypot(shot.vx, shot.vy) + 260 * dt);
      shot.vx = Math.cos(now + turn) * speed;
      shot.vy = Math.sin(now + turn) * speed;
      if (Math.hypot(shot.target.x - shot.x, shot.target.y - shot.y) < 40) {
        applyHit(state, shot.target, 'seeker');
        shot.life = 0;
      }
    }
    shot.x += shot.vx * dt; shot.y += shot.vy * dt;
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);
}
