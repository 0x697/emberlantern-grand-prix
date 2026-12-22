// Emberlantern Grand Prix: canvas rendering of the world, karts and effects.
// Everything is drawn from code: kerbs, lanterns, stalls, boats, ash and karts.
import { pointAt } from './tracks.js';
import { driftTier, DRIFT_TIERS } from './physics.js';

export function makeCamera(state, width, height) {
  const player = state.karts.find((k) => k.isPlayer) || state.karts[0];
  const lookX = player.x + player.vx * 0.42;
  const lookY = player.y + player.vy * 0.42;
  if (!state.camera) state.camera = { x: lookX, y: lookY, zoom: 1 };
  const cam = state.camera;
  if (state.shotCamera) { cam.x = state.shotCamera.x; cam.y = state.shotCamera.y; cam.zoom = state.shotCamera.zoom; }
  else {
    cam.x += (lookX - cam.x) * 0.08;
    cam.y += (lookY - cam.y) * 0.08;
    cam.zoom += ((player.boostT > 0 ? 0.94 : 1.02) - cam.zoom) * 0.04;
  }
  return { x: cam.x, y: cam.y, zoom: cam.zoom, width, height };
}

function toScreen(cam, x, y) {
  return [(x - cam.x) * cam.zoom + cam.width / 2, (y - cam.y) * cam.zoom + cam.height / 2];
}

export function drawWorld(ctx, state, cam) {
  const { def } = state.track;
  ctx.fillStyle = def.ground;
  ctx.fillRect(0, 0, cam.width, cam.height);
  drawGroundPattern(ctx, state, cam);
  drawShortcut(ctx, state, cam);
  drawTrack(ctx, state, cam);
  drawShortcutGate(ctx, state, cam);
  drawDecorations(ctx, state, cam, false);
  drawPickups(ctx, state, cam);
  drawPuddles(ctx, state, cam);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, state, cam, kart);
  drawProjectiles(ctx, state, cam);
  drawDecorations(ctx, state, cam, true);
  drawParticles(ctx, state, cam);
  drawVignette(ctx, cam);
}

