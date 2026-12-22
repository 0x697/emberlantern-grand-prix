// Emberlantern Grand Prix: three original tracks, spline geometry, shortcut gates.
// A track is a closed Catmull-Rom loop. Racers carry a progress fraction along it;
// the Flame Gate shortcut is a straight cobbled chord between two fractions.

export const TRACK_WIDTH = 190;

export const TRACKS = [
  {
    id: 'lantern-market',
    name: 'Lantern Market',
    tagline: 'Paper lanterns, tight stalls, one gate through the fish rows',
    laps: 3,
    ground: '#2e6b46', groundDark: '#265a3a', road: '#3d4149', roadEdge: '#f4ead2',
    kerbA: '#d94f3d', kerbB: '#f7f2e2', decor: 'lantern', accent: '#ffb84d',
    points: [[0,-620],[430,-600],[760,-380],[700,-60],[900,180],[760,470],[380,560],[60,430],[-260,590],[-640,500],[-820,180],[-640,-80],[-840,-360],[-520,-580],[-220,-500]],
    shortcut: { from: 0.30, to: 0.44, name: 'Fish Row Gate' },
    itemFracs: [0.07, 0.24, 0.52, 0.74, 0.90],
    tokenFracs: [0.15, 0.38, 0.63, 0.84],
  },
  {
    id: 'riverbend-docks',
    name: 'Riverbend Docks',
    tagline: 'Wet planks, moored boats, a gate across the harbour bend',
    laps: 3,
    ground: '#1f5f6e', groundDark: '#1a4f5c', road: '#4a4238', roadEdge: '#e8dcc0',
    kerbA: '#2e86ab', kerbB: '#f7f2e2', decor: 'dock', accent: '#7fe0d4',
    points: [[0,-660],[520,-560],[860,-260],[620,40],[880,340],[560,620],[120,520],[-180,680],[-620,560],[-880,240],[-620,-40],[-860,-380],[-480,-620],[-200,-470]],
    shortcut: { from: 0.58, to: 0.71, name: 'Harbour Gate' },
    itemFracs: [0.06, 0.27, 0.48, 0.69, 0.88],
    tokenFracs: [0.17, 0.40, 0.60, 0.80],
  },
  {
    id: 'ember-rim',
    name: 'Ember Rim',
    tagline: 'Volcano rim at dusk, ash drifts, a gate over the lava cut',
    laps: 3,
    ground: '#4a3040', groundDark: '#3d2734', road: '#33313d', roadEdge: '#ffd9a0',
    kerbA: '#e07b2a', kerbB: '#2b2430', decor: 'ember', accent: '#ff8a3d',
    points: [[0,-640],[460,-640],[820,-420],[660,-120],[920,140],[700,520],[300,600],[-40,460],[-380,620],[-780,440],[-860,60],[-600,-160],[-820,-440],[-440,-620],[-180,-480]],
    shortcut: { from: 0.12, to: 0.25, name: 'Lava Cut Gate' },
    itemFracs: [0.05, 0.33, 0.55, 0.77, 0.92],
    tokenFracs: [0.20, 0.45, 0.66, 0.86],
  },
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, samples = 720) {
  const pts = def.points, n = pts.length, line = [];
  for (let i = 0; i < samples; i++) {
    const f = (i / samples) * n, seg = Math.floor(f) % n, t = f - Math.floor(f);
    const [x, y] = catmull(pts[(seg - 1 + n) % n], pts[seg], pts[(seg + 1) % n], pts[(seg + 2) % n], t);
    line.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0 });
  }
  let length = 0;
  for (let i = 0; i < samples; i++) {
    const a = line[i], b = line[(i + 1) % samples], c = line[(i - 1 + samples) % samples];
    const dx = b.x - c.x, dy = b.y - c.y, m = Math.hypot(dx, dy) || 1;
    a.tx = dx / m; a.ty = dy / m; a.nx = -a.ty; a.ny = a.tx;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const track = { def, line, samples, length, width: TRACK_WIDTH };
  track.shortcutA = pointAt(track, def.shortcut.from, 0);
  track.shortcutB = pointAt(track, def.shortcut.to, 0);
  track.decorations = scatterDecorations(track);
  return track;
}

export function pointAt(track, frac, lateral = 0) {
  const wrapped = ((frac % 1) + 1) % 1;
  const pos = wrapped * track.samples;
  const i = Math.floor(pos) % track.samples, j = (i + 1) % track.samples, t = pos - Math.floor(pos);
  const a = track.line[i], b = track.line[j];
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const tx = a.tx + (b.tx - a.tx) * t, ty = a.ty + (b.ty - a.ty) * t;
  const m = Math.hypot(tx, ty) || 1;
  return { x: x + (-ty / m) * lateral, y: y + (tx / m) * lateral, tx: tx / m, ty: ty / m, nx: -ty / m, ny: tx / m, index: i };
}

// Nearest centreline sample near a kart's last index, so progress can never teleport.
export function nearestOnTrack(track, x, y, aroundIndex = 0, window = 46) {
  let best = null;
  for (let k = -window; k <= window; k++) {
    const i = ((aroundIndex + k) % track.samples + track.samples) % track.samples;
    const p = track.line[i], dx = x - p.x, dy = y - p.y, d2 = dx * dx + dy * dy;
    if (!best || d2 < best.d2) best = { index: i, frac: i / track.samples, dist: Math.sqrt(d2), d2, point: p, lateral: dx * p.nx + dy * p.ny };
  }
  return best;
}

export function shortcutInfo(track, x, y) {
  const a = track.shortcutA, b = track.shortcutB;
  const abx = b.x - a.x, aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / len2));
  const px = a.x + abx * t, py = a.y + aby * t;
  const { from, to } = track.def.shortcut;
  return { t, dist: Math.hypot(x - px, y - py), frac: from + (to - from) * t, x: px, y: py };
}

// Deterministic decoration scatter, kept clear of the road and the shortcut chord.
function scatterDecorations(track) {
  let seed = 1234567 + track.def.id.length * 99991;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const out = [];
  for (let tries = 0; tries < 900 && out.length < 150; tries++) {
    const x = (rnd() - 0.5) * 2400, y = (rnd() - 0.5) * 1750;
    let clear = true;
    for (let i = 0; i < track.samples; i += 6) {
      const p = track.line[i];
      if (Math.hypot(x - p.x, y - p.y) < track.width / 2 + 46) { clear = false; break; }
    }
    if (clear && shortcutInfo(track, x, y).dist < 120) clear = false;
    if (clear) out.push({ x, y, r: 12 + rnd() * 26, kind: Math.floor(rnd() * 4), hue: rnd() });
  }
  return out;
}
