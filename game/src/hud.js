// Emberlantern Grand Prix: HUD, menu, countdown and results screens.
// The lap counter, position, item slot and Flame meter stay readable at a glance,
// shrunk to contact-sheet size as well as full screen.
import { ITEMS } from './items.js';
import { TRACKS } from './tracks.js';
import { roundRect, drawLantern } from './render.js';
import { driftTier, DRIFT_TIERS } from './physics.js';

export function formatTime(seconds) {
  if (!seconds || seconds < 0) return '0:00.0';
  const m = Math.floor(seconds / 60), s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

function panel(ctx, x, y, w, h, fill = 'rgba(26,20,40,0.82)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.45)';
  ctx.lineWidth = 2; ctx.stroke();
}

export function drawHud(ctx, state, width, height) {
  const player = state.karts.find((k) => k.isPlayer);
  const laps = state.track.def.laps;
  // Lap and race clock, top left
  panel(ctx, 18, 16, 196, 82);
  ctx.fillStyle = '#ffb84d';
  ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('LAP', 34, 42);
  ctx.fillStyle = '#f7f2e2';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(`${Math.min(player.lap, laps)}/${laps}`, 84, 52);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#cfc6e8';
  ctx.fillText(formatTime(state.raceTime), 34, 84);
  if (player.bestLap) ctx.fillText(`best ${formatTime(player.bestLap)}`, 112, 84);
  // Position, top centre
  panel(ctx, width / 2 - 118, 16, 236, 82);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7f2e2';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(`${ordinal(player.position)}`, width / 2 - 34, 62);
  ctx.fillStyle = '#ffb84d';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText('/ 8', width / 2 + 52, 62);
  ctx.fillStyle = '#cfc6e8';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(state.track.def.name.toUpperCase(), width / 2, 88);
  drawStandings(ctx, state);
  drawMinimap(ctx, state, width);
  drawFlameMeter(ctx, state, player, height);
  drawItemSlot(ctx, state, player, width, height);
  drawSpeed(ctx, player, width, height);
  if (state.banner && state.bannerT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.bannerT);
    ctx.textAlign = 'center';
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(26,20,40,0.9)';
    ctx.strokeText(state.banner, width / 2, height * 0.34);
    ctx.fillStyle = '#ffd23d';
    ctx.fillText(state.banner, width / 2, height * 0.34);
    ctx.restore();
  }
  if (state.toast && state.toastT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.toastT * 1.6);
    ctx.font = '800 20px system-ui, sans-serif';
    const w = ctx.measureText(state.toast).width + 44;
    panel(ctx, width / 2 - w / 2, height - 74, w, 42);
    ctx.fillStyle = '#f7f2e2'; ctx.textAlign = 'center';
    ctx.fillText(state.toast, width / 2, height - 46);
    ctx.restore();
  }
}

function drawStandings(ctx, state) {
  panel(ctx, 18, 112, 150, 8 * 25 + 16);
  ctx.textAlign = 'left';
  state.standings.forEach((kart, i) => {
    const y = 140 + i * 25;
    ctx.fillStyle = kart.body;
    roundRect(ctx, 30, y - 13, 16, 16, 4); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd23d' : '#f7f2e2';
    ctx.font = `${kart.isPlayer ? '900' : '700'} 15px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}. ${kart.name}`, 54, y);
    if (kart.finished) { ctx.fillStyle = '#7fe0d4'; ctx.fillText('🏁', 132, y); }
  });
}