function drawGroundPattern(ctx, state, cam) {
  const { def } = state.track;
  ctx.fillStyle = def.groundDark;
  const step = 92, zoom = cam.zoom;
  const x0 = Math.floor((cam.x - cam.width / zoom) / step) * step;
  const y0 = Math.floor((cam.y - cam.height / zoom) / step) * step;
  for (let x = x0; x < cam.x + cam.width / zoom; x += step) {
    for (let y = y0; y < cam.y + cam.height / zoom; y += step) {
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      if ((h - Math.floor(h)) > 0.55) {
        const [sx, sy] = toScreen(cam, x + (h % 40), y + (h % 31));
        ctx.beginPath();
        ctx.ellipse(sx, sy, 26 * zoom, 13 * zoom, h, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function strokeLoop(ctx, state, cam, width, style, dash = null, offset = 0) {
  const { line, samples } = state.track;
  ctx.beginPath();
  for (let i = 0; i <= samples; i += 3) {
    const p = line[i % samples];
    const [sx, sy] = toScreen(cam, p.x + p.nx * offset, p.y + p.ny * offset);
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.lineWidth = width * cam.zoom;
  ctx.strokeStyle = style;
  ctx.setLineDash(dash ? dash.map((d) => d * cam.zoom) : []);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawTrack(ctx, state, cam) {
  const { def, width } = state.track;
  strokeLoop(ctx, state, cam, width + 34, 'rgba(0,0,0,0.28)');
  strokeLoop(ctx, state, cam, width + 22, def.kerbA);
  strokeLoop(ctx, state, cam, width + 22, def.kerbB, [46, 46]);
  strokeLoop(ctx, state, cam, width, def.road);
  strokeLoop(ctx, state, cam, width - 26, 'rgba(255,255,255,0.05)');
  strokeLoop(ctx, state, cam, 5, def.roadEdge, null, width / 2 - 7);
  strokeLoop(ctx, state, cam, 5, def.roadEdge, null, -width / 2 + 7);
  strokeLoop(ctx, state, cam, 6, 'rgba(247,242,226,0.55)', [34, 40]);
  drawStartLine(ctx, state, cam);
  drawDirectionArrows(ctx, state, cam);
}

function drawStartLine(ctx, state, cam) {
  const track = state.track;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 10; col++) {
      const lateral = -track.width / 2 + (col + 0.5) * (track.width / 10);
      const p = pointAt(track, row * 0.0016, lateral);
      const [sx, sy] = toScreen(cam, p.x, p.y);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.atan2(p.ty, p.tx));
      ctx.fillStyle = (row + col) % 2 ? '#17141c' : '#f7f2e2';
      ctx.fillRect(-7 * cam.zoom, -track.width / 20 * cam.zoom, 14 * cam.zoom, track.width / 10 * cam.zoom);
      ctx.restore();
    }
  }
  const banner = pointAt(track, 0.011, 0);
  const [bx, by] = toScreen(cam, banner.x, banner.y);
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(Math.atan2(banner.ty, banner.tx) + Math.PI / 2);
  ctx.fillStyle = '#241d33';
  ctx.fillRect(-track.width * 0.62 * cam.zoom, -15 * cam.zoom, track.width * 1.24 * cam.zoom, 30 * cam.zoom);
  ctx.fillStyle = '#ffb84d';
  ctx.font = `900 ${19 * cam.zoom}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('EMBERLANTERN GP', 0, 1);
  ctx.restore();
}

function drawDirectionArrows(ctx, state, cam) {
  ctx.fillStyle = 'rgba(247,242,226,0.35)';
  for (let f = 0.04; f < 1; f += 0.08) {
    const p = pointAt(state.track, f, 0);
    const [sx, sy] = toScreen(cam, p.x, p.y);
    if (sx < -60 || sy < -60 || sx > cam.width + 60 || sy > cam.height + 60) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.beginPath();
    ctx.moveTo(22 * cam.zoom, 0); ctx.lineTo(-12 * cam.zoom, -16 * cam.zoom); ctx.lineTo(-4 * cam.zoom, 0); ctx.lineTo(-12 * cam.zoom, 16 * cam.zoom);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawShortcut(ctx, state, cam) {
  const track = state.track, a = track.shortcutA, b = track.shortcutB;
  const [ax, ay] = toScreen(cam, a.x, a.y);
  const [bx, by] = toScreen(cam, b.x, b.y);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.lineWidth = (track.width - 18) * cam.zoom; ctx.strokeStyle = '#8a6a48'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.lineWidth = (track.width - 44) * cam.zoom; ctx.strokeStyle = '#a37f52'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
  ctx.lineWidth = 6 * cam.zoom; ctx.strokeStyle = '#ffd23d'; ctx.setLineDash([22 * cam.zoom, 26 * cam.zoom]); ctx.stroke();
  ctx.setLineDash([]);
}

function drawShortcutGate(ctx, state, cam) {
  const track = state.track, a = track.shortcutA, b = track.shortcutB;
  const [ax, ay] = toScreen(cam, a.x, a.y);
  // Lantern gate arch at the entrance: lit gold when your Flame can open it.
  const player = state.karts.find((k) => k.isPlayer);
  const ready = player && (player.flame >= 100 || player.gateT > 0);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  for (const side of [-1, 1]) {
    const gx = ax + Math.cos(angle + Math.PI / 2) * side * (track.width / 2) * cam.zoom;
    const gy = ay + Math.sin(angle + Math.PI / 2) * side * (track.width / 2) * cam.zoom;
    ctx.fillStyle = '#241d33';
    ctx.fillRect(gx - 7 * cam.zoom, gy - 34 * cam.zoom, 14 * cam.zoom, 40 * cam.zoom);
    drawLantern(ctx, gx, gy - 46 * cam.zoom, 17 * cam.zoom, ready ? '#ffd23d' : '#8a7f9e', state.time);
  }
  ctx.save();
  ctx.translate(ax + Math.cos(angle) * 84 * cam.zoom, ay + Math.sin(angle) * 84 * cam.zoom - 44 * cam.zoom);
  ctx.fillStyle = ready ? '#ffd23d' : 'rgba(36,29,51,0.92)';
  roundRect(ctx, -104 * cam.zoom, -17 * cam.zoom, 208 * cam.zoom, 34 * cam.zoom, 9 * cam.zoom); ctx.fill();
  ctx.fillStyle = ready ? '#241d33' : '#f7f2e2';
  ctx.font = `900 ${15 * cam.zoom}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(ready ? 'FLAME GATE OPEN' : `${track.def.shortcut.name.toUpperCase()} · FLAME 100`, 0, 1);
  ctx.restore();
}

export function drawLantern(ctx, x, y, r, colour, time = 0) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, r * 2.6);
  glow.addColorStop(0, colour);
  glow.addColorStop(0.35, 'rgba(255,184,77,0.35)');
  glow.addColorStop(1, 'rgba(255,184,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.ellipse(x, y, r * 0.72, r, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(36,29,51,0.55)'; ctx.lineWidth = Math.max(1, r * 0.09);
  for (const k of [-0.42, 0, 0.42]) {
    ctx.beginPath(); ctx.ellipse(x, y, r * Math.abs(k || 0.12), r, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#241d33';
  ctx.fillRect(x - r * 0.34, y - r * 1.16, r * 0.68, r * 0.2);
  ctx.fillRect(x - r * 0.34, y + r * 0.98, r * 0.68, r * 0.2);
  void time;
}

function drawDecorations(ctx, state, cam, tallOnly) {
  const kind = state.track.def.decor;
  for (const d of state.track.decorations) {
    const tall = d.kind >= 2;
    if (tall !== tallOnly) continue;
    const [sx, sy] = toScreen(cam, d.x, d.y);
    if (sx < -90 || sy < -90 || sx > cam.width + 90 || sy > cam.height + 90) continue;
    const r = d.r * cam.zoom;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(sx + r * 0.25, sy + r * 0.55, r * 0.95, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    if (kind === 'lantern') {
      if (d.kind === 0) { // market stall
        ctx.fillStyle = ['#b84a39', '#2e86ab', '#e0a32e', '#7b4fa6'][Math.floor(d.hue * 4)];
        roundRect(ctx, sx - r, sy - r * 0.7, r * 2, r * 1.25, r * 0.18); ctx.fill();
        ctx.fillStyle = 'rgba(247,242,226,0.85)';
        for (let i = -2; i <= 2; i++) ctx.fillRect(sx + i * r * 0.38 - r * 0.1, sy - r * 0.7, r * 0.2, r * 1.25);
      } else if (d.kind === 1) { // tree
        ctx.fillStyle = '#1d4d33'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2c7a4b'; ctx.beginPath(); ctx.arc(sx - r * 0.3, sy - r * 0.3, r * 0.66, 0, Math.PI * 2); ctx.fill();
      } else { // lantern pole
        ctx.strokeStyle = '#241d33'; ctx.lineWidth = 4 * cam.zoom;
        ctx.beginPath(); ctx.moveTo(sx, sy + r); ctx.lineTo(sx, sy - r * 1.5); ctx.stroke();
        drawLantern(ctx, sx, sy - r * 1.75, r * 0.55, d.hue > 0.5 ? '#ffb84d' : '#ff7a59', state.time);
      }
    } else if (kind === 'dock') {
      if (d.kind <= 1) { // boat
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(d.hue * Math.PI);
        ctx.fillStyle = ['#b84a39', '#e8dcc0', '#2e86ab'][Math.floor(d.hue * 3)];
        ctx.beginPath(); ctx.moveTo(r * 1.5, 0); ctx.lineTo(r * 0.4, r * 0.55); ctx.lineTo(-r * 1.2, r * 0.45); ctx.lineTo(-r * 1.2, -r * 0.45); ctx.lineTo(r * 0.4, -r * 0.55); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f7f2e2'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 1.15); ctx.lineTo(r * 0.8, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else { // crate stack / dock lamp
        ctx.fillStyle = '#8a6a48'; ctx.fillRect(sx - r * 0.8, sy - r * 0.8, r * 1.6, r * 1.6);
        ctx.strokeStyle = '#5f4630'; ctx.lineWidth = 3 * cam.zoom; ctx.strokeRect(sx - r * 0.8, sy - r * 0.8, r * 1.6, r * 1.6);
        drawLantern(ctx, sx, sy - r * 1.25, r * 0.42, '#7fe0d4', state.time);
      }
    } else { // ember rim: rocks and lava pools
      if (d.kind <= 1) {
        ctx.fillStyle = '#2b2430';
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + d.hue * 3;
          const rr = r * (0.7 + ((i * 37) % 10) / 22);
          const px = sx + Math.cos(a) * rr, py = sy + Math.sin(a) * rr * 0.78;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,138,61,0.5)';
        ctx.beginPath(); ctx.ellipse(sx, sy - r * 0.2, r * 0.36, r * 0.16, 0.4, 0, Math.PI * 2); ctx.fill();
      } else {
        const lava = ctx.createRadialGradient(sx, sy, 2, sx, sy, r * 1.25);
        lava.addColorStop(0, '#ffd23d'); lava.addColorStop(0.55, '#ff6a2a'); lava.addColorStop(1, 'rgba(255,80,30,0)');
        ctx.fillStyle = lava;
        ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.25, r * 0.72, d.hue * 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawPickups(ctx, state, cam) {
  for (const token of state.tokens) {
    if (!token.active) continue;
    const [sx, sy] = toScreen(cam, token.x, token.y + Math.sin(state.time * 3 + token.x) * 3);
    drawLantern(ctx, sx, sy, 11 * cam.zoom, '#ffd23d', state.time);
  }
  for (const box of state.boxes) {
    if (!box.active) continue;
    const [sx, sy] = toScreen(cam, box.x, box.y);
    const s = 21 * cam.zoom;
    ctx.save();
    ctx.translate(sx, sy + Math.sin(state.time * 2.6 + box.spin) * 4 * cam.zoom);
    ctx.rotate(Math.sin(box.spin) * 0.35);
    ctx.fillStyle = 'rgba(255,210,61,0.28)';
    ctx.beginPath(); ctx.arc(0, 0, s * 1.65, 0, Math.PI * 2); ctx.fill();
    const grad = ctx.createLinearGradient(-s, -s, s, s);
    grad.addColorStop(0, '#ffe98a'); grad.addColorStop(0.5, '#ffb84d'); grad.addColorStop(1, '#e86aa8');
    ctx.fillStyle = grad;
    roundRect(ctx, -s, -s, s * 2, s * 2, s * 0.32); ctx.fill();
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 3 * cam.zoom; ctx.stroke();
    ctx.fillStyle = '#241d33';
    ctx.font = `900 ${s * 1.35}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawPuddles(ctx, state, cam) {
  for (const puddle of state.puddles) {
    const [sx, sy] = toScreen(cam, puddle.x, puddle.y);
    ctx.fillStyle = 'rgba(18,20,38,0.88)';
    ctx.beginPath(); ctx.ellipse(sx, sy, 30 * cam.zoom, 21 * cam.zoom, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(127,224,212,0.5)';
    ctx.beginPath(); ctx.ellipse(sx - 8 * cam.zoom, sy - 6 * cam.zoom, 9 * cam.zoom, 4 * cam.zoom, 0.5, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawKart(ctx, state, cam, kart) {
  const [sx, sy] = toScreen(cam, kart.x, kart.y);
  if (sx < -120 || sy < -120 || sx > cam.width + 120 || sy > cam.height + 120) return;
  const z = cam.zoom;
  // Drift sparks and boost flame read before anything else does.
  const tier = driftTier(kart.driftCharge);
  if (kart.drifting && tier >= 0) {
    ctx.fillStyle = DRIFT_TIERS[tier].colour;
    for (let i = 0; i < 11; i++) {
      const a = kart.angle + Math.PI + (Math.sin(state.time * 31 + i * 2.4) * 0.62);
      const d = (27 + (i % 4) * 13) * z;
      ctx.beginPath(); ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, (5.6 - i * 0.36) * z, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (kart.boostT > 0) {
    const flicker = 1 + Math.sin(state.time * 42 + kart.slot) * 0.22;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(kart.angle);
    const flame = ctx.createLinearGradient(-18 * z, 0, -64 * z * flicker, 0);
    flame.addColorStop(0, '#fff3b0'); flame.addColorStop(0.45, '#ff9a3d'); flame.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.moveTo(-17 * z, -8 * z); ctx.lineTo(-64 * z * flicker, 0); ctx.lineTo(-17 * z, 8 * z); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (kart.gustT > 0) {
    ctx.strokeStyle = `rgba(247,242,226,${kart.gustT})`;
    ctx.lineWidth = 5 * z;
    ctx.beginPath(); ctx.arc(sx, sy, (165 * (0.45 - kart.gustT) / 0.45 + 30) * z, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(sx + 5 * z, sy + 9 * z, 27 * z, 15 * z, kart.angle, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(kart.angle);
  ctx.scale(z, z);
  // Wheels
  ctx.fillStyle = '#17141c';
  for (const [wx, wy] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
    roundRect(ctx, wx - 8, wy - 5, 16, 10, 4); ctx.fill();
    ctx.fillStyle = '#4a4458'; ctx.beginPath(); ctx.arc(wx, wy, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#17141c';
  }
  // Body: nose, side pods, seat, rear wing, headlight lanterns
  ctx.fillStyle = kart.starT > 0 ? `hsl(${(state.time * 260 + kart.slot * 40) % 360} 90% 62%)` : kart.body;
  ctx.beginPath();
  ctx.moveTo(28, 0); ctx.quadraticCurveTo(24, -13, 8, -15); ctx.lineTo(-14, -16);
  ctx.quadraticCurveTo(-24, -15, -24, -6); ctx.lineTo(-24, 6);
  ctx.quadraticCurveTo(-24, 15, -14, 16); ctx.lineTo(8, 15);
  ctx.quadraticCurveTo(24, 13, 28, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(12, -5, 13, 5, -0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241d33';
  roundRect(ctx, -25, -19, 7, 38, 3); ctx.fill();
  roundRect(ctx, -13, -10, 17, 20, 6); ctx.fill();
  drawLantern(ctx, 27, -10, 5.5, '#ffe98a', state.time);
  drawLantern(ctx, 27, 10, 5.5, '#ffe98a', state.time);
  // Driver: suit, helmet, visor, scarf
  ctx.fillStyle = kart.body;
  ctx.beginPath(); ctx.arc(-4, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(1, 0, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241d33';
  ctx.beginPath(); ctx.ellipse(6.5, 0, 4.6, 6.4, 0, -Math.PI / 2, Math.PI / 2); ctx.fill();
  ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, 4); ctx.quadraticCurveTo(-17, 8 + Math.sin(state.time * 9 + kart.slot) * 3, -25, 5); ctx.stroke();
  ctx.restore();

  if (kart.shieldT > 0) {
    ctx.strokeStyle = 'rgba(127,224,212,0.9)';
    ctx.fillStyle = 'rgba(127,224,212,0.16)';
    ctx.lineWidth = 3 * z;
    ctx.beginPath(); ctx.arc(sx, sy, 36 * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (kart.spinT > 0) {
    ctx.fillStyle = '#ffd23d';
    ctx.font = `900 ${20 * z}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✦ ✦ ✦', sx, sy - 40 * z);
  }
  // Name plate: the player is unmissable, rivals are readable.
  ctx.font = `800 ${(kart.isPlayer ? 15 : 12) * z}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  const label = kart.isPlayer ? '▼ YOU' : kart.name;
  const w = ctx.measureText(label).width + 14 * z;
  ctx.fillStyle = kart.isPlayer ? '#ffd23d' : 'rgba(36,29,51,0.78)';
  roundRect(ctx, sx - w / 2, sy - 58 * z, w, 19 * z, 8 * z); ctx.fill();
  ctx.fillStyle = kart.isPlayer ? '#241d33' : '#f7f2e2';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, sx, sy - 48 * z);
}

function drawProjectiles(ctx, state, cam) {
  for (const shot of state.projectiles) {
    const [sx, sy] = toScreen(cam, shot.x, shot.y);
    drawLantern(ctx, sx, sy, 14 * cam.zoom, '#ff7ab8', state.time);
    ctx.strokeStyle = 'rgba(255,122,184,0.55)';
    ctx.lineWidth = 4 * cam.zoom;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - shot.vx * 0.09 * cam.zoom, sy - shot.vy * 0.09 * cam.zoom);
    ctx.stroke();
  }
}

function drawParticles(ctx, state, cam) {
  for (const p of state.particles) {
    const [sx, sy] = toScreen(cam, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(sx, sy, p.r * cam.zoom, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawVignette(ctx, cam) {
  const grad = ctx.createRadialGradient(cam.width / 2, cam.height / 2, cam.height * 0.42, cam.width / 2, cam.height / 2, cam.height * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(10,6,20,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cam.width, cam.height);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
