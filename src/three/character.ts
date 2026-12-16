import * as THREE from 'three';
import type { Avatar } from '../../shared/types.ts';
import { add, bolt, box, cap, cone, cyl, dome, group, half, mat, shade, sph, star, tor } from './kit.ts';

export type Anim = 'idle' | 'walk' | 'run' | 'jump' | 'dance' | 'celebrate' | 'win' | 'lose' | 'drive' | 'hit';
export const ANIMS: { key: Anim; name: string }[] = [{ key: 'idle', name: 'Idle' }, { key: 'walk', name: 'Walk' }, { key: 'run', name: 'Run' }, { key: 'jump', name: 'Jump' }, { key: 'dance', name: 'Dance' }, { key: 'celebrate', name: 'Celebrate' }, { key: 'win', name: 'Win' }, { key: 'lose', name: 'Lose' }, { key: 'drive', name: 'Drive' }];
export interface DriveState { steer: number; boost: number; cheer: boolean }
export interface Character { root: THREE.Group; update(anim: Anim, t: number, dt: number, drive?: DriveState): void }

interface Head { rx: number; ry: number; rz: number; box: boolean }
const PI = Math.PI;

function face(h: THREE.Group, a: Avatar, s: Head, o: { muzzle?: string; nose?: string; eyes?: 'one' | 'led'; big?: boolean }) {
  const z = (x: number, y: number) => (s.box ? s.rz : s.rz * Math.sqrt(Math.max(0.1, 1 - (x / s.rx) ** 2 - (y / s.ry) ** 2)));
  const dark = mat(o.eyes === 'led' ? '#8ff5ff' : '#1d1430', o.eyes === 'led' ? { glow: '#4fe3ff' } : { rough: 0.2 }), white = mat('#ffffff', { rough: 0.25 });
  const ey = o.eyes === 'one' ? 0.1 : 0.02, ex = 0.23, f = a.face, lids: THREE.Object3D[] = [];
  const eye = (x: number, kind: string, size = 1) => {
    const g = group(h, [x, ey, z(x, ey)]); if (!s.box) g.rotation.y = x * 0.9;
    if (kind === 'arc') add(g, tor(0.085, 0.024, PI), dark, [0, -0.03, 0.02]);
    else if (kind === 'shut') add(g, tor(0.085, 0.024, PI), dark, [0, 0.03, 0.02], [0, 0, PI]);
    else {
      add(g, sph(0.1 * size), dark, [0, 0, 0], [0, 0, 0], [0.82, kind === 'wide' ? 1.3 : 1.12, 0.45]);
      if (o.eyes !== 'led') { add(g, sph(0.034 * size), white, [-0.026 * size, 0.045 * size, 0.04 * size], [0, 0, 0], [1, 1, 0.5]); add(g, sph(0.016 * size), white, [0.03 * size, -0.035 * size, 0.042 * size], [0, 0, 0], [1, 1, 0.5]); }
      lids.push(g);
    }
    if (kind === 'half') add(g, box(0.22, 0.1, 0.1, 0.04), mat(shade(h.userData.skin, -0.12)), [0, 0.075, 0.015]);
    if (kind === 'angry') add(g, box(0.2, 0.045, 0.05, 0.02), mat(h.userData.brow), [0, 0.135, 0.02], [0, 0, x < 0 ? -0.38 : 0.38]);
  };
  if (o.eyes === 'one') {
    add(h, sph(0.25), white, [0, ey, z(0, ey) - 0.06], [0, 0, 0], [1, 1, 0.55]); const g = group(h, [0, ey, z(0, ey) + 0.07]); lids.push(g);
    add(g, sph(0.14), mat('#27b3a5', { rough: 0.2 }), [0, 0, 0], [0, 0, 0], [1, 1, 0.35]); add(g, sph(0.085), dark, [0, 0, 0.03], [0, 0, 0], [1, 1, 0.35]); add(g, sph(0.035), white, [-0.04, 0.05, 0.06]);
    if (f === 'sleepy' || f === 'cool') add(h, dome(0.262), mat(shade(h.userData.skin, -0.1)), [0, ey + 0.02, z(0, ey) - 0.06], [0.5, 0, 0], [1, 1, 0.65]);
    if (f === 'angry') add(h, box(0.42, 0.07, 0.08, 0.03), mat(shade(h.userData.skin, -0.5)), [0, ey + 0.25, z(0, ey)], [0, 0, 0.18]);
  } else {
    const kind = f === 'sleepy' ? 'half' : f === 'wow' ? 'wide' : f === 'angry' ? 'angry' : f === 'grin' ? 'arc' : f === 'cool' ? 'half' : 'open';
    eye(-ex, kind, o.big ? 1.25 : 1); eye(ex, f === 'wink' ? 'arc' : kind, o.big ? 1.25 : 1);
  }
  if (o.eyes !== 'led') for (const x of [-0.36, 0.36]) { const y = -0.12, c = add(h, sph(0.07), mat('#ff7f9f', { opacity: 0.55, rough: 1 }), [x * (s.box ? 0.95 : 0.92), y, z(x * 0.92, y) - 0.005], [0, 0, 0], [1.1, 0.7, 0.25]); c.castShadow = false; if (!s.box) c.rotation.y = x * 1.6; }
  let mz = z(0, -0.2), my = -0.2;
  if (o.muzzle) { add(h, sph(0.2), mat(o.muzzle), [0, -0.17, mz - 0.03], [0, 0, 0], [1.15, 0.78, 0.7]); mz += 0.105; my = -0.2; }
  if (o.nose) add(h, sph(0.062), mat(o.nose, { rough: 0.3 }), [0, -0.085, mz + 0.005], [0, 0, 0], [1.25, 0.85, 0.8]);
  const red = mat('#8c1f3f', { basic: true }), pink = mat('#ff7a93', { basic: true }), mouth = group(h, [0, my, mz + 0.018]);
  if (f === 'grin') { add(mouth, half(0.125), red, [0, 0.03, 0.02]); add(mouth, box(0.2, 0.035, 0.02, 0.01), white, [0, 0.012, 0.025]); }
  else if (f === 'wow') add(mouth, sph(0.065), red, [0, -0.01, 0], [0, 0, 0], [0.85, 1.15, 0.3]);
  else if (f === 'cool') add(mouth, cap(0.018, 0.12), dark, [0.03, 0, 0], [0, 0, PI / 2 + 0.28]);
  else if (f === 'angry') add(mouth, tor(0.07, 0.02, PI), dark, [0, -0.06, 0]);
  else if (f === 'sleepy') add(mouth, cap(0.016, 0.07), dark, [0, 0, 0], [0, 0, PI / 2]);
  else if (f === 'tongue') { add(mouth, tor(0.085, 0.02, PI), dark, [0, 0.03, 0], [0, 0, PI]); add(mouth, sph(0.055), pink, [0.025, -0.07, 0], [0, 0, 0], [0.9, 1.2, 0.4]); }
  else add(mouth, tor(0.085, 0.02, PI), dark, [0, 0.03, 0], [0, 0, PI]);
  return lids;
}