function drawMinimap(ctx, state, width) {
  const w = 212, h = 164, x = width - w - 18, y = 16;
  panel(ctx, x, y, w, h);
  const line = state.track.line;
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of line) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const scale = Math.min((w - 28) / (maxX - minX), (h - 28) / (maxY - minY));
  const mx = (px) => x + w / 2 + (px - (minX + maxX) / 2) * scale;
  const my = (py) => y + h / 2 + (py - (minY + maxY) / 2) * scale;
  ctx.beginPath();
  line.forEach((p, i) => { if (i === 0) ctx.moveTo(mx(p.x), my(p.y)); else ctx.lineTo(mx(p.x), my(p.y)); });
  ctx.closePath();
  ctx.strokeStyle = '#f7f2e2'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#3d4149'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 3; ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(mx(state.track.shortcutA.x), my(state.track.shortcutA.y));
  ctx.lineTo(mx(state.track.shortcutB.x), my(state.track.shortcutB.y));
  ctx.stroke(); ctx.setLineDash([]);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(mx(kart.x), my(kart.y), kart.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = kart.isPlayer ? '#ffd23d' : '#241d33'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawFlameMeter(ctx, state, player, height) {
  const x = 18, y = height - 104, w = 300, h = 86;
  panel(ctx, x, y, w, h);
  drawLantern(ctx, x + 34, y + 40, 17, player.flame >= 100 ? '#ffd23d' : '#ffb84d', state.time);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffb84d';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('FLAME', x + 62, y + 30);
  ctx.fillStyle = player.flame >= 100 ? '#ffd23d' : '#cfc6e8';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(player.flame >= 100 ? 'GATE READY: take the shortcut!' : 'drift + lanterns fill it', x + 122, y + 30);
  ctx.fillStyle = 'rgba(247,242,226,0.16)';
  roundRect(ctx, x + 62, y + 42, w - 84, 18, 9); ctx.fill();
  const grad = ctx.createLinearGradient(x + 62, 0, x + w - 22, 0);
  grad.addColorStop(0, '#ff6a2a'); grad.addColorStop(0.6, '#ffb84d'); grad.addColorStop(1, '#ffd23d');
  ctx.fillStyle = grad;
  if (player.flame > 0) { roundRect(ctx, x + 62, y + 42, (w - 84) * player.flame / 100, 18, 9); ctx.fill(); }
  const tier = driftTier(player.driftCharge);
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = tier >= 0 ? DRIFT_TIERS[tier].colour : '#8a7f9e';
  ctx.fillText(player.drifting
    ? (tier >= 0 ? `DRIFT ${DRIFT_TIERS[tier].name.toUpperCase()} — release to boost!` : 'DRIFTING… keep holding')
    : 'SHIFT / SPACE drift · E item', x + 62, y + 78);
}

function drawItemSlot(ctx, state, player, width, height) {
  const s = 104, x = width - s - 18, y = height - s - 18;
  panel(ctx, x, y, s, s, player.item ? 'rgba(64,44,20,0.9)' : 'rgba(26,20,40,0.82)');
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.colour;
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(item.icon, x + s / 2, y + 54);
    ctx.fillStyle = '#f7f2e2';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(item.name.toUpperCase(), x + s / 2, y + 78);
    ctx.fillStyle = '#ffd23d';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText('E / CLICK', x + s / 2, y + 96);
  } else {
    ctx.fillStyle = 'rgba(247,242,226,0.35)';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText('?', x + s / 2, y + 56);
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText('ITEM BOX', x + s / 2, y + 82);
  }
  void state;
}

function drawSpeed(ctx, player, width, height) {
  const kmh = Math.round(Math.hypot(player.vx, player.vy) * 0.42);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f7f2e2';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`${kmh}`, width - 140, height - 34);
  ctx.fillStyle = '#ffb84d';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText('km/h', width - 140, height - 16);
}

