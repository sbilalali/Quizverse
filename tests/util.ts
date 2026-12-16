import type { CarState, Track } from '../shared/race.ts';

/** Test helper that steers toward the road ahead. Only used by tests, never by the game. */
export function autopilot(c: Pick<CarState, 'x' | 'z' | 'h' | 'idx'>, t: Track) {
  const p = t.pts[(c.idx + 7) % t.pts.length], want = Math.atan2(p.x - c.x, p.z - c.z);
  const d = Math.atan2(Math.sin(want - c.h), Math.cos(want - c.h));
  return { throttle: 1, brake: 0, steer: Math.max(-1, Math.min(1, -d * 3)), jump: false };
}