function hair(h: THREE.Group, a: Avatar, under: boolean) {
  let k = a.hair; if (k === 'none') return; if (under && ['spiky', 'mohawk', 'bun', 'afro', 'curly'].includes(k)) k = 'short';
  const m = mat(a.hairColor, { rough: 0.75 }), back = () => { add(h, box(1.1, 0.4, 1.02, 0.19), m, [0, 0.33, -0.035]); add(h, box(1.1, 0.62, 0.36, 0.16), m, [0, 0.12, -0.37]); }, fringe = () => { for (const [x, y, r] of [[-0.32, 0.26, 0.25], [-0.02, 0.29, 0.1], [0.3, 0.27, -0.22]]) add(h, box(0.38, 0.2, 0.14, 0.07), m, [x, y, 0.45], [0, 0, r]); };
  if (k === 'short') { back(); fringe(); for (const x of [-0.53, 0.53]) add(h, box(0.09, 0.3, 0.3, 0.04), m, [x, 0.16, 0.05]); }
  if (k === 'spiky') { back(); for (let i = 0; i < 9; i++) { const x = ((i % 3) - 1) * 0.33, z = (Math.floor(i / 3) - 1) * 0.3; add(h, cone(0.2, 0.46, 8), m, [x, 0.6, z], [z * 0.9 + 0.1, 0, -x * 0.9]); } for (const x of [-0.3, 0, 0.3]) add(h, cone(0.14, 0.32, 8), m, [x, 0.33, 0.47], [2.5, 0, x * 0.8]); }
  if (k === 'bob' || k === 'long') { back(); fringe(); const l = k === 'bob' ? 0.72 : 1.15; for (const x of [-0.53, 0.53]) add(h, box(0.16, l * 0.9, 0.52, 0.08), m, [x, 0.36 - l * 0.45, -0.06]); add(h, box(1.12, l, 0.24, 0.11), m, [0, 0.4 - l / 2, -0.46]); }
  if (k === 'bun') { back(); fringe(); add(h, sph(0.27), m, [0, 0.72, -0.12]); add(h, tor(0.19, 0.045), mat('#ff6fae'), [0, 0.54, -0.1], [PI / 2, 0, 0]); }
  if (k === 'pigtails') { back(); fringe(); for (const x of [-1, 1]) { add(h, sph(0.1), mat('#ff6fae'), [x * 0.58, 0.16, -0.12]); add(h, cap(0.14, 0.34), m, [x * 0.7, -0.12, -0.14], [0, 0, x * 0.25]); } }
  if (k === 'mohawk') { add(h, box(1.06, 0.28, 0.98, 0.14), mat(shade(a.hairColor, -0.3)), [0, 0.35, -0.02], [0, 0, 0], [0.99, 0.6, 0.99]); for (let i = 0; i < 6; i++) add(h, box(0.2, 0.42 - Math.abs(i - 2.3) * 0.04, 0.22, 0.07), m, [0, 0.62 - Math.max(0, i - 3) * 0.1, 0.38 - i * 0.17], [-0.25 + i * 0.12, 0, 0]); }
  if (k === 'curly') { back(); for (let i = 0; i < 20; i++) { const u = i * 2.4, r = 0.2 + 0.35 * Math.sqrt(i / 20); add(h, sph(0.17), m, [Math.cos(u) * r, 0.5 - r * 0.22, Math.sin(u) * r - 0.02]); } for (const x of [-0.3, -0.1, 0.12, 0.32]) add(h, sph(0.13), m, [x, 0.32, 0.43]); }
  if (k === 'afro') { add(h, sph(0.74), m, [0, 0.34, -0.22], [0, 0, 0], [1.02, 0.86, 0.82]); for (let i = 0; i < 7; i++) add(h, sph(0.18), m, [-0.45 + i * 0.15, 0.38 + Math.sin((i / 6) * PI) * 0.06, 0.36]); }
}

