/** Car physics and tracks. The server runs this as the authority; browsers run the same code to predict their own car. */
export const DT = 1 / 60;
export const MAX_V = 40;
export const RACE_ACTIVE_MS = 10_000;
export const RACE_QUESTION_MS = 10_000;
export const RACE_REVEAL_MS = 2_600;
export const ROAD = 20, WALL = ROAD / 2 + 5;

export interface TrackPoint { x: number; z: number; tx: number; tz: number }
export interface Track { id: string; name: string; theme: string; pts: TrackPoint[]; step: number; len: number; oil: { x: number; z: number }[] }

function build(id: string, name: string, theme: string, sx: number, sz: number, radii: number[], oilAt: [number, number][]): Track {
  const n = radii.length;
  const c = radii.map((r, i) => { const a = (i / n) * Math.PI * 2; return [Math.sin(a) * r * sx, Math.cos(a) * r * sz]; });
  const raw: number[][] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [c[(i + n - 1) % n], c[i], c[(i + 1) % n], c[(i + 2) % n]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      raw.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len = cum[raw.length], count = Math.round(len / 2), step = len / count;
  const pos: number[][] = [];
  for (let i = 0, j = 0; i < count; i++) {
    const d = i * step; while (cum[j + 1] < d) j++;
    const k = (d - cum[j]) / (cum[j + 1] - cum[j]), a = raw[j], b = raw[(j + 1) % raw.length];
    pos.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  }
  const pts = pos.map((p, i) => {
    const a = pos[(i + count - 1) % count], b = pos[(i + 1) % count], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: p[0], z: p[1], tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l };
  });
  const oil = oilAt.map(([f, off]) => { const p = pts[Math.floor(f * count)]; return { x: p.x - p.tz * off, z: p.z + p.tx * off }; });
  return { id, name, theme, pts, step, len, oil };
}

export const TRACKS: Track[] = [
  build('meadow', 'Sunny Meadow', 'meadow', 1.15, 0.95, [130, 118, 98, 112, 136, 124, 100, 108, 132, 140, 118, 112], [[0.2, 4], [0.45, -5], [0.7, 0], [0.86, 5]]),
  build('neon', 'Neon City', 'neon', 1.3, 0.9, [118, 126, 138, 112, 92, 108, 136, 128, 104, 96, 122, 120], [[0.16, -4], [0.36, 4], [0.58, 0], [0.8, -5]]),
  build('candy', 'Candy Canyon', 'candy', 1, 1.1, [126, 106, 122, 140, 118, 98, 120, 142, 122, 100, 112, 134], [[0.22, 0], [0.41, 5], [0.63, -4], [0.9, 2]]),
  build('frost', 'Frosty Peaks', 'frost', 1.2, 1.05, [124, 134, 112, 94, 110, 130, 138, 114, 96, 112, 136, 130], [[0.18, 4], [0.33, -4], [0.55, 4], [0.77, -4]]),
];
export const TRACK = new Map(TRACKS.map((t) => [t.id, t]));

export interface CarState {
  x: number; z: number; y: number; vy: number; h: number; v: number; st: number;
  boost: number; power: number; slick: number; idx: number; dist: number;
}
export interface Input { throttle: number; brake: number; steer: number; jump: boolean }
export const NO_INPUT: Input = { throttle: 0, brake: 0, steer: 0, jump: false };

export function spawn(t: Track, slot: number): CarState {
  const n = t.pts.length, back = 4 + Math.floor(slot / 3) * 4, p = t.pts[n - back], off = ((slot % 3) - 1) * 5.5;
  return { x: p.x - p.tz * off, z: p.z + p.tx * off, y: 0, vy: 0, h: Math.atan2(p.tx, p.tz), v: 0, st: 0, boost: 0, power: 0, slick: 0, idx: n - back, dist: -back * t.step };
}
export function respawn(c: CarState, t: Track) {
  const p = t.pts[c.idx]; c.x = p.x; c.z = p.z; c.y = 0; c.vy = 0; c.v = 0; c.h = Math.atan2(p.tx, p.tz); c.st = 0;
}

