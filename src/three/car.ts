import * as THREE from 'three';
import type { Avatar, Car } from '../../shared/types.ts';
import { add, bolt, box, cap, cone, cyl, dome, flame, group, heart, mat, shade, sph, star, texture, tor } from './kit.ts';
import { buildCharacter, type Character, type DriveState } from './character.ts';

const PI = Math.PI; const tex = new Map<string, THREE.Texture>();
function paintMat(c: Car) {
  const t = (key: string, draw: (g: CanvasRenderingContext2D, s: number) => void) => { let x = tex.get(key); if (!x) tex.set(key, (x = texture(256, draw))); return x; };
  switch (c.skin) {
    case 'matte': return mat(c.paint, { rough: 0.95 });
    case 'metal': return mat(c.paint, { metal: 0.85, rough: 0.22 });
    case 'galaxy': return mat('#ffffff', { rough: 0.25, metal: 0.2, map: t('galaxy' + c.paint, (g, s) => { const l = g.createLinearGradient(0, 0, s, s); l.addColorStop(0, '#1b0f4a'); l.addColorStop(0.5, c.paint); l.addColorStop(1, '#0c1640'); g.fillStyle = l; g.fillRect(0, 0, s, s); for (let i = 0; i < 150; i++) { g.fillStyle = ['#fff', '#ffd9f6', '#bfe3ff'][i % 3]; g.beginPath(); g.arc((i * 97) % s, (i * 57 + i * i) % s, i % 9 ? 1.3 : 3, 0, 7); g.fill(); } }) });
    case 'candy': return mat('#ffffff', { rough: 0.3, map: t('candy' + c.paint, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.strokeStyle = c.paint; g.lineWidth = 26; for (let i = -6; i < 12; i++) { g.beginPath(); g.moveTo(i * 51.2, 0); g.lineTo(i * 51.2 + s, s); g.stroke(); } }) });
    case 'carbon': return mat('#ffffff', { rough: 0.35, metal: 0.4, map: t('carbon' + c.paint, (g, s) => { g.fillStyle = '#1c1d27'; g.fillRect(0, 0, s, s); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { g.fillStyle = (x + y) % 4 < 2 ? '#2d2f3d' : '#15161d'; g.fillRect(x * 8, y * 8, 8, 8); } g.fillStyle = c.paint; g.globalAlpha = 0.28; g.fillRect(0, 0, s, s); }) });
    default: return mat(c.paint, { rough: 0.22, metal: 0.05 });
  }
}

export interface CarModel { root: THREE.Group; driver: Character | null; update(o: { t: number; dt: number; v: number; steer: number; boost: number; cheer: boolean; y: number }): void; firstPerson(on: boolean): void }

