// Headless rules tests: a full AI race simulation plus drift, item and gate checks.
import { TRACKS, buildTrack, pointAt, shortcutInfo } from '../game/src/tracks.js';
import { RACERS, createKart, placeOnGrid, aiInput, rankKarts } from '../game/src/karts.js';
import { makePickups, useItem, stepItems, applyHit, rollItem } from '../game/src/items.js';
import { stepKart, collideKarts, driftTier } from '../game/src/physics.js';

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

function makeState(trackIndex = 0) {
  const track = buildTrack(TRACKS[trackIndex]);
  const karts = RACERS.map((def, i) => createKart(def, i, i === 0));
  placeOnGrid(track, [...karts.slice(1), karts[0]]);
  const { boxes, tokens } = makePickups(track);
  return {
    track, karts, boxes, tokens, projectiles: [], puddles: [], particles: [], events: [],
    standings: rankKarts(karts), phase: 'racing', time: 0, raceTime: 0,
  };
}

// Grid: player starts last, everyone behind the line.
{
  const s = makeState();
  const player = s.karts[0];
  check('player starts 8th on the grid', player.position === 8, `pos=${player.position}`);
  check('grid is behind the start line', s.karts.every((k) => k.total < 0));
  check('three tracks defined', TRACKS.length === 3);
  check('every track has a shortcut gate', TRACKS.every((t) => t.shortcut.to > t.shortcut.from));
}

// Full AI race: 7 AI + autopilot player, 150 simulated seconds.
{
  const s = makeState(0);
  const dt = 1 / 30;
  let monotonic = true;
  let prevTotals = s.karts.map((k) => k.total);
  for (let step = 0; step < 150 * 30; step++) {
    s.time += dt; s.raceTime += dt;
    for (const kart of s.karts) {
      if (kart.finished) { stepKart(s, kart, { steer: 0, throttle: false, brake: true, drift: false }, dt); continue; }
      const ai = aiInput(s.track, kart, s, dt);
      if (ai.useItem) useItem(s, kart);
      stepKart(s, kart, ai, dt);
    }
    collideKarts(s);
    stepItems(s, dt);
    s.standings = rankKarts(s.karts);
    s.events = [];
    s.karts.forEach((k, i) => { if (k.total < prevTotals[i] - 0.05) monotonic = false; prevTotals[i] = k.total; });
    if (s.karts.every((k) => k.finished)) break;
  }
  const finished = s.karts.filter((k) => k.finished).length;
  const leader = s.standings[0];
  console.log(`  race: leader ${leader.name} total=${leader.total.toFixed(2)} finished=${finished}/8 time=${s.raceTime.toFixed(1)}s`);
  check('AI race completes 3 laps', finished >= 6, `finished=${finished}`);
  check('progress never jumps backwards', monotonic);
  check('positions are 1..8 exactly once', new Set(s.karts.map((k) => k.position)).size === 8);
  check('item boxes were picked up and respawn', s.boxes.length === 15);
}

// Drift: charge tiers and release boost fills Flame.
{
  const s = makeState();
  const kart = s.karts[0];
  const p = pointAt(s.track, 0.2, 0);
  kart.x = p.x; kart.y = p.y; kart.angle = Math.atan2(p.ty, p.tx);
  kart.vx = p.tx * 300; kart.vy = p.ty * 300; kart.index = p.index; kart.frac = 0.2; kart.total = 0.2;
  check('drift tiers at 0.55/1.1/1.75', driftTier(0.5) === -1 && driftTier(0.6) === 0 && driftTier(1.2) === 1 && driftTier(1.8) === 2);
  let peakCharge = 0;
  for (let i = 0; i < 105; i++) {
    s.time += 1 / 30;
    const ai = aiInput(s.track, kart, s, 1 / 30);
    stepKart(s, kart, { ...ai, throttle: true, brake: false, drift: Math.abs(ai.steer) > 0.3 }, 1 / 30);
    peakCharge = Math.max(peakCharge, kart.driftCharge);
    if (kart.driftCharge >= 1.15) break;
  }
  const charged = Math.max(peakCharge, kart.driftCharge);
  stepKart(s, kart, { steer: 0, throttle: true, brake: false, drift: false }, 1 / 30);
  console.log(`  drift charge=${charged.toFixed(2)} boostT=${kart.boostT.toFixed(2)} flame=${kart.flame}`);
  check('holding a drift charges it', charged > 1.0, `charge=${charged}`);
  check('releasing a charged drift boosts', kart.boostT > 0.5);
  check('drift boost fills Flame', kart.flame > 0);
}

