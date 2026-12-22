// Emberlantern Grand Prix: race state machine and main loop.
// Menu (pick one of 3 tracks) -> countdown on the grid -> 3 laps against 7 AI
// karts with items, drift boosts and a Flame Gate shortcut -> results podium.
import { TRACKS, buildTrack } from './tracks.js';
import { RACERS, createKart, placeOnGrid, aiInput, rankKarts } from './karts.js';
import { makePickups, useItem, stepItems, ITEMS } from './items.js';
import { stepKart, collideKarts } from './physics.js';
import { drawWorld, makeCamera } from './render.js';
import { drawHud, drawMenu, drawResults, ordinal } from './hud.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { setupShot, spawnConfetti } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const WIDTH = 1280, HEIGHT = 720;
canvas.width = WIDTH;
canvas.height = HEIGHT;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const sound = new SoundBank();

export function createState(trackIndex = 0) {
  const track = buildTrack(TRACKS[trackIndex]);
  const karts = RACERS.map((def, i) => createKart(def, i, i === 0));
  placeOnGrid(track, [...karts.slice(1), karts[0]]);
  const { boxes, tokens } = makePickups(track);
  return {
    track, trackIndex, karts, boxes, tokens,
    projectiles: [], puddles: [], particles: [], events: [],
    standings: rankKarts(karts),
    phase: 'menu', time: 0, raceTime: 0, countdownT: 0, countdownStep: 4,
    banner: '', bannerT: 0, toast: '', toastT: 0,
    camera: null, shotCamera: null, paused: false, finishedAt: 0,
  };
}

let state = createState(0);
if (shotName) {
  state = createState(0);
  setupShot(state, shotName);
  state.frozen = true;
}

function startRace() {
  const index = state.trackIndex;
  state = createState(index);
  state.phase = 'countdown';
  state.countdownT = 3.6;
  state.countdownStep = 4;
  sound.unlock();
  sound.click();
}

function showBanner(text, seconds = 1.8) { state.banner = text; state.bannerT = seconds; }
function showToast(text, seconds = 2.6) { state.toast = text; state.toastT = seconds; }

const input = new Input(canvas, (key) => {
  sound.unlock();
  if (state.frozen) return;
  if (key === 'm') { showToast(sound.toggleMute() ? 'Sound off' : 'Sound on'); return; }
  if (state.phase === 'menu') {
    if (key === '1' || key === '2' || key === '3') { state = createState(Number(key) - 1); sound.click(); }
    if (key === 'enter' || key === ' ') startRace();
    if (key === 'click') handleMenuClick();
    return;
  }
  if (state.phase === 'results') {
    if (key === 'r' || key === 'enter') startRace();
    if (key === 'escape') state = createState(state.trackIndex);
    if (key === 'click') handleResultsClick();
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (key === 'escape' && state.paused) { state = createState(state.trackIndex); return; }
    state.paused = !state.paused;
    showToast(state.paused ? 'Paused: P resumes, ESC quits to tracks' : 'Go!');
    return;
  }
  if (key === 'r') { startRace(); return; }
  if ((key === 'e' || key === 'click') && state.phase === 'racing' && !state.paused) {
    const player = state.karts.find((k) => k.isPlayer);
    if (player.item) useItem(state, player);
  }
});

function handleMenuClick() {
  const { x, y } = input.mouse;
  TRACKS.forEach((track, i) => {
    const w = 348, h = 168, cx = WIDTH / 2 - (w * 3 + 36) / 2 + i * (w + 18), cy = 286;
    if (x >= cx && x <= cx + w && y >= cy && y <= cy + h) { state = createState(i); sound.click(); }
  });
  if (x >= WIDTH / 2 - 190 && x <= WIDTH / 2 + 190 && y >= 492 && y <= 558) startRace();
}

function handleResultsClick() {
  const { x, y } = input.mouse;
  const top = HEIGHT / 2 - 280;
  if (y >= top + 494 && y <= top + 542) {
    if (x >= WIDTH / 2 - 260 && x <= WIDTH / 2 - 20) startRace();
    if (x >= WIDTH / 2 + 20 && x <= WIDTH / 2 + 260) state = createState(state.trackIndex);
  }
}