/** A car facing +Z with an open cockpit, so the player's character is always visible at the wheel. */
export function buildCar(c: Car, avatar?: Avatar): CarModel {
  const root = new THREE.Group(), body = group(root), P = paintMat(c), D = mat(shade(c.paint, -0.35), { rough: 0.35 }), K = mat('#211a38', { rough: 0.5 }), W = mat('#ffffff', { rough: 0.25 }), lamp = mat('#fff6c9', { glow: '#ffe68a' }), tail = mat('#ff4058', { glow: '#d4183a' }), chrome = mat('#e8ecf7', { metal: 0.9, rough: 0.18 }), glass = mat('#bfe6ff', { opacity: 0.38, rough: 0.05 }), m = c.model;
  let wr = 0.42, ww = 0.36, wx = 0.95, wzF = 1.25, wzB = -1.25, seat: [number, number, number] = [0, 0.42, -0.35], wheelZ = 0.42, hood: [number, number, number, number] = [0, 0.86, 1.2, 0.06], side: [number, number, number] = [0.93, 0.62, -0.1], wheelY = 0;
  const lampAt = (x: number, y: number, z: number, r = 0.15) => { add(body, sph(r), lamp, [x, y, z], [0, 0, 0], [1, 1, 0.5]); add(body, sph(r), lamp, [-x, y, z], [0, 0, 0], [1, 1, 0.5]); };
  const exhaust: [number, number, number][] = [];
  if (m === 'kart') {
    add(body, box(1.3, 0.3, 3.1, 0.14), P, [0, 0.42, 0]); add(body, box(1.15, 0.42, 1, 0.2), P, [0, 0.62, 1.15], [0.12, 0, 0]); add(body, box(1.85, 0.22, 0.5, 0.1), D, [0, 0.36, 1.72]); for (const x of [-1, 1]) add(body, box(0.4, 0.4, 1.5, 0.18), D, [x * 0.82, 0.45, -0.05]);
    add(body, box(1, 0.5, 0.5, 0.15), K, [0, 0.66, -1.2]); add(body, box(1.7, 0.1, 0.42, 0.05), P, [0, 1.32, -1.62]); for (const x of [-0.5, 0.5]) add(body, box(0.1, 0.55, 0.12, 0.04), K, [x, 1.05, -1.55]); lampAt(0.42, 0.66, 1.68, 0.13); exhaust.push([-0.4, 0.5, -1.75], [0.4, 0.5, -1.75]); hood = [0, 0.86, 1.2, 0.12]; side = [1.03, 0.46, -0.05];
  } else if (m === 'bubble') {
    add(body, sph(1), P, [0, 0.72, 0], [0, 0, 0], [1.12, 0.6, 1.75]); add(body, tor(0.72, 0.12), D, [0, 1.12, -0.3], [PI / 2, 0, 0], [1, 1.15, 1]); add(body, box(2, 0.24, 3.1, 0.12), D, [0, 0.4, 0]); lampAt(0.55, 0.78, 1.52, 0.24); add(body, tor(0.28, 0.035, PI), K, [0, 0.66, 1.68], [0, 0, PI]);
    for (const x of [-0.5, 0.5]) add(body, sph(0.13), tail, [x, 0.75, -1.65]); exhaust.push([0.35, 0.45, -1.7]); wr = 0.38; hood = [0, 1.18, 1.05, 0.42]; side = [1.09, 0.8, 0.35]; wzF = 1.1; wzB = -1.1;
  } else if (m === 'sport') {
    add(body, box(1.95, 0.42, 3.9, 0.2), P, [0, 0.52, 0]); add(body, box(1.75, 0.22, 1.6, 0.1), P, [0, 0.74, 1], [0.09, 0, 0]); add(body, box(1.85, 0.34, 1.2, 0.15), P, [0, 0.8, -1.3]); add(body, box(2.02, 0.14, 3.6, 0.06), K, [0, 0.32, 0]); for (const x of [-1, 1]) { add(body, box(0.34, 0.24, 0.9, 0.1), D, [x * 0.9, 0.82, -0.95]); add(body, box(0.42, 0.1, 0.16, 0.04), lamp, [x * 0.66, 0.66, 1.87], [0, 0, x * 0.2]); add(body, box(0.55, 0.09, 0.08, 0.03), tail, [x * 0.58, 0.72, -1.95]); add(body, box(0.08, 0.36, 0.14, 0.03), K, [x * 0.7, 1.1, -1.65]); }
    add(body, box(1.95, 0.09, 0.46, 0.04), P, [0, 1.3, -1.72]); exhaust.push([-0.45, 0.42, -2], [0.45, 0.42, -2]); hood = [0, 0.89, 1.15, 0.1]; side = [0.99, 0.56, 0.05]; wzF = 1.3; wzB = -1.25;
  } else if (m === 'retro') {
    add(body, box(1.3, 0.6, 2.1, 0.28), P, [0, 0.75, 1.05]); add(body, box(1.6, 0.55, 1.9, 0.26), P, [0, 0.7, -0.75]); for (const x of [-1, 1]) { add(body, cap(0.26, 0.75), D, [x * 0.92, 0.68, 1.2], [PI / 2 - 0.12, 0, 0], [0.85, 1, 0.8]); add(body, cap(0.28, 0.7), D, [x * 0.92, 0.68, -1.15], [PI / 2 + 0.12, 0, 0], [0.85, 1, 0.8]); add(body, box(0.3, 0.1, 1.4, 0.04), chrome, [x * 0.95, 0.4, 0]); add(body, sph(0.2), chrome, [x * 0.58, 0.98, 1.95]); } lampAt(0.58, 0.98, 2.06, 0.17);
    for (let i = 0; i < 5; i++) add(body, box(0.07, 0.48, 0.08, 0.03), chrome, [(i - 2) * 0.15, 0.75, 2.1]); add(body, box(1.9, 0.14, 0.18, 0.06), chrome, [0, 0.4, 2.15]); add(body, cyl(0.38, 0.38, 0.22), K, [0, 0.95, -1.78], [PI / 2, 0, 0]); exhaust.push([0.5, 0.4, -1.8]); hood = [0, 1.07, 1.15, 0]; side = [0.82, 0.78, -0.35]; wr = 0.45;
  } else if (m === 'truck') {
    wheelY = 0.5; wr = 0.72; ww = 0.6; wx = 1.15; wzF = 1.25; wzB = -1.25; seat = [0, 1.05, -0.2]; add(body, box(1.8, 0.6, 3.6, 0.16), P, [0, 1.25, 0]); add(body, box(1.7, 0.3, 1.2, 0.12), P, [0, 1.62, 1.1]); add(body, box(1.85, 0.36, 1.2, 0.1), D, [0, 1.6, -1.2]); add(body, box(1.3, 0.24, 3, 0.08), K, [0, 0.82, 0]); add(body, box(2, 0.22, 0.24, 0.08), chrome, [0, 1.05, 1.88]); for (const x of [-1, 1]) { add(body, cyl(0.07, 0.07, 1.1), chrome, [x * 0.78, 2.1, -0.95]); add(body, cap(0.05, 0.5), chrome, [x * 0.6, 0.7, 1.2], [0, 0, x * 0.6]); add(body, cap(0.05, 0.5), chrome, [x * 0.6, 0.7, -1.2], [0, 0, x * 0.6]); } lampAt(0.6, 1.4, 1.8, 0.17); for (const x of [-0.45, -0.15, 0.15, 0.45]) add(body, sph(0.1), lamp, [x, 2.62, -0.9]); add(body, box(1.5, 0.1, 0.12, 0.04), chrome, [0, 2.5, -0.95]); exhaust.push([-0.78, 2.7, -0.95], [0.78, 2.7, -0.95]); hood = [0, 1.8, 1.1, 0]; side = [0.92, 1.28, -0.1]; wheelZ = 0.55;
  } else {
    wr = 0.48; ww = 0.5; wx = 1.1; wzF = 1.55; wzB = -1.45; add(body, box(0.85, 0.48, 3, 0.2), P, [0, 0.56, -0.25]); add(body, cone(0.36, 1.7, 16), P, [0, 0.52, 1.85], [PI / 2, 0, 0], [1.1, 1, 0.75]); add(body, box(2.3, 0.07, 0.5, 0.03), D, [0, 0.3, 2.45]); for (const x of [-1, 1]) { add(body, box(0.06, 0.28, 0.55, 0.02), P, [x * 1.14, 0.42, 2.45]); add(body, box(0.6, 0.42, 1.6, 0.17), P, [x * 0.66, 0.5, -0.5]); add(body, box(0.08, 0.6, 0.5, 0.03), K, [x * 0.9, 1.05, -2]); for (const z of [wzF, wzB]) add(body, cap(0.035, 0.6), K, [x * 0.75, 0.5, z], [0, 0, PI / 2]); } add(body, box(1.9, 0.08, 0.5, 0.03), D, [0, 1.34, -2]); add(body, box(0.4, 0.5, 1, 0.16), P, [0, 0.98, -1.45]); add(body, box(0.2, 0.12, 0.06, 0.02), tail, [0, 0.6, -2.05]); exhaust.push([0, 0.55, -2.05]); hood = [0, 0.81, 0.95, 0.08]; side = [0.98, 0.52, -0.5];
  }

  // Cockpit, windscreen and steering wheel
  add(body, box(0.82, 0.12, 0.8, 0.05), K, [seat[0], seat[1] + 0.2, seat[2]]); add(body, box(0.8, 0.8, 0.16, 0.07), K, [seat[0], seat[1] + 0.6, seat[2] - 0.42], [-0.12, 0, 0]);
  const ws = add(body, dome(0.62, PI / 2.6), glass, [0, seat[1] + 0.46, wheelZ + 0.32], [0.95, 0, 0], [1.05, 1, 0.8]); ws.castShadow = false;
  const steer = group(body, [0, seat[1] + 0.72, wheelZ - 0.14]); steer.rotation.x = 0.45; const rim = group(steer); add(rim, tor(0.23, 0.04), K); add(rim, box(0.42, 0.06, 0.04, 0.02), chrome); add(rim, sph(0.07), mat(c.paint)); add(steer, cap(0.035, 0.3), K, [0, 0, 0.18], [PI / 2, 0, 0]);

  // Stickers on the hood and both doors
  if (c.sticker === 'stripe') for (const x of [-0.16, 0.16]) add(body, box(0.16, 0.03, 1.15, 0.01), W, [x, hood[1] - 0.005, hood[2]], [hood[3], 0, 0]);
  else if (c.sticker !== 'none') { const g = { star: star(0.28), bolt: bolt(0.3), flame: flame(0.4), heart: heart(0.27) }[c.sticker as 'star']!, col = mat({ star: '#ffd43b', bolt: '#ffe14d', flame: '#ff7a1a', heart: '#ff4f86' }[c.sticker as 'star']!, { rough: 0.4 }); add(body, g, col, [hood[0], hood[1] + 0.01, hood[2]], [-PI / 2 + hood[3], 0, PI]); for (const x of [-1, 1]) add(body, g, col, [x * side[0], side[1], side[2]], [0, x * PI / 2, 0], 0.95); }

  // Wheels
  const rimMat = { classic: mat('#f2f3fa'), chrome, star: mat('#ffd43b', { metal: 0.5, rough: 0.3 }), neon: mat('#4ff5ff', { glow: '#1fd6f0' }), gold: mat('#ffbf2e', { metal: 0.85, rough: 0.22 }) }[c.wheels] ?? W;
  const wheels: { pivot: THREE.Group; spin: THREE.Group; front: boolean }[] = [];
  for (const front of [true, false]) for (const x of [-1, 1]) {
    const pivot = group(root, [x * wx, wr, front ? wzF : wzB]), spin = group(pivot); add(spin, cyl(wr, wr, ww, 24), mat('#1f1b2e', { rough: 0.95 }), [0, 0, 0], [0, 0, PI / 2]); add(spin, cyl(wr * 0.62, wr * 0.62, ww + 0.03, 20), rimMat, [0, 0, 0], [0, 0, PI / 2]);
    const f = (ww / 2 + 0.03) * x; if (c.wheels === 'star') add(spin, star(wr * 0.5, 0.05), mat('#5b3bd6'), [f, 0, 0], [0, PI / 2, 0]); else for (let i = 0; i < 5; i++) add(spin, box(0.05, wr * 0.95, wr * 0.16, 0.02), K, [f, 0, 0], [(i / 5) * PI, 0, 0]); add(spin, sph(wr * 0.16), c.wheels === 'gold' ? K : mat(c.paint), [f, 0, 0]);
    if (m === 'truck') for (let i = 0; i < 12; i++) { const u = (i / 12) * PI * 2; add(spin, box(ww, 0.1, 0.16, 0.03), mat('#1f1b2e', { rough: 0.95 }), [0, Math.cos(u) * wr, Math.sin(u) * wr], [u, 0, 0]); }
    wheels.push({ pivot, spin, front });
  }

  // Boost flames
  const flames = exhaust.map(([x, y, z]) => { const g = group(body, [x, y, z]); if (m === 'truck') g.rotation.x = PI / 2 - 0.4; const a = add(g, cone(0.24, 1.5, 12), mat('#ff8a1e', { basic: true, opacity: 0.85 }), [0, 0, -0.75], [-PI / 2, 0, 0]), b = add(g, cone(0.13, 1, 12), mat('#fff3a6', { basic: true, opacity: 0.95 }), [0, 0, -0.5], [-PI / 2, 0, 0]); a.castShadow = b.castShadow = false; g.visible = false; return g; });

  let driver: Character | null = null; const ds: DriveState = { steer: 0, boost: 0, cheer: false };
  if (avatar) { driver = buildCharacter(avatar); driver.root.scale.setScalar(0.8); driver.root.position.set(seat[0], seat[1] - 0.02, seat[2] + 0.02); body.add(driver.root); driver.update('drive', 0, 0, ds); }
  let roll = 0, pitch = 0, lastV = 0;
  return {
    root, driver,
    update({ t, dt, v, steer: st, boost, cheer, y }) {
      for (const w of wheels) { w.spin.rotation.x += (v * dt) / wr; if (w.front) w.pivot.rotation.y = -st * 0.42; }
      rim.rotation.z = st * 1.5; const acc = dt ? (v - lastV) / dt : 0; lastV = v;
      roll += (st * Math.min(1, Math.abs(v) / 25) * 0.09 - roll) * Math.min(1, dt * 8); pitch += (Math.max(-0.09, Math.min(0.07, -acc * 0.0022)) - (boost > 0 ? 0.05 : 0) - pitch) * Math.min(1, dt * 7);
      body.rotation.set(pitch, 0, roll); body.position.y = Math.sin(t * 24) * 0.008 + (y > 0 ? 0.05 : 0); void wheelY;
      flames.forEach((f, i) => { f.visible = boost > 0; const k = 0.75 + Math.sin(t * 45 + i) * 0.2 + Math.min(1, boost) * 0.3; f.scale.set(k, k, k * 1.15); });
      ds.steer = st; ds.boost = boost; ds.cheer = cheer; driver?.update('drive', t, dt, ds);
    },
    firstPerson(on) { if (driver) driver.root.visible = !on; },
  };
}
