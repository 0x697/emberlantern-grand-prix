// Emberlantern Grand Prix: deterministic screenshot scenes (?shot=grid|drift|gate|finish).
// Each scene is the real game state, posed so the cover shows the grid, the start
// line, item boxes, the lap counter and the Flame meter in one readable frame.
import { pointAt } from './tracks.js';
import { rankKarts } from './karts.js';

function place(state, kart, frac, lateral, lapBase, speed = 0) {
  const p = pointAt(state.track, frac, lateral);
  kart.x = p.x; kart.y = p.y;
  kart.angle = Math.atan2(p.ty, p.tx);
  kart.vx = p.tx * speed; kart.vy = p.ty * speed;
  kart.index = p.index; kart.frac = ((frac % 1) + 1) % 1;
  kart.total = lapBase + kart.frac;
  kart.lap = Math.min(state.track.def.laps, lapBase + 1);
  kart.lapStart = 0;
}

export function setupShot(state, name) {
  const player = state.karts.find((k) => k.isPlayer);
  const ai = state.karts.filter((k) => !k.isPlayer);
  state.phase = 'racing';
  state.raceTime = 31.4;
  state.banner = ''; state.bannerT = 0; state.toast = ''; state.toastT = 0;

  if (name === 'grid') {
    state.raceTime = 0;
    state.banner = 'GO!';
    state.bannerT = 2;
    player.flame = 24;
    const centre = pointAt(state.track, 0.995, 0);
    state.shotCamera = { x: centre.x, y: centre.y, zoom: 0.8 };
  }

  if (name === 'drift') {
    const base = 0.505;
    place(state, ai[0], base + 0.024, -34, 1, 300);
    place(state, ai[1], base + 0.013, 38, 1, 296);
    place(state, player, base, -12, 1, 318);
    place(state, ai[2], base - 0.022, 44, 1, 292);
    place(state, ai[3], base - 0.04, -48, 1, 288);
    place(state, ai[4], base - 0.062, 12, 1, 284);
    place(state, ai[5], base - 0.055, 8, 1, 302);
    place(state, ai[6], base - 0.075, -20, 1, 280);
    player.angle += 0.42;
    player.drifting = true;
    player.driftCharge = 2.3;
    player.flame = 74;
    player.item = 'seeker';
    ai[2].shieldT = 6;
    state.banner = 'LAP 2';
    state.bannerT = 2;
    state.toast = 'Drift Ember charged: release SHIFT to boost';
    state.toastT = 3;
    state.shotCamera = { x: player.x + 90, y: player.y - 30, zoom: 0.92 };
    spawnConfetti(state, player.x, player.y, 26, ['#c86bff', '#ff9a3d', '#57b6ff']);
  }

  if (name === 'gate') {
    const from = state.track.def.shortcut.from;
    place(state, ai[0], from + 0.02, 30, 1, 298);
    place(state, player, from - 0.009, -6, 1, 322);
    place(state, ai[1], from - 0.04, 46, 1, 290);
    place(state, ai[2], from - 0.062, -44, 1, 286);
    place(state, ai[3], from - 0.09, 10, 1, 282);
    place(state, ai[4], from - 0.085, -20, 1, 300);
    place(state, ai[5], from - 0.105, 30, 1, 278);
    place(state, ai[6], from - 0.125, -14, 1, 274);
    player.flame = 100;
    player.boostT = 1.2;
    player.item = 'shield';
    state.toast = 'Flame full: the shortcut gate is open';
    state.toastT = 3;
    const gate = state.track.shortcutA;
    state.shotCamera = { x: gate.x + (player.x - gate.x) * 0.32, y: gate.y + (player.y - gate.y) * 0.32, zoom: 0.92 };
  }

  if (name === 'finish') {
    const order = [player, ai[0], ai[1], ai[2], ai[3], ai[4], ai[5], ai[6]];
    order.forEach((kart, i) => {
      place(state, kart, 0.012 - i * 0.014, (i % 2 ? 40 : -40), 2, 240 - i * 14);
      kart.finished = i < 5;
      kart.finishTime = 64.8 + i * 1.9;
      kart.total = 3 - i * 0.03;
      kart.bestLap = 20.4 + i * 0.7;
    });
    player.flame = 86;
    player.item = null;
    state.phase = 'results';
    state.raceTime = 64.8;
    state.shotCamera = { x: player.x, y: player.y - 40, zoom: 0.85 };
    spawnConfetti(state, player.x, player.y - 60, 130, ['#ffd23d', '#ff7a59', '#7fe0d4', '#e86aa8', '#f7f2e2']);
  }

  state.standings = rankKarts(state.karts);
  return state;
}

export function spawnConfetti(state, x, y, count, colours) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 7) * 0.3;
    const speed = 60 + (i % 11) * 22;
    state.particles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 90,
      r: 3 + (i % 4), colour: colours[i % colours.length],
      life: 1.6 + (i % 5) * 0.35, maxLife: 2.6,
    });
  }
}