function handleEvents() {
  for (const event of state.events) {
    const player = state.karts.find((k) => k.isPlayer);
    if (event.type === 'pickup' && event.kart.isPlayer) {
      sound.pickup();
      showToast(`${ITEMS[event.item].name}: ${ITEMS[event.item].blurb} (E)`);
    }
    if (event.type === 'token' && event.kart.isPlayer) {
      sound.token();
      if (player.flame >= 100) showToast('Flame full: take the shortcut gate!');
    }
    if (event.type === 'drift-boost' && event.kart.isPlayer) sound.boost(event.tier);
    if (event.type === 'item' && event.kart.isPlayer) {
      if (event.item === 'boost' || event.item === 'star') sound.boost(2);
      showToast(ITEMS[event.item].name + '!');
    }
    if (event.type === 'spin' && event.kart.isPlayer) { sound.spin(); showToast('Spun out!'); }
    if (event.type === 'shield-pop' && event.kart.isPlayer) { sound.shieldPop(); showToast('Shield ate the hit'); }
    if (event.type === 'gate' && event.kart.isPlayer) { sound.gate(); showBanner('SHORTCUT!', 1.4); }
    if (event.type === 'gate-closed' && event.kart.isPlayer && state.toastT <= 0) {
      sound.gateClosed();
      showToast(`Flame Gate needs Flame 100, you have ${Math.floor(player.flame)}`);
    }
    if (event.type === 'lap' && event.kart.isPlayer) {
      const laps = state.track.def.laps;
      if (event.lap === laps) { sound.lap(true); showBanner('FINAL LAP!', 2); }
      else if (event.lap <= laps) { sound.lap(false); showBanner(`LAP ${event.lap}`, 1.6); }
    }
    if (event.type === 'finish') {
      spawnConfetti(state, event.kart.x, event.kart.y - 30, 70, ['#ffd23d', '#ff7a59', '#7fe0d4', '#f7f2e2']);
      if (event.kart.isPlayer) {
        state.finishedAt = state.time;
        sound.finish(event.kart.position === 1);
        showBanner(event.kart.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(event.kart.position).toUpperCase()}`, 3);
      }
    }
  }
  state.events = [];
}

function step(dt) {
  state.time += dt;
  if (!state.frozen) {
    state.bannerT = Math.max(0, state.bannerT - dt);
    state.toastT = Math.max(0, state.toastT - dt);
  }
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.frozen || state.paused) return;

  if (state.phase === 'countdown') {
    state.countdownT -= dt;
    const stepNow = Math.ceil(state.countdownT - 0.6);
    if (stepNow !== state.countdownStep && stepNow >= 0) {
      state.countdownStep = stepNow;
      if (stepNow > 0) { showBanner(`${stepNow}`, 0.9); sound.countdown(false); }
      else { showBanner('GO!', 1.1); sound.countdown(true); state.phase = 'racing'; }
    }
    return;
  }
  if (state.phase !== 'racing') return;

  state.raceTime += dt;
  const playerInput = input.read();
  for (const kart of state.karts) {
    if (kart.finished) {
      stepKart(state, kart, { steer: 0, throttle: false, brake: true, drift: false }, dt);
      continue;
    }
    if (kart.isPlayer) {
      stepKart(state, kart, playerInput, dt);
    } else {
      const ai = aiInput(state.track, kart, state, dt);
      if (ai.useItem) useItem(state, kart);
      stepKart(state, kart, ai, dt);
    }
  }
  collideKarts(state);
  stepItems(state, dt);
  state.standings = rankKarts(state.karts);
  handleEvents();

  const player = state.karts.find((k) => k.isPlayer);
  if (player.finished && state.time - state.finishedAt > 2.4) state.phase = 'results';
  // Safety net: a race always ends, even if the player parks.
  if (state.raceTime > 420) state.phase = 'results';
}

function draw() {
  const cam = makeCamera(state, WIDTH, HEIGHT);
  drawWorld(ctx, state, cam);
  if (state.phase === 'menu') drawMenu(ctx, state, WIDTH, HEIGHT);
  else {
    drawHud(ctx, state, WIDTH, HEIGHT);
    if (state.phase === 'results') drawResults(ctx, state, WIDTH, HEIGHT);
    if (state.paused) {
      ctx.fillStyle = 'rgba(18,13,32,0.55)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#f7f2e2';
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', WIDTH / 2, HEIGHT / 2);
    }
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  sound.update(dt, state);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