function hat(h: THREE.Group, key: string, top: number, w: number, color: string) {
  const g = group(h, [0, top, 0]); g.scale.setScalar(w); const m = mat(color), d = mat(shade(color, -0.3)), gold = mat('#ffc42e', { metal: 0.7, rough: 0.25 });
  if (key === 'cap') { add(g, dome(0.56), m, [0, -0.14, 0], [0, 0, 0], [1, 0.78, 1]); add(g, cyl(0.42, 0.42, 0.05), d, [0, -0.12, 0.42], [0.12, 0, 0], [0.95, 1, 0.85]); add(g, sph(0.05), d, [0, 0.3, 0]); }
  if (key === 'beanie') { add(g, dome(0.57), m, [0, -0.16, 0], [0, 0, 0], [1, 0.95, 1]); add(g, tor(0.53, 0.09), d, [0, -0.14, 0], [PI / 2, 0, 0]); add(g, sph(0.14), mat('#ffffff', { rough: 1 }), [0, 0.46, 0]); }
  if (key === 'headphones') { add(g, tor(0.6, 0.055, PI), mat('#2a2440'), [0, -0.4, 0]); for (const x of [-0.6, 0.6]) { add(g, cyl(0.2, 0.2, 0.16), m, [x, -0.46, 0], [0, 0, PI / 2]); add(g, cyl(0.13, 0.13, 0.2), mat('#ffffff'), [x, -0.46, 0], [0, 0, PI / 2]); } }
  if (key === 'party') { add(g, cone(0.3, 0.68), m, [0, 0.24, 0]); for (let i = 0; i < 7; i++) add(g, sph(0.05), mat(['#ffd43b', '#ff6fae', '#4fd1ff'][i % 3]), [Math.cos(i * 2.2) * (0.25 - i * 0.027), i * 0.07, Math.sin(i * 2.2) * (0.25 - i * 0.027)]); add(g, sph(0.1), mat('#ffd43b'), [0, 0.6, 0]); }
  if (key === 'cowboy') { const b = mat('#a8693a'); add(g, cyl(0.86, 0.86, 0.055, 28), b, [0, -0.06, 0], [0, 0, 0], [1, 1, 0.78]); add(g, cyl(0.36, 0.45, 0.42), b, [0, 0.15, 0]); add(g, cyl(0.455, 0.465, 0.09), mat('#4a2a17'), [0, 0, 0]); add(g, star(0.1, 0.05), gold, [0, 0.02, 0.48]); }
  if (key === 'helmet') { add(g, dome(0.67, 1.85), mat(color, { rough: 0.2 }), [0, -0.44, -0.05], [-0.28, 0, 0], [1, 1.05, 1]); add(g, box(0.17, 0.05, 1.05, 0.02), mat('#ffffff', { rough: 0.2 }), [0, 0.25, -0.1]); add(g, box(0.96, 0.11, 0.14, 0.05), mat('#20163c', { rough: 0.1 }), [0, -0.1, 0.5]); }
  if (key === 'wizard') { const p = mat('#4d35c9'); add(g, cyl(0.78, 0.78, 0.05, 28), p, [0, -0.08, 0]); add(g, cone(0.46, 0.75), p, [0, 0.28, 0]); add(g, cone(0.22, 0.45), p, [0.09, 0.72, 0], [0, 0, -0.42]); add(g, cyl(0.45, 0.47, 0.1), gold, [0, 0, 0]); add(g, star(0.13, 0.05), gold, [0, 0.24, 0.38], [-0.5, 0, 0]); }
  if (key === 'crown') { add(g, cyl(0.42, 0.38, 0.22, 24), gold, [0, 0.04, 0]); for (let i = 0; i < 6; i++) { const u = (i / 6) * PI * 2; add(g, cone(0.11, 0.26, 10), gold, [Math.sin(u) * 0.36, 0.25, Math.cos(u) * 0.36]); add(g, sph(0.055), mat(['#ff4d6d', '#4fb3ff', '#5fe08a'][i % 3], { rough: 0.1, glow: '#331122' }), [Math.sin(u) * 0.41, 0.06, Math.cos(u) * 0.41]); } }
  if (key === 'halo') { const t = add(g, tor(0.36, 0.05), mat('#ffe066', { glow: '#ffcf33' }), [0, 0.32, 0], [PI / 2 - 0.15, 0, 0]); t.castShadow = false; }
}