export function drawMenu(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(18,13,32,0.55)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  for (let i = 0; i < 9; i++) {
    drawLantern(ctx, 90 + i * ((width - 180) / 8), 64 + Math.sin(state.time * 1.6 + i) * 7, 20,
      ['#ffb84d', '#ff7a59', '#ffd23d', '#e86aa8'][i % 4], state.time);
  }
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(26,20,40,0.95)';
  ctx.strokeText('EMBERLANTERN', width / 2, 168);
  const grad = ctx.createLinearGradient(width / 2 - 340, 0, width / 2 + 340, 0);
  grad.addColorStop(0, '#ff6a2a'); grad.addColorStop(0.55, '#ffd23d'); grad.addColorStop(1, '#ff7ab8');
  ctx.fillStyle = grad;
  ctx.fillText('EMBERLANTERN', width / 2, 168);
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillStyle = '#f7f2e2';
  ctx.fillText('G R A N D   P R I X', width / 2, 214);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#cfc6e8';
  ctx.fillText('3 tracks · 8 karts · 6 items · drift to fill your Flame, spend it on the shortcut gate', width / 2, 248);

  TRACKS.forEach((track, i) => {
    const w = 348, h = 168, x = width / 2 - (w * 3 + 36) / 2 + i * (w + 18), y = 286;
    const selected = state.trackIndex === i;
    panel(ctx, x, y, w, h, selected ? 'rgba(84,54,22,0.94)' : 'rgba(26,20,40,0.86)');
    if (selected) { ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 4; roundRect(ctx, x, y, w, h, 14); ctx.stroke(); }
    ctx.fillStyle = track.accent;
    ctx.beginPath(); ctx.arc(x + 42, y + 46, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241d33';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText(`${i + 1}`, x + 42, y + 56);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f7f2e2';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillText(track.name, x + 80, y + 56);
    ctx.fillStyle = '#cfc6e8';
    ctx.font = '600 16px system-ui, sans-serif';
    wrapText(ctx, track.tagline, x + 26, y + 96, w - 52, 22);
    ctx.fillStyle = '#ffb84d';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`${track.laps} laps · ${track.shortcut.name}`, x + 26, y + h - 20);
    ctx.textAlign = 'center';
  });

  const by = 492;
  ctx.fillStyle = '#ffd23d';
  roundRect(ctx, width / 2 - 190, by, 380, 66, 16); ctx.fill();
  ctx.fillStyle = '#241d33';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('▶  START RACE', width / 2, by + 44);
  ctx.fillStyle = '#f7f2e2';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('WASD / arrows drive · SHIFT or SPACE drift · E or click item · P pause · M mute', width / 2, by + 104);
  ctx.fillStyle = '#8a7f9e';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('You start last. Items favour the back of the pack, so the comeback is always on.', width / 2, by + 132);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, x, yy); line = word; yy += lineHeight;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, yy);
}

export function drawResults(ctx, state, width, height) {
  ctx.fillStyle = 'rgba(18,13,32,0.62)';
  ctx.fillRect(0, 0, width, height);
  const player = state.karts.find((k) => k.isPlayer);
  const w = 620, h = 560, x = width / 2 - w / 2, y = height / 2 - h / 2;
  panel(ctx, x, y, w, h, 'rgba(26,20,40,0.94)');
  ctx.textAlign = 'center';
  drawLantern(ctx, x + 70, y + 66, 26, '#ffd23d', state.time);
  drawLantern(ctx, x + w - 70, y + 66, 26, '#ff7a59', state.time);
  ctx.fillStyle = '#ffd23d';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(player.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(player.position).toUpperCase()}`, width / 2, y + 82);
  ctx.fillStyle = '#cfc6e8';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(`${state.track.def.name} · ${state.track.def.laps} laps · your time ${formatTime(player.finishTime || state.raceTime)} · best lap ${formatTime(player.bestLap)}`, width / 2, y + 114);
  state.standings.forEach((kart, i) => {
    const ry = y + 142 + i * 42;
    if (kart.isPlayer) { ctx.fillStyle = 'rgba(255,210,61,0.18)'; roundRect(ctx, x + 34, ry - 28, w - 68, 38, 10); ctx.fill(); }
    ctx.fillStyle = kart.body;
    roundRect(ctx, x + 58, ry - 22, 26, 26, 7); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = kart.isPlayer ? '#ffd23d' : '#f7f2e2';
    ctx.font = `${kart.isPlayer ? '900' : '700'} 21px system-ui, sans-serif`;
    ctx.fillText(`${i + 1}.  ${kart.driver}${kart.isPlayer ? ' (you)' : ''}`, x + 100, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfc6e8';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `lap ${kart.lap}`, x + w - 58, ry);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffd23d';
  roundRect(ctx, width / 2 - 260, y + h - 66, 240, 48, 12); ctx.fill();
  ctx.fillStyle = '#241d33';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('RACE AGAIN (R)', width / 2 - 140, y + h - 35);
  ctx.fillStyle = 'rgba(247,242,226,0.14)';
  roundRect(ctx, width / 2 + 20, y + h - 66, 240, 48, 12); ctx.fill();
  ctx.fillStyle = '#f7f2e2';
  ctx.fillText('TRACKS (ESC)', width / 2 + 140, y + h - 35);
}