/** The faster the correct answer, the stronger and longer the boost. `taken` is the 0..1 share of answer time used. */
export function boostFor(taken: number) {
  const q = 1 - Math.min(1, Math.max(0, taken));
  return { power: 0.25 + 0.75 * q, seconds: 1.5 + 3.5 * q };
}
export const topSpeed = (c: { boost: number; power: number }) => MAX_V * (c.boost > 0 ? 1.15 + 0.5 * c.power : 1);

export function stepCar(c: CarState, inp: Input, t: Track, frozen: boolean, dt = DT) {
  if (frozen) { c.v *= Math.exp(-9 * dt); if (Math.abs(c.v) < 0.3) c.v = 0; c.st *= Math.exp(-6 * dt); }
  else {
    c.st += (inp.steer - c.st) * Math.min(1, dt * 9);
    const p0 = t.pts[c.idx], off = Math.abs((c.x - p0.x) * -p0.tz + (c.z - p0.z) * p0.tx) > ROAD / 2;
    const boosting = c.boost > 0, cap = topSpeed(c) * (off && !boosting ? 0.5 : 1);
    const thr = boosting ? 1 : inp.throttle;
    if (thr > 0 && c.v < cap) c.v = Math.min(cap, c.v + (boosting ? 34 + 34 * c.power : 17) * thr * (1 - (0.45 * Math.max(0, c.v)) / cap) * dt);
    if (inp.brake > 0) c.v = c.v > 0 ? Math.max(0, c.v - 48 * inp.brake * dt) : Math.max(-10, c.v - 12 * inp.brake * dt);
    if (!thr && !inp.brake) c.v *= Math.exp(-0.7 * dt);
    if (c.v > cap) c.v += (cap - c.v) * Math.min(1, dt * (off ? 3 : 1.6));
    const grip = c.y > 0.05 ? 0.35 : 1;
    c.h -= c.st * 2.35 * grip * Math.min(1, Math.abs(c.v) / 10) * (1 - 0.35 * Math.min(1, Math.abs(c.v) / 60)) * Math.sign(c.v || 1) * dt;
    if (c.boost > 0) c.boost = Math.max(0, c.boost - dt);
    if (c.slick > 0) c.slick -= dt;
    if (inp.jump && c.y <= 0) c.vy = 7.5;
  }
  if (c.vy || c.y > 0) { c.y += c.vy * dt; c.vy -= 21 * dt; if (c.y <= 0) { c.y = 0; c.vy = 0; } }
  c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt;
  if (!frozen && c.y < 0.3 && c.slick <= 0) for (const o of t.oil) if (Math.hypot(c.x - o.x, c.z - o.z) < 2.6) { c.v *= 0.5; c.slick = 1; break; }
  locate(c, t);
}

/** Keeps the car inside the walls and tracks progress along the centre line. Searching only nearby points makes shortcuts impossible. */
export function locate(c: CarState, t: Track) {
  const n = t.pts.length; let best = c.idx, bd = Infinity, bo = 0;
  for (let o = -6; o <= 6; o++) { const i = (c.idx + o + n) % n, p = t.pts[i], d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2; if (d < bd) { bd = d; best = i; bo = o; } }
  c.idx = best; c.dist += bo * t.step;
  const p = t.pts[best], lat = (c.x - p.x) * -p.tz + (c.z - p.z) * p.tx;
  if (Math.abs(lat) > WALL) {
    const over = lat - Math.sign(lat) * WALL; c.x += p.tz * over; c.z -= p.tx * over; c.v *= 0.965;
    const want = Math.atan2(p.tx, p.tz), diff = Math.atan2(Math.sin(want - c.h), Math.cos(want - c.h));
    if (Math.abs(diff) < Math.PI / 2) c.h += diff * 0.06;
  }
}
export const lapOf = (dist: number, t: Track) => Math.max(0, Math.floor(dist / t.len));
