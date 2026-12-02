// EMBER GP — tracks.js
// The two circuits. Each track is a closed Catmull-Rom spline through hand-placed
// control points, sampled into a dense centreline with a distance-along-track (s)
// for every sample, so physics, AI and lap counting all share one notion of
// "where on the track" a car is.
//
// Ember Loop: a twisty volcanic circuit — a hairpin, an S-curve and a long
// back straight that rewards braking late. Dune Sweep: a fast desert bowl of
// big sweepers where carrying speed through the corner wins the lap.

const SAMPLES_PER_SPAN = 26;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/** Sample a closed loop of control points into a dense centreline. */
function sampleLoop(points) {
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SPAN; k += 1) {
      const t = k / SAMPLES_PER_SPAN;
      raw.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  // Tangent, cumulative distance and curvature per sample.
  const count = raw.length;
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    a.angle = Math.atan2(dy, dx);
    a.s = total;
    total += len;
  }
  for (let i = 0; i < count; i += 1) {
    const prev = raw[(i - 1 + count) % count];
    const next = raw[(i + 1) % count];
    let turn = next.angle - prev.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const seg = Math.max(1, next.s - raw[i].s + (next.s < raw[i].s ? total : 0));
    raw[i].curvature = turn / seg;
  }
  return { points: raw, length: total };
}

function buildTrack(def) {
  const sampled = sampleLoop(def.control);
  return {
    id: def.id,
    name: def.name,
    tagline: def.tagline,
    grass: def.grass,
    grassDark: def.grassDark,
    asphalt: def.asphalt,
    kerbA: def.kerbA,
    kerbB: def.kerbB,
    decor: def.decor,
    points: sampled.points,
    length: sampled.length,
  };
}

export const TRACK_DEFS = [
  {
    id: 'ember-loop',
    name: 'Ember Loop',
    tagline: 'Twisty volcanic circuit — hairpin, S-curves, late braking wins',
    grass: '#55663a',
    grassDark: '#4a5a31',
    asphalt: '#3a3d44',
    kerbA: '#d8442e',
    kerbB: '#f2ede0',
    decor: 'ember',
    control: [
      [800, 2300], [1800, 2360], [2900, 2220], [3480, 1820],
      [3600, 1200], [3320, 700], [2720, 580], [2240, 920],
      [1720, 640], [1120, 700], [700, 1120], [640, 1720],
    ],
  },
  {
    id: 'dune-sweep',
    name: 'Dune Sweep',
    tagline: 'Fast desert bowl — big sweepers, carry your speed or lose the lap',
    grass: '#b08d4f',
    grassDark: '#9d7c42',
    asphalt: '#41454d',
    kerbA: '#e8b13c',
    kerbB: '#f7f3e6',
    decor: 'dune',
    control: [
      [700, 2100], [1600, 2360], [2600, 2300], [3400, 1920],
      [3560, 1200], [3200, 640], [2400, 540], [1500, 600],
      [900, 1000], [740, 1600],
    ],
  },
];

export const TRACKS = TRACK_DEFS.map(buildTrack);

export function trackById(id) {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

/** Centreline point (with tangent angle) at distance s along the track. */
export function pointAt(track, s) {
  const pts = track.points;
  const count = pts.length;
  const wrapped = ((s % track.length) + track.length) % track.length;
  // Binary search on cumulative s.
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].s <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo];
  const b = pts[(lo + 1) % count];
  const span = (b.s - a.s + track.length) % track.length || 1;
  const t = Math.min(1, Math.max(0, (wrapped - a.s) / span));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
    curvature: a.curvature,
    index: lo,
  };
}

/**
 * Where a world point sits relative to the track: distance along the track (s),
 * signed lateral offset from the centreline (d, positive = left of travel) and
 * the nearest sample index. `hint` is the caller's last index, so the search
 * stays local and cheap; a full search runs when the hint is far off.
 */
export function locateOnTrack(track, x, y, hint) {
  const pts = track.points;
  const count = pts.length;
  const window = 48;
  let best = -1;
  let bestDist = Infinity;
  const tryIndex = (i) => {
    const p = pts[((i % count) + count) % count];
    const dx = x - p.x;
    const dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist) {
      bestDist = d2;
      best = ((i % count) + count) % count;
    }
  };
  if (Number.isFinite(hint)) {
    for (let i = hint - window; i <= hint + window; i += 1) tryIndex(i);
    // If the nearest sample is suspiciously far, the car jumped — search all.
    if (bestDist > 320 * 320) {
      best = -1;
      bestDist = Infinity;
      for (let i = 0; i < count; i += 1) tryIndex(i);
    }
  } else {
    for (let i = 0; i < count; i += 1) tryIndex(i);
  }
  const p = pts[best];
  const q = pts[(best + 1) % count];
  // Project onto the segment for a smooth s and d.
  const ex = q.x - p.x;
  const ey = q.y - p.y;
  const segLen2 = ex * ex + ey * ey || 1;
  let t = ((x - p.x) * ex + (y - p.y) * ey) / segLen2;
  t = Math.min(1, Math.max(0, t));
  const px = p.x + ex * t;
  const py = p.y + ey * t;
  const span = (q.s - p.s + track.length) % track.length;
  const s = (p.s + span * t) % track.length;
  // Signed lateral offset: cross product of tangent and offset.
  const d = (x - px) * -Math.sin(p.angle) + (y - py) * Math.cos(p.angle);
  return { s, d, index: best, dist: Math.sqrt(bestDist) };
}

/** Average signed curvature a short way ahead — what the AI uses to pick a speed. */
export function curvatureAhead(track, s, lookAhead) {
  const probe = pointAt(track, s + lookAhead);
  const probe2 = pointAt(track, s + lookAhead * 2);
  return (Math.abs(probe.curvature) + Math.abs(probe2.curvature)) / 2;
}
