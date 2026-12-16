import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, WALL, spawn, stepCar, boostFor, NO_INPUT, DT } from '../shared/race.ts';
import { autopilot } from './util.ts';

test('tracks have no folds or overlapping roads', () => {
  for (const t of TRACKS) {
    const n = t.pts.length; let minR = 1e9, gap = 1e9;
    for (let i = 0; i < n; i++) {
      const a = t.pts[i], b = t.pts[(i + 1) % n], turn = Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz));
      minR = Math.min(minR, t.step / (turn || 1e-9));
      for (let j = i + 40; j < i + n - 40; j++) gap = Math.min(gap, Math.hypot(a.x - t.pts[j % n].x, a.z - t.pts[j % n].z));
    }
    console.log(t.id, 'len', t.len.toFixed(0), 'min radius', minR.toFixed(1), 'gap', gap.toFixed(0));
    assert.ok(minR > WALL + 2, `${t.id} radius ${minR}`); assert.ok(gap > WALL * 2 + 6);
  }
});
test('a driven car completes laps on every track', () => {
  for (const t of TRACKS) { const c = spawn(t, 4); let s = 0; while (c.dist < t.len && s < 60) { stepCar(c, autopilot(c, t), t, false); s += DT; } console.log(t.id, 'lap', s.toFixed(1) + 's'); assert.ok(s < 40); }
});
test('cars stop completely during questions', () => {
  const t = TRACKS[0], c = spawn(t, 0); for (let i = 0; i < 200; i++) stepCar(c, autopilot(c, t), t, false);
  assert.ok(c.v > 20); for (let i = 0; i < 60; i++) stepCar(c, autopilot(c, t), t, true);
  assert.equal(c.v, 0); const x = c.x; for (let i = 0; i < 300; i++) stepCar(c, autopilot(c, t), t, true); assert.equal(c.x, x);
});
test('faster answers travel further', () => {
  const t = TRACKS[0]; const run = (taken: number | null) => { const c = spawn(t, 1); if (taken !== null) { const b = boostFor(taken); c.boost = b.seconds; c.power = b.power; } for (let i = 0; i < 360; i++) stepCar(c, autopilot(c, t), t, false); return c.dist; };
  const d = [run(0.05), run(0.4), run(0.9), run(null)]; console.log(d.map((v) => v.toFixed(0)).join(' > '));
  assert.ok(d[0] > d[1] && d[1] > d[2] && d[2] > d[3]);
});
test('no input means no movement', () => { const t = TRACKS[0], c = spawn(t, 0), x = c.x; stepCar(c, NO_INPUT, t, false); assert.equal(c.x, x); });