/** Builds a small big-headed character facing +Z, with its feet at the origin. About 2.1 units tall. */
export function buildCharacter(a: Avatar): Character {
  const root = new THREE.Group(), rig = group(root), hips = group(rig, [0, 0.5, 0]), sp = a.species;
  const human = sp === 'human' || sp === 'elf', bot = sp === 'robot' || sp === 'retrobot', boxy = human || bot;
  const skin = human ? a.skin : a.fur, light = shade(skin, 0.55), limb = mat(skin, bot ? { metal: 0.55, rough: 0.35 } : {}), shoe = mat(a.shoes), o = a.outfit;
  const shirtC = o === 'suit' ? '#2b2f4a' : o === 'astronaut' ? '#f1f3fb' : a.outfitColor, shirt = mat(shirtC), trim = mat(shade(shirtC, o === 'astronaut' ? -0.25 : 0.45)), dark = mat(shade(shirtC, -0.3));
  const pantsC = o === 'racer' || o === 'astronaut' || o === 'hero' ? shirtC : o === 'suit' ? '#2b2f4a' : o === 'overalls' ? '#3b63c4' : a.pants, pants = mat(pantsC), robe = o === 'wizard' || o === 'dress';

  // Body
  const torso = group(hips), B = boxy ? box(0.64, 0.62, 0.44, 0.13) : box(0.68, 0.64, 0.54, 0.25);
  add(torso, B, o === 'overalls' ? mat(a.outfitColor) : shirt, [0, 0.29, 0]);
  if (!robe) add(torso, boxy ? box(0.6, 0.2, 0.42, 0.09) : box(0.62, 0.24, 0.5, 0.11), pants, [0, 0.05, 0]);
  if (o === 'stripes') for (const y of [0.15, 0.31, 0.47]) add(torso, boxy ? box(0.655, 0.075, 0.455, 0.035) : box(0.69, 0.075, 0.55, 0.035), mat('#ffffff'), [0, y, 0]);
  if (o === 'tee') add(torso, star(0.13, 0.03), trim, [0, 0.33, boxy ? 0.225 : 0.275]);
  if (o === 'hoodie') { add(torso, tor(0.23, 0.085), dark, [0, 0.57, -0.02], [PI / 2 - 0.25, 0, 0]); add(torso, box(0.38, 0.17, 0.06, 0.03), dark, [0, 0.16, boxy ? 0.215 : 0.26]); for (const x of [-0.07, 0.07]) add(torso, cap(0.014, 0.13), mat('#ffffff'), [x, 0.42, boxy ? 0.235 : 0.285]); }
  if (o === 'overalls') { add(torso, box(0.4, 0.3, 0.06, 0.03), pants, [0, 0.28, boxy ? 0.215 : 0.26]); for (const x of [-0.17, 0.17]) { add(torso, box(0.085, 0.36, boxy ? 0.47 : 0.57, 0.03), pants, [x, 0.45, 0]); add(torso, sph(0.035), mat('#ffd43b'), [x, 0.39, boxy ? 0.25 : 0.3]); } }
  if (o === 'racer') { add(torso, box(0.15, 0.63, 0.47, 0.03), mat('#ffffff'), [0, 0.3, boxy ? 0 : 0.05]); add(torso, bolt(0.11, 0.03), dark, [0.2, 0.42, boxy ? 0.235 : 0.28]); add(torso, box(0.66, 0.08, boxy ? 0.46 : 0.56, 0.03), mat('#20163c'), [0, 0.06, 0]); }
  if (o === 'dress') { add(torso, cyl(0.31, 0.56, 0.48, 26), shirt, [0, 0.05, 0]); add(torso, tor(0.54, 0.035), trim, [0, -0.17, 0], [PI / 2, 0, 0]); add(torso, tor(0.32, 0.045), trim, [0, 0.25, 0], [PI / 2, 0, 0], [1, 0.75, 1]); }
  if (o === 'suit') { add(torso, box(0.2, 0.45, 0.05, 0.02), mat('#ffffff'), [0, 0.36, boxy ? 0.21 : 0.26]); add(torso, box(0.075, 0.33, 0.05, 0.02), mat(a.outfitColor), [0, 0.35, boxy ? 0.23 : 0.28]); }
  if (o === 'astronaut') { add(torso, box(0.36, 0.22, 0.09, 0.04), mat('#4a5578'), [0, 0.27, boxy ? 0.22 : 0.26]); for (const [x, c] of [[-0.1, '#ff4d6d'], [0, '#ffd43b'], [0.1, '#4fd1ff']] as const) add(torso, sph(0.032), mat(c, { glow: c }), [x, 0.29, boxy ? 0.27 : 0.31]); add(torso, tor(0.29, 0.06), trim, [0, 0.6, 0], [PI / 2, 0, 0]); add(torso, box(0.48, 0.55, 0.22, 0.08), mat('#dfe4f3'), [0, 0.36, -0.3]); }
  if (o === 'wizard') { add(torso, cyl(0.31, 0.52, 0.72, 24), shirt, [0, -0.04, 0]); add(torso, tor(0.33, 0.04), mat('#ffc42e', { metal: 0.6, rough: 0.3 }), [0, 0.16, 0], [PI / 2, 0, 0]); add(torso, star(0.12, 0.03), mat('#ffd43b'), [0, 0.4, boxy ? 0.23 : 0.28]); }
  if (o === 'hero') { add(torso, star(0.17, 0.04), mat('#ffd43b'), [0, 0.35, boxy ? 0.225 : 0.275]); add(torso, box(0.67, 0.09, boxy ? 0.47 : 0.57, 0.03), mat('#ffd43b'), [0, 0.05, 0]); }
  if (!boxy && !robe && o === 'tee') add(torso, sph(0.22), mat(light), [0, 0.1, 0.18], [0, 0, 0], [1, 0.7, 0.6]);

  // Arms and legs
  const arm = (x: number) => { const g = group(torso, [x, 0.5, 0]); add(g, boxy ? box(0.2, 0.36, 0.22, 0.08) : cap(0.1, 0.2), o === 'tee' ? limb : shirt, [0, -0.16, 0]); if (o === 'tee') add(g, box(0.23, 0.18, 0.25, 0.08), shirt, [0, -0.06, 0]); if (o === 'stripes') add(g, box(0.215, 0.07, 0.235, 0.03), mat('#ffffff'), [0, -0.2, 0]); add(g, sph(0.115), o === 'astronaut' || o === 'racer' ? mat('#20163c') : limb, [0, -0.38, 0.01]); return g; };
  const leg = (x: number) => { const g = group(hips, [x, 0.02, 0]); add(g, boxy ? box(0.25, 0.36, 0.28, 0.08) : cap(0.125, 0.14), robe ? limb : pants, [0, -0.19, 0]); add(g, box(0.27, 0.17, 0.4, 0.08), shoe, [0, -0.43, 0.05]); add(g, box(0.28, 0.05, 0.42, 0.02), mat(shade(a.shoes, -0.35)), [0, -0.495, 0.05]); return g; };
  const armA = arm(-0.42), armB = arm(0.42), legA = leg(-0.165), legB = leg(0.165);

  // Head
  const head = group(torso, [0, 0.58, 0]), h = group(head, [0, 0.46, 0]), s: Head = boxy ? { rx: 0.52, ry: 0.47, rz: 0.46, box: true } : { rx: 0.62, ry: 0.54, rz: 0.54, box: false };
  h.userData = { skin, brow: human ? a.hairColor : shade(skin, -0.5) };
  const main = mat(skin, bot ? { metal: 0.55, rough: 0.35 } : {}), L = mat(light), ear = mat(shade(skin, -0.15)), inner = mat('#ff9db5');
  if (boxy) add(h, box(1.04, 0.94, 0.92, bot ? 0.14 : 0.24), main); else add(h, sph(1), main, [0, 0, 0], [0, 0, 0], [s.rx, s.ry, s.rz]);
  const pair = (f: (x: number) => void) => { f(-1); f(1); };
  let lids: THREE.Object3D[] = []; const tail = group(torso, [0, 0.08, -0.26]);
  switch (sp) {
    case 'human': pair((x) => add(h, sph(0.11), main, [x * 0.53, -0.02, 0], [0, 0, 0], [0.6, 1, 0.8])); add(h, sph(0.05), ear, [0, -0.09, 0.47]); lids = face(h, a, s, {}); break;
    case 'elf': pair((x) => add(h, cone(0.13, 0.5, 12), main, [x * 0.68, 0.06, -0.02], [0, 0, x * -1.15], [1, 1, 0.5])); add(h, sph(0.05), ear, [0, -0.09, 0.47]); lids = face(h, a, s, {}); break;
    case 'cat': pair((x) => { add(h, cone(0.22, 0.4, 4), main, [x * 0.38, 0.5, 0], [0, PI / 4, x * -0.25]); add(h, cone(0.13, 0.26, 4), inner, [x * 0.375, 0.47, 0.085], [0, PI / 4, x * -0.25]); for (const y of [-0.1, -0.18]) add(h, cap(0.009, 0.24), mat('#ffffff'), [x * 0.52, y, 0.34], [0, x * 0.6, PI / 2 + x * (y + 0.14) * 3]); }); for (const x of [-0.12, 0, 0.12]) add(h, box(0.05, 0.16, 0.06, 0.02), mat(shade(skin, -0.28)), [x, 0.43, 0.3], [-0.65, 0, 0]); add(tail, cap(0.06, 0.5), main, [0, 0.2, -0.14], [-0.5, 0, 0]); add(tail, sph(0.075), L, [0, 0.45, -0.28]); lids = face(h, a, s, { muzzle: light, nose: '#ff7a93' }); break;
    case 'panda': pair((x) => { add(h, sph(0.19), mat('#2a2438'), [x * 0.43, 0.42, 0]); add(h, sph(0.17), mat('#2a2438'), [x * 0.24, 0.02, 0.44], [0, x * 0.3, x * -0.5], [0.9, 1.2, 0.35]); }); add(tail, sph(0.12), mat('#2a2438')); lids = face(h, a, s, { muzzle: '#ffffff', nose: '#2a2438' }); lids.forEach((l) => { l.position.z += 0.055; l.traverse((m) => { if (m === l.children[0]) (m as THREE.Mesh).material = mat('#0d0716', { rough: 0.1 }); }); }); break;
    case 'bear': case 'koala': { const r = sp === 'koala' ? 0.29 : 0.19; pair((x) => { add(h, sph(r), main, [x * (sp === 'koala' ? 0.55 : 0.43), sp === 'koala' ? 0.28 : 0.42, 0], [0, 0, 0], [1, 1, 0.6]); add(h, sph(r * 0.62), sp === 'koala' ? mat('#f5c3d2') : L, [x * (sp === 'koala' ? 0.56 : 0.43), sp === 'koala' ? 0.28 : 0.42, 0.1], [0, 0, 0], [1, 1, 0.5]); }); add(tail, sph(0.1), main); lids = face(h, a, s, { muzzle: light, nose: '#3a2430' }); if (sp === 'koala') add(h, sph(0.11), mat('#2d2a3d', { rough: 0.3 }), [0, -0.06, 0.6], [0, 0, 0], [0.9, 1.3, 0.6]); break; }
    case 'rabbit': pair((x) => { add(h, cap(0.12, 0.44), main, [x * 0.23, 0.76, -0.02], [0, 0, x * -0.14], [1, 1, 0.65]); add(h, cap(0.065, 0.34), inner, [x * 0.23, 0.76, 0.055], [0, 0, x * -0.14], [1, 1, 0.5]); }); add(tail, sph(0.14), mat('#ffffff')); lids = face(h, a, s, { muzzle: '#ffffff', nose: '#ff7a93' }); add(h, box(0.09, 0.08, 0.03, 0.01), mat('#ffffff'), [0, -0.27, 0.61]); break;
    case 'fox': pair((x) => { add(h, cone(0.24, 0.46, 4), main, [x * 0.4, 0.52, 0], [0, PI / 4, x * -0.22]); add(h, cone(0.13, 0.24, 4), mat('#3a2430'), [x * 0.42, 0.64, 0.02], [0, PI / 4, x * -0.22]); add(h, sph(0.27), mat('#fff4e6'), [x * 0.28, -0.17, 0.27], [0, 0, 0], [1, 0.8, 0.85]); }); add(tail, cap(0.15, 0.36), main, [0, 0.2, -0.22], [-0.75, 0, 0]); add(tail, sph(0.16), mat('#fff4e6'), [0, 0.42, -0.42]); lids = face(h, a, s, { muzzle: '#fff4e6', nose: '#2a1a28' }); break;
    case 'dog': pair((x) => add(h, cap(0.14, 0.3), mat(shade(skin, -0.35)), [x * 0.58, 0.12, 0], [0, 0, x * 0.28], [0.7, 1, 1])); add(h, sph(0.19), mat(shade(skin, -0.35)), [0.24, 0.06, 0.4], [0, 0.35, 0], [1, 1.2, 0.4]); add(tail, cap(0.065, 0.3), main, [0, 0.18, -0.1], [-0.5, 0, 0]); lids = face(h, a, s, { muzzle: '#fff4e6', nose: '#2a1a28' }); lids.forEach((l) => { l.position.z += 0.05; }); break;
    case 'penguin': add(h, sph(0.5), mat('#ffffff'), [0, -0.07, 0.11], [0, 0, 0], [0.98, 0.84, 0.94]); lids = face(h, { ...a, face: a.face }, { ...s, rz: 0.6 }, {}); add(h, cone(0.12, 0.24, 14), mat('#ff9f1c'), [0, -0.1, 0.68], [PI / 2, 0, 0], [1.2, 1, 0.75]); add(h, cone(0.07, 0.22, 8), main, [0, 0.6, 0], [-0.4, 0, 0]); break;
    case 'frog': pair((x) => { add(h, sph(0.21), main, [x * 0.3, 0.42, 0.14]); add(h, sph(0.16), mat('#ffffff', { rough: 0.2 }), [x * 0.3, 0.45, 0.22]); const e = add(h, sph(0.095), mat('#1d1430', { rough: 0.15 }), [x * 0.3, 0.45, 0.34], [0, 0, 0], [1, 1.1, 0.6]); lids.push(e); add(h, sph(0.08), mat('#ff8fa8', { opacity: 0.6 }), [x * 0.42, -0.08, 0.36], [0, 0, 0], [1, 0.7, 0.4]); }); add(h, tor(0.26, 0.022, PI), mat('#1d4a20'), [0, 0.02, 0.53], [0.25, 0, PI]); break;
    case 'lion': for (let i = 0; i < 14; i++) { const u = (i / 14) * PI * 2; add(h, sph(0.23), mat('#b8622a'), [Math.cos(u) * 0.6, Math.sin(u) * 0.55, -0.1]); } pair((x) => add(h, sph(0.14), main, [x * 0.46, 0.44, 0.12])); add(tail, cap(0.045, 0.46), main, [0, 0.2, -0.14], [-0.5, 0, 0]); add(tail, sph(0.11), mat('#b8622a'), [0, 0.44, -0.28]); lids = face(h, a, s, { muzzle: '#fff0d0', nose: '#6b3420' }); break;
    case 'cyclops': add(h, cap(0.035, 0.2), main, [0, 0.6, 0]); add(h, sph(0.1), mat('#ffd43b', { glow: '#7a5200' }), [0, 0.76, 0]); for (const [x, y] of [[-0.45, 0.28], [0.48, 0.2], [0.36, 0.38], [-0.5, -0.1]]) add(h, sph(0.08), mat(shade(skin, -0.25)), [x, y, 0.2], [0, 0, 0], [1, 1, 0.8]); lids = face(h, a, s, { eyes: 'one' }); pair((x) => add(h, cone(0.035, 0.08, 8), mat('#ffffff'), [x * 0.08, -0.2, 0.55], [PI, 0, 0])); break;
    case 'fuzzy': for (let i = 0; i < 26; i++) { const y = 1 - (i / 25) * 1.5, r = Math.sqrt(Math.max(0, 1 - y * y)), u = i * 2.4, p = new THREE.Vector3(Math.cos(u) * r, y, Math.sin(u) * r); if (p.z > 0.5 && y < 0.6) continue; const c = add(h, cone(0.13, 0.28, 7), main, [p.x * 0.6, p.y * 0.52, p.z * 0.52]); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p); } pair((x) => { add(h, cone(0.12, 0.36, 12), mat('#ffe9b8'), [x * 0.42, 0.55, 0.05], [0, 0, x * -0.5]); add(h, cone(0.035, 0.09, 8), mat('#ffffff'), [x * 0.07, -0.23, 0.53], [PI, 0, 0]); }); lids = face(h, a, s, { big: true }); break;
    case 'slime': add(h, cone(0.3, 0.42, 20), main, [0.04, 0.6, 0], [0, 0, -0.18]); add(h, sph(0.07), main, [0.15, 0.86, 0]); pair((x) => { add(h, cone(0.14, 0.42, 10), main, [x * 0.7, 0.12, 0], [0, 0, x * -1.2], [1, 1, 0.5]); add(h, cone(0.035, 0.09, 8), mat('#ffffff'), [x * 0.1, -0.17, 0.55]); }); for (const [x, l] of [[-0.35, 0.2], [0.1, 0.12], [0.4, 0.26]]) add(h, cap(0.08, l), main, [x, -0.42, 0.28]); lids = face(h, a, s, { big: true }); break;
    case 'robot': case 'retrobot': { add(h, box(0.86, 0.66, 0.1, 0.12), mat('#17213f', { rough: 0.15 }), [0, 0, 0.44]); pair((x) => add(h, cyl(0.15, 0.15, 0.14), mat(sp === 'robot' ? '#ffb52e' : '#f5f6ff'), [x * 0.57, 0, 0], [0, 0, PI / 2])); if (sp === 'robot') { add(h, cap(0.025, 0.2), mat('#59678c'), [0, 0.58, 0]); add(h, sph(0.1), mat('#ff5c7a', { glow: '#ff2a55' }), [0, 0.75, 0]); } else { add(h, tor(0.2, 0.03, PI), mat('#ffd43b'), [0, 0.46, 0]); pair((x) => { add(h, cap(0.022, 0.2), mat('#59678c'), [x * 0.3, 0.6, 0], [0, 0, x * -0.4]); add(h, sph(0.07), mat('#7ff5a8', { glow: '#2bd66a' }), [x * 0.36, 0.74, 0]); }); } lids = face(h, { ...a, face: a.face }, { ...s, rz: 0.49 }, { eyes: 'led' }); break; }
    case 'dragon': pair((x) => { add(h, cone(0.09, 0.34, 10), mat('#ffe9b8'), [x * 0.3, 0.56, -0.05], [-0.35, 0, x * -0.25]); add(h, cone(0.16, 0.36, 4), ear, [x * 0.64, 0.12, -0.05], [0, 0, x * -1.1], [1, 1, 0.35]); const w = group(torso, [x * 0.2, 0.42, -0.27]); for (let i = 0; i < 3; i++) add(w, cone(0.14, 0.62 - i * 0.12, 4), mat(shade(skin, 0.35)), [x * (0.26 + i * 0.02), 0.1 - i * 0.14, 0], [0, 0, x * (-0.75 - i * 0.42)], [1, 1, 0.25]); }); for (let i = 0; i < 4; i++) add(h, cone(0.1, 0.22, 4), mat('#ffb52e'), [0, 0.52 - i * i * 0.06, -0.12 - i * 0.14], [-0.3 - i * 0.35, 0, 0]); add(tail, cone(0.17, 0.75, 12), main, [0, 0, -0.32], [-PI / 2 - 0.2, 0, 0]); add(torso, sph(0.2), L, [0, 0.16, 0.16], [0, 0, 0], [1, 1, 0.6]); lids = face(h, a, s, { muzzle: light }); pair((x) => add(h, sph(0.022), mat('#1d4a35'), [x * 0.07, -0.1, 0.645])); break;
    case 'unicorn': add(h, cone(0.1, 0.52, 14), mat('#ffd43b', { metal: 0.5, rough: 0.25 }), [0, 0.68, 0.22], [0.35, 0, 0]); pair((x) => { add(h, cone(0.12, 0.3, 10), main, [x * 0.38, 0.53, 0], [0, 0, x * -0.25], [1, 1, 0.6]); }); ['#ff7ac6', '#b07bff', '#62b8ff', '#5fe0c0', '#ff7ac6', '#b07bff'].forEach((c, i) => { add(h, sph(0.2 - i * 0.008), mat(c), [Math.sin(i * 2) * 0.06, 0.52 - i * i * 0.035, -0.12 - i * 0.1]); if (i < 3) { add(h, sph(0.12), mat(c), [0.1 - i * 0.14, 0.46 - i * 0.02, 0.28]); add(tail, cap(0.08, 0.3), mat(c), [(i - 1) * 0.09, 0.02, -0.12], [0.6, 0, (i - 1) * 0.2]); } }); lids = face(h, a, s, { muzzle: '#ffe3f0' }); pair((x) => add(h, sph(0.02), mat('#c76b96'), [x * 0.07, -0.12, 0.645])); break;
  }
  if (human) hair(h, a, ['cap', 'beanie', 'cowboy', 'helmet', 'wizard'].includes(a.hat));
  const fluffy = human && a.hat !== 'none' && ['curly', 'afro'].includes(a.hair) ? 0.06 : 0;
  if (a.hat !== 'none') hat(h, a.hat, boxy ? 0.47 + fluffy : sp === 'frog' ? 0.6 : 0.5, human && a.hair !== 'none' ? 1.12 : 1.02, a.outfitColor);

  // Accessories
  const fz = boxy ? 0.5 : 0.56, ac = a.acc;
  if (ac === 'glasses') { for (const x of [-0.23, 0.23]) { add(h, tor(0.145, 0.022), mat('#2a1a3a'), [x, 0.02, fz + 0.06]); } add(h, cap(0.018, 0.1), mat('#2a1a3a'), [0, 0.04, fz + 0.07], [0, 0, PI / 2]); }
  if (ac === 'shades') { for (const x of [-0.23, 0.23]) add(h, box(0.37, 0.23, 0.06, 0.05), mat('#17102b', { rough: 0.08 }), [x, 0.03, fz + 0.06]); add(h, box(0.2, 0.05, 0.05, 0.02), mat('#17102b'), [0, 0.09, fz + 0.06]); for (const x of [-1, 1]) add(h, box(0.04, 0.05, 0.5, 0.02), mat('#17102b'), [x * (boxy ? 0.54 : 0.52), 0.08, 0.28]); }
  if (ac === 'scarf') { add(torso, tor(0.27, 0.105), mat('#ff5470', { rough: 0.95 }), [0, 0.6, 0.02], [PI / 2, 0, 0]); add(torso, box(0.16, 0.36, 0.08, 0.035), mat('#ff5470', { rough: 0.95 }), [0.16, 0.4, 0.27], [0, 0, 0.12]); }
  if (ac === 'bow') { for (const x of [-1, 1]) add(torso, cone(0.1, 0.17, 4), mat('#ff3f6c'), [x * 0.085, 0.53, 0.27], [0, 0, x * PI / 2], [1, 1, 0.6]); add(torso, sph(0.05), mat('#c81f4a'), [0, 0.53, 0.28]); }
  if (ac === 'backpack') { add(torso, box(0.5, 0.52, 0.26, 0.11), mat('#ff8a1e'), [0, 0.3, -0.36]); add(torso, box(0.34, 0.22, 0.1, 0.05), mat('#c9610a'), [0, 0.19, -0.5]); for (const x of [-0.2, 0.2]) add(torso, box(0.08, 0.5, 0.05, 0.02), mat('#c9610a'), [x, 0.33, boxy ? 0.22 : 0.27]); }
  const capeG = group(torso, [0, 0.56, -0.25]);
  if (ac === 'cape' || (o === 'hero' && ac !== 'wings' && ac !== 'backpack')) { const c = mat('#e8264f'); add(capeG, box(0.66, 0.5, 0.045, 0.02), c, [0, -0.24, -0.02], [0.12, 0, 0]); add(capeG, box(0.8, 0.45, 0.045, 0.02), c, [0, -0.62, -0.1], [0.22, 0, 0]); }
  const wings: THREE.Group[] = [];
  if (ac === 'wings') for (const x of [-1, 1]) { const w = group(torso, [x * 0.12, 0.42, -0.28]); for (let i = 0; i < 4; i++) add(w, sph(0.3), mat('#ffffff', { rough: 0.9 }), [x * (0.28 + i * 0.09), 0.24 - i * 0.16, 0], [0, 0, x * (0.7 - i * 0.25)], [1.1 - i * 0.12, 0.34, 0.16]); wings.push(w); }

  // Poses blend toward their target, so switching animation looks smooth.
  const pose = { y: 0, ry: 0, rx: 0, rz: 0, hx: 0, hy: 0, hz: 0, ax: 0, az: 0, bx: 0, bz: 0, lx: 0, rx2: 0, sq: 1 }; type Pose = typeof pose; let first = true;
  return {
    root,
    update(anim, t, dt, drive) {
      const s = Math.sin, p: Pose = { y: 0, ry: 0, rx: 0, rz: 0, hx: 0, hy: 0, hz: 0, ax: 0, az: -0.12, bx: 0, bz: 0.12, lx: 0, rx2: 0, sq: 1 + s(t * 2.4) * 0.012 };
      switch (anim) {
        case 'idle': p.hy = s(t * 0.7) * 0.22; p.hz = s(t * 1.1) * 0.05; p.az = -0.16 - s(t * 2.4) * 0.04; p.bz = 0.16 + s(t * 2.4) * 0.04; break;
        case 'walk': case 'run': { const r = anim === 'run', w = t * (r ? 13 : 7.5), k = r ? 1.05 : 0.6; p.lx = s(w) * k; p.rx2 = -s(w) * k; p.ax = -s(w) * k * 1.1; p.bx = s(w) * k * 1.1; p.y = Math.abs(s(w)) * (r ? 0.13 : 0.05); p.rx = r ? 0.2 : 0.04; p.hx = r ? -0.14 : 0; p.rz = s(w) * 0.05; break; }
        case 'jump': { const c = (t * 1.15) % 1, u = c < 0.2 ? 0 : (c - 0.2) / 0.8; p.y = c < 0.2 ? -0.06 : 3.6 * u * (1 - u); p.sq = c < 0.2 ? 0.86 : 1 + 0.1 * (1 - u); p.az = -0.4 - 2 * p.y; p.bz = 0.4 + 2 * p.y; p.lx = c < 0.2 ? 0 : -0.5; p.rx2 = c < 0.2 ? 0 : 0.35; break; }
        case 'dance': { const w = t * 6.2, step = Math.floor(t / 2.03) % 2; p.y = Math.abs(s(w)) * 0.12; p.rz = s(w) * 0.16; p.ry = s(w / 2) * 0.55; p.hz = -s(w) * 0.2; p.ax = step ? -2.6 + s(w) * 0.4 : s(w) * 1.1; p.bx = step ? -0.5 : -s(w) * 1.1; p.az = step ? -0.4 : -0.7; p.bz = step ? 0.9 : 0.7; p.lx = s(w) * 0.35; p.rx2 = -s(w) * 0.35; break; }
        case 'celebrate': { const w = t * 8; p.y = Math.abs(s(w / 1.6)) * 0.32; p.az = -2.55 + s(w) * 0.35; p.bz = 2.55 + s(w) * 0.35; p.hx = -0.2; p.lx = -s(w / 1.6) * 0.2; p.rx2 = s(w / 1.6) * 0.2; break; }
        case 'win': { const w = t * 5; p.bx = -2.9 + s(w * 1.6) * 0.15; p.bz = 0.2; p.ax = 0; p.az = -0.95; p.ry = s(t * 1.3) * 0.5; p.y = Math.max(0, s(w)) * 0.2; p.hx = -0.15; p.hz = s(w) * 0.08; break; }
        case 'lose': p.hx = 0.42; p.hy = s(t * 1.6) * 0.25; p.rx = 0.13; p.ax = -0.1; p.az = 0.05; p.bz = -0.05; p.sq = 0.96 + s(t * 1.6) * 0.012; break;
        case 'hit': p.rx = -0.45; p.hx = -0.3; p.az = -1.5; p.bz = 1.5; p.rz = s(t * 30) * 0.08; break;
        case 'drive': { const d = drive ?? { steer: s(t * 1.4) * 0.8, boost: 0, cheer: false }; p.y = -0.16; p.lx = p.rx2 = -1.42; p.hy = -d.steer * 0.42; p.hz = d.steer * 0.1; p.rz = d.steer * 0.1; p.hx = s(t * 9) * 0.012;
          if (d.cheer) { p.az = -2.6 + s(t * 10) * 0.3; p.bz = 2.6 + s(t * 10) * 0.3; p.hx = -0.2; } else { p.ax = -1.28 + d.steer * 0.3; p.bx = -1.28 - d.steer * 0.3; p.az = 0.2; p.bz = -0.2; if (d.boost > 0) { p.rx = -0.2; p.hx = -0.22 + s(t * 34) * 0.025; } } break; }
      }
      const k = first ? 1 : 1 - Math.exp(-dt * (anim === 'idle' || anim === 'lose' ? 9 : 20)); first = false; for (const q in pose) pose[q as keyof Pose] += (p[q as keyof Pose] - pose[q as keyof Pose]) * k;
      rig.position.y = pose.y; rig.rotation.y = pose.ry; torso.rotation.set(pose.rx, 0, pose.rz); rig.scale.set(2 - pose.sq, pose.sq, 2 - pose.sq); head.rotation.set(pose.hx, pose.hy, pose.hz);
      armA.rotation.set(pose.ax, 0, pose.az); armB.rotation.set(pose.bx, 0, pose.bz); legA.rotation.x = pose.lx; legB.rotation.x = pose.rx2;
      tail.rotation.y = s(t * (anim === 'celebrate' || anim === 'dance' ? 11 : 4)) * 0.35; capeG.rotation.x = 0.06 + (anim === 'run' || anim === 'drive' ? 0.7 : 0.08) + s(t * 5) * 0.05; wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.25 + s(t * 5) * 0.22); });
      const blink = t % 3.7 < 0.12 ? 0.12 : 1; for (const l of lids) l.scale.y = blink;
    },
  };
}