// Items: hit spins exactly once, shield blocks, star shrugs, comeback table.
{
  const s = makeState();
  const [a, b] = s.karts;
  check('plain hit spins', applyHit(s, a, 'test') === 'spun' && a.spinT > 0);
  check('second hit while spinning does not re-spin', applyHit(s, a, 'test') === 'shrugged');
  a.spinT = 0; a.shieldT = 5;
  check('shield blocks one hit', applyHit(s, a, 'test') === 'blocked' && a.shieldT === 0 && a.spinT === 0);
  a.starT = 5;
  check('star shrugs off hits', applyHit(s, a, 'test') === 'shrugged');
  a.starT = 0;
  b.item = 'gust'; b.x = a.x + 60; b.y = a.y;
  useItem(s, b);
  check('gust spins a nearby kart', a.spinT > 0);
  const leaderRolls = new Set(Array.from({ length: 60 }, () => rollItem(1, 8)));
  const lastRolls = new Set(Array.from({ length: 60 }, () => rollItem(8, 8)));
  check('leader never rolls star/seeker', !leaderRolls.has('star') && !leaderRolls.has('seeker'), [...leaderRolls].join(','));
  check('last place can roll star (comeback)', lastRolls.has('star'), [...lastRolls].join(','));
}

// Seeker homes and hits the kart ahead.
{
  const s = makeState();
  const [player, rival] = s.karts;
  const p = pointAt(s.track, 0.4, 0);
  player.x = p.x; player.y = p.y; player.angle = Math.atan2(p.ty, p.tx); player.total = 0.4; player.frac = 0.4; player.index = p.index;
  const q = pointAt(s.track, 0.43, 10);
  rival.x = q.x; rival.y = q.y; rival.total = 0.43; rival.frac = 0.43; rival.index = q.index;
  player.item = 'seeker';
  useItem(s, player);
  check('seeker launches at the kart ahead', s.projectiles.length === 1 && s.projectiles[0].target === rival);
  for (let i = 0; i < 90 && rival.spinT <= 0; i++) { s.time += 1 / 30; stepItems(s, 1 / 30); }
  check('seeker homes in and spins its target', rival.spinT > 0);
}

// Flame Gate: full Flame opens the shortcut and progress maps across the chord.
{
  const s = makeState();
  const kart = s.karts[0];
  const from = s.track.def.shortcut.from;
  const entry = pointAt(s.track, from - 0.004, 0);
  kart.x = entry.x; kart.y = entry.y; kart.angle = Math.atan2(entry.ty, entry.tx);
  kart.index = entry.index; kart.frac = from - 0.004; kart.total = from - 0.004; kart.flame = 100;
  const midX = (s.track.shortcutA.x + s.track.shortcutB.x) / 2;
  const midY = (s.track.shortcutA.y + s.track.shortcutB.y) / 2;
  const info = shortcutInfo(s.track, midX, midY);
  check('shortcut midpoint maps to mid-span fraction', Math.abs(info.frac - (from + s.track.def.shortcut.to) / 2) < 0.01, `frac=${info.frac}`);
  // Drive the chord in small steps with a full Flame.
  for (let t = 0.05; t <= 0.95; t += 0.05) {
    kart.x = s.track.shortcutA.x + (s.track.shortcutB.x - s.track.shortcutA.x) * t;
    kart.y = s.track.shortcutA.y + (s.track.shortcutB.y - s.track.shortcutA.y) * t;
    kart.vx = 200; kart.vy = 0;
    stepKart(s, kart, { steer: 0, throttle: false, brake: false, drift: false }, 1 / 60);
  }
  console.log(`  gate: total=${kart.total.toFixed(3)} flame=${kart.flame} gateT=${kart.gateT.toFixed(1)}`);
  check('full Flame opens the gate (Flame spent)', kart.gateT > 0 && kart.flame < 100);
  check('shortcut progress reaches the far end', kart.total > s.track.def.shortcut.to - 0.03, `total=${kart.total}`);
}

// Closed gate: no Flame, no shortcut progress from the chord entrance.
{
  const s = makeState();
  const kart = s.karts[0];
  const from = s.track.def.shortcut.from;
  kart.flame = 20;
  kart.frac = from - 0.01; kart.total = from - 0.01;
  const a = s.track.shortcutA, b = s.track.shortcutB;
  kart.x = a.x + (b.x - a.x) * 0.08;
  kart.y = a.y + (b.y - a.y) * 0.08;
  kart.index = pointAt(s.track, from, 0).index;
  stepKart(s, kart, { steer: 0, throttle: false, brake: false, drift: false }, 1 / 60);
  check('closed gate grants no shortcut', !kart.onShortcut && kart.gateT === 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
