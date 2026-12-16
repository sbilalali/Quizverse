import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as THREE from 'three';
import type { Avatar, Car, Mode } from '../../shared/types.ts';
import { DEFAULT_AVATAR, DEFAULT_CAR, PET, TOWERS } from '../../shared/catalog.ts';
import { add, box, cone, cyl, environment, heart, lights, makeRenderer, mat, shadowBlob, sph, star, tor } from './kit.ts';
import { buildCharacter, type Anim, type Character } from './character.ts';
import { buildCar, type CarModel } from './car.ts';

/** A small live 3D scene. `build` returns a per-frame callback. Dragging turns the model when `spin` is set. */
export interface StageCtx { scene: THREE.Scene; camera: THREE.PerspectiveCamera; turn: THREE.Group; el: HTMLElement }
export function Stage({ build, deps, spin = false, className, style, label }: { build: (c: StageCtx) => (t: number, dt: number) => void; deps: unknown[]; spin?: boolean; className?: string; style?: CSSProperties; label: string }) {
  const ref = useRef<HTMLDivElement>(null), fn = useRef(build), api = useRef<{ rebuild: () => void } | null>(null), [failed, setFailed] = useState(false); fn.current = build;
  useEffect(() => {
    const el = ref.current!; let r: THREE.WebGLRenderer; try { r = makeRenderer(undefined, true); } catch { setFailed(true); return; }
    r.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y'; el.appendChild(r.domElement);
    let scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200), turn = new THREE.Group(), tick: (t: number, dt: number) => void = () => {}, raf = 0, last = 0, seen = true, yaw = 0, vel = 0, down = false, px = 0;
    const rebuild = () => { scene = new THREE.Scene(); scene.environment = environment(r); scene.environmentIntensity = 0.35; lights(scene, true); turn = new THREE.Group(); scene.add(turn); tick = fn.current({ scene, camera, turn, el }); };
    const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const loop = (ms: number) => { raf = requestAnimationFrame(loop); if (!seen) return; const t = ms / 1000, dt = Math.min(0.05, t - last || 0.016); last = t; if (spin) { if (!down) vel *= 0.94; yaw += vel; turn.rotation.y = yaw; } tick(t, dt); r.render(scene, camera); };
    rebuild(); size(); raf = requestAnimationFrame(loop); api.current = { rebuild };
    const ro = new ResizeObserver(size), io = new IntersectionObserver((e) => { seen = e[0].isIntersecting; }); ro.observe(el); io.observe(el);
    const pd = (e: PointerEvent) => { if (!spin) return; down = true; px = e.clientX; el.setPointerCapture(e.pointerId); }, pm = (e: PointerEvent) => { if (down) { vel = (e.clientX - px) * 0.011; px = e.clientX; } }, pu = () => { down = false; };
    el.addEventListener('pointerdown', pd); el.addEventListener('pointermove', pm); el.addEventListener('pointerup', pu); el.addEventListener('pointercancel', pu);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); r.dispose(); r.forceContextLoss(); r.domElement.remove(); api.current = null; el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm); el.removeEventListener('pointerup', pu); el.removeEventListener('pointercancel', pu); };
  }, [spin]);
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } api.current?.rebuild(); }, deps); // eslint-disable-line
  return <div ref={ref} role="img" aria-label={label} className={className} style={{ position: className?.includes('absolute') ? undefined : 'relative', cursor: spin ? 'grab' : undefined, ...style }}>{failed && <p className="p-6 text-center">3D is turned off in this browser. Switch on hardware acceleration to see characters.</p>}</div>;
}

export function CharacterStage({ avatar, anim, className }: { avatar: Avatar; anim: Anim; className?: string }) {
  const a = useRef(anim); a.current = anim;
  return <Stage spin label={`3D preview of your ${avatar.species} character`} className={className} deps={[JSON.stringify(avatar)]} build={({ camera, turn }) => {
    const c = buildCharacter(avatar); turn.add(c.root, shadowBlob(1.9)); camera.position.set(0, 1.5, 6.6); camera.lookAt(0, 1.12, 0); return (t, dt) => c.update(a.current, t, dt);
  }} />;
}
export function CarStage({ car, avatar, className }: { car: Car; avatar: Avatar; className?: string }) {
  return <Stage spin label="3D preview of your car" className={className} deps={[JSON.stringify([car, avatar])]} build={({ camera, turn }) => {
    const c = buildCar(car, avatar); const g = new THREE.Group(); g.rotation.y = -0.7; g.add(c.root, shadowBlob(5.4)); turn.add(g); camera.position.set(0, 3, 10.5); camera.lookAt(0, 0.95, 0); return (t, dt) => c.update({ t, dt, v: 9, steer: Math.sin(t * 1.1) * 0.8, boost: t % 6 > 4.6 ? 1 : 0, cheer: false, y: 0 });
  }} />;
}
/** Characters side by side in one scene. Used by the lobby, podium and leaderboards. */
export function LineupStage({ people, className, podium = false }: { people: { id: string; avatar: Avatar; anim: Anim }[]; className?: string; podium?: boolean }) {
  const live = useRef(people); live.current = people;
  return <Stage label={podium ? 'The top three on the podium' : 'Players in this room'} className={className} deps={[JSON.stringify(people.map((p) => [p.id, p.avatar])), podium]} build={({ scene, camera }) => {
    const n = people.length, perRow = podium ? 3 : n > 6 ? Math.ceil(n / 2) : n, cs = people.map((p, i): [string, Character] => {
      const c = buildCharacter(p.avatar), g = new THREE.Group(); g.add(c.root); scene.add(g);
      if (podium) { const x = [0, -1.75, 1.75][i], h = [1.15, 0.75, 0.45][i]; const b = add(scene, box(1.6, h, 1.3, 0.1), mat(['#ffc83d', '#c9d3ea', '#e0935a'][i], { rough: 0.35 }), [x, h / 2, 0]); b.receiveShadow = true; add(scene, star(0.24, 0.06), mat('#ffffff'), [x, h / 2, 0.67]); g.position.set(x, h, 0); }
      else { const row = Math.floor(i / perRow), inRow = Math.min(perRow, n - row * perRow), x = ((i % perRow) - (inRow - 1) / 2) * 1.75; g.position.set(x, row * 0.3, -row * 2); g.rotation.y = -x * 0.05; g.add(shadowBlob(1.8)); }
      return [p.id, c];
    });
    const fit = () => { const w = podium ? 5.8 : Math.max(4.2, perRow * 1.75 + 0.9), tan = Math.tan((camera.fov / 2) * (Math.PI / 180)), hNeed = podium ? 4.1 : n > 6 ? 3.6 : 2.9, d = Math.max(w / 2 / tan / camera.aspect, hNeed / 2 / tan) + 1; camera.position.set(0, podium ? 2.6 : 1.9, d); camera.lookAt(0, podium ? 1.75 : 1.12, 0); };
    return (t, dt) => { fit(); cs.forEach(([id, c], i) => c.update(live.current.find((p) => p.id === id)?.anim ?? 'idle', t + i * 0.7, dt)); };
  }} />;
}

// ---- Still pictures rendered once from the same models and cached ----
let pic: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera } | null = null;
const done = new Map<string, string>(), queue: (() => void)[] = []; let busy = false;
const pump = () => { const j = queue.shift(); if (!j) { busy = false; return; } j(); setTimeout(pump, 4); };
function snap(key: string, w: number, h: number, build: (s: THREE.Group, cam: THREE.PerspectiveCamera) => void): string {
  const hit = done.get(key); if (hit !== undefined) return hit;
  try {
    if (!pic) { const r = makeRenderer(); r.setPixelRatio(1); const scene = new THREE.Scene(); scene.environment = environment(r); scene.environmentIntensity = 0.35; lights(scene); pic = { r, scene, cam: new THREE.PerspectiveCamera(28, 1, 0.1, 100) }; }
    const g = new THREE.Group(); pic.scene.add(g); pic.cam.aspect = w / h; build(g, pic.cam); pic.cam.updateProjectionMatrix(); pic.r.setSize(w, h, false); pic.r.setClearColor(0, 0); pic.r.render(pic.scene, pic.cam); pic.scene.remove(g);
    const u = pic.r.domElement.toDataURL('image/webp', 0.9); done.set(key, u); return u;
  } catch { done.set(key, ''); return ''; }
}
function useSnap(key: string, w: number, h: number, build: (s: THREE.Group, cam: THREE.PerspectiveCamera) => void) {
  const [url, set] = useState(done.get(key) ?? '');
  useEffect(() => { const hit = done.get(key); if (hit !== undefined) { set(hit); return; } let on = true; queue.push(() => { if (on) set(snap(key, w, h, build)); }); if (!busy) { busy = true; setTimeout(pump, 0); } return () => { on = false; }; }, [key]); // eslint-disable-line
  return url;
}
export function Portrait({ avatar, full = false, className = '', alt = '' }: { avatar: Avatar; full?: boolean; className?: string; alt?: string }) {
  const u = useSnap(`c${full}${JSON.stringify(avatar)}`, full ? 220 : 160, full ? 280 : 160, (s, cam) => { const c = buildCharacter(avatar); c.update('idle', 0.4, 0); c.root.rotation.y = -0.22; s.add(c.root); cam.position.set(0, full ? 1.5 : 1.7, full ? 6.3 : 4.1); cam.lookAt(0, full ? 1.15 : 1.5, 0); });
  return u ? <img src={u} alt={alt} draggable={false} className={`object-contain ${className}`} /> : <span className={`skeleton block ${className}`} />;
}
export const PetPic = ({ id, className = '' }: { id: string; className?: string }) => { const p = PET.get(id)!; return <Portrait avatar={{ ...DEFAULT_AVATAR, species: p.species, fur: p.color, outfit: 'tee', outfitColor: p.color, pants: p.color, shoes: p.color, face: 'happy' }} className={className} alt={p.name} />; };
export function CarPic({ car, className = '' }: { car: Car; className?: string }) {
  const u = useSnap('v' + JSON.stringify(car), 300, 200, (s, cam) => { const c = buildCar(car); c.root.rotation.y = -0.75; s.add(c.root); cam.position.set(0, 2.9, 10.4); cam.lookAt(0, 0.95, 0); });
  return u ? <img src={u} alt="" draggable={false} className={`object-contain ${className}`} /> : <span className={`skeleton block ${className}`} />;
}

const who = (species: string, o: Partial<Avatar> = {}): Avatar => ({ ...DEFAULT_AVATAR, species, ...o });
function art(mode: Mode | 'hero' | 'shop', s: THREE.Group, cam: THREE.PerspectiveCamera) {
  const put = (a: Avatar, x: number, z: number, ry: number, anim: Anim, t: number, k = 1) => { const c = buildCharacter(a); c.update(anim, t, 0); c.root.position.set(x, 0, z); c.root.rotation.y = ry; c.root.scale.setScalar(k); s.add(c.root); return c; };
  const drive = (car: Car, a: Avatar, x: number, z: number, ry: number, boost = 0): CarModel => { const c = buildCar(car, a); c.update({ t: 0.3, dt: 0.016, v: 0, steer: 0.4, boost, cheer: false, y: 0 }); c.root.position.set(x, 0, z); c.root.rotation.y = ry; s.add(c.root); return c; };
  const gold = mat('#ffc42e', { metal: 0.6, rough: 0.28 }), coin = (x: number, y: number, z: number, r = 0.25) => add(s, cyl(r, r, 0.09), gold, [x, y, z], [1.2, x, 0.4]);
  cam.position.set(0, 2.1, 9.4); cam.lookAt(0, 1.15, 0);
  const fox = who('fox', { fur: '#f27a2a', outfit: 'racer', outfitColor: '#ef4444', face: 'grin' }), girl = who('human', { skin: '#9c6138', hair: 'curly', hairColor: '#2a1d18', outfitColor: '#facc15', outfit: 'overalls', face: 'grin' }), panda = who('panda', { fur: '#ffffff', outfitColor: '#22c55e' }), bot = who('robot', { fur: '#a9b8d4', outfit: 'tee', outfitColor: '#2f7bff' }), cy = who('cyclops', { fur: '#8b5cf6', outfitColor: '#f472b6', outfit: 'stripes' });
  if (mode === 'hero') { cam.position.set(0, 2.6, 13); cam.lookAt(0, 1.5, 0); drive({ ...DEFAULT_CAR, paint: '#ef4444', sticker: 'flame', model: 'sport' }, fox, -2.4, 0.6, 0.6, 1); drive({ ...DEFAULT_CAR, paint: '#2f7bff', sticker: 'star' }, girl, 2.2, 1, -0.55); put(panda, -0.1, -1.6, 0, 'celebrate', 0.5, 1.25); put(cy, 4.4, -1.4, -0.4, 'win', 0.3, 1.15); put(bot, -4.6, -1.2, 0.4, 'dance', 0.4, 1.15); }
  else if (mode === 'race') { cam.position.set(0, 2.5, 10.5); cam.lookAt(0, 1, 0); drive({ ...DEFAULT_CAR, paint: '#ef4444', sticker: 'bolt' }, fox, -1.5, 0.8, 0.55, 1); drive({ ...DEFAULT_CAR, model: 'bubble', paint: '#22c55e', sticker: 'star' }, panda, 2.1, -1.4, 0.5); }
  else if (mode === 'classic') { put(girl, 0, 0.4, 0, 'celebrate', 0.5); put(bot, -1.9, -0.3, 0.3, 'idle', 1); put(panda, 1.9, -0.3, -0.3, 'win', 0.2); ['#ef4444', '#2f7bff', '#facc15', '#22c55e'].forEach((c, i) => add(s, box(0.8, 0.8, 0.22, 0.12), mat(c, { rough: 0.3 }), [(i - 1.5) * 1.45, 3 + (i % 2) * 0.2, -1.2], [0, 0.2, (i - 1.5) * 0.14])); }
  else if (mode === 'tower') { for (const [i, x] of [[0, -2], [2, 0.1], [3, 2.1]]) { const c = TOWERS[i].color; add(s, cyl(0.5, 0.68, 1.1), mat('#e8e4fb'), [x, 0.55, 0.2]); add(s, cyl(0.62, 0.56, 0.28), mat(c), [x, 1.2, 0.2]); add(s, sph(0.4), mat(c, { rough: 0.3 }), [x, 1.52, 0.2]); add(s, cyl(0.14, 0.17, 0.9), mat('#2a2440'), [x, 1.6, 0.65], [1.3, 0, 0]); } put(cy, -0.95, 1.6, 0.2, 'walk', 0.3, 0.6); put(who('slime', { fur: '#7ddc3f' }), 1.2, 1.8, -0.2, 'walk', 0.6, 0.6); }
  else if (mode === 'gold') { add(s, box(2.2, 0.95, 1.4, 0.12), mat('#9a5426'), [0.7, 0.48, 0]); add(s, cyl(0.7, 0.7, 2.2, 24), mat('#b8672f'), [0.7, 1.35, -0.75], [0, 0, Math.PI / 2]); for (const x of [-0.2, 1.6]) add(s, box(0.16, 1, 1.46, 0.04), gold, [x, 0.48, 0]); add(s, box(0.36, 0.42, 0.14, 0.05), gold, [0.7, 0.75, 0.72]); for (let i = 0; i < 16; i++) coin(0.7 + Math.cos(i * 2.4) * 0.8, 1.02 + (i % 4) * 0.12, Math.sin(i * 2.4) * 0.4); for (const p of [[2.4, 0.2, 0.9], [-0.7, 0.2, 1.1], [2.5, 2.5, 0], [0.4, 2.9, 0]]) coin(p[0], p[1], p[2], 0.3); put(who('cat', { fur: '#f7a44c', hat: 'party', outfitColor: '#6d3bf5', face: 'wow' }), -1.75, 0.3, 0.4, 'celebrate', 0.6); }
  else if (mode === 'pets') { const egg = (x: number, c: string, z = 0) => { add(s, sph(0.62), mat(c, { rough: 0.35 }), [x, 0.78, z], [0, 0, 0], [1, 1.28, 1]); for (let i = 0; i < 5; i++) add(s, sph(0.13), mat('#ffffff'), [x + Math.cos(i * 1.4) * 0.42, 0.65 + (i % 3) * 0.28, z + 0.45], [0, 0, 0], [1, 1, 0.4]); }; egg(-2.1, '#5fb8ff'); egg(2.1, '#a855f7'); put(who('rabbit', { fur: '#f3e3ea', outfitColor: '#ff8fc0' }), -0.7, 0.7, 0.2, 'jump', 0.5, 0.8); put(who('dragon', { fur: '#3fbf7f', outfit: 'tee', outfitColor: '#3fbf7f' }), 0.75, 0.5, -0.2, 'dance', 0.4, 0.85); }
  else if (mode === 'battle') { put(who('elf', { outfit: 'wizard', outfitColor: '#6d3bf5', hat: 'wizard', hair: 'long', hairColor: '#f4d27a', face: 'angry' }), -1.75, 0, 1, 'walk', 0.28); put(who('bear', { fur: '#a86b3c', outfit: 'hero', outfitColor: '#2f7bff', face: 'angry' }), 1.75, 0, -1, 'celebrate', 0.3); add(s, star(0.8, 0.2), mat('#ffd43b', { glow: '#c77700' }), [0, 1.7, 0.4], [0, 0, 0.2]); add(s, star(0.5, 0.3), mat('#ff6b3d', { glow: '#b32a00' }), [0, 1.7, 0.5]); }
  else if (mode === 'survival') { [-1.3, 0, 1.3].forEach((x, i) => add(s, heart(0.56, 0.3), mat('#ff3f6c', { rough: 0.25 }), [x, 3 + (i === 1 ? 0.25 : 0), -0.4], [0, 0, -x * 0.12])); put(who('koala', { fur: '#9aa4b8', outfitColor: '#14b8a6', outfit: 'hoodie', face: 'wow' }), 0, 0.5, 0, 'win', 0.5, 1.05); put(who('robot', { fur: '#f06a5d', outfitColor: '#1f2433' }), -1.9, -0.2, 0.3, 'lose', 0.5); put(who('frog', { fur: '#62c554', outfitColor: '#f97316' }), 1.9, -0.2, -0.3, 'idle', 0.5); }
  else if (mode === 'speed') { add(s, cyl(1.15, 1.15, 0.36, 36), mat('#ffffff'), [1.15, 1.55, -0.4], [Math.PI / 2, 0, 0]); add(s, tor(1.15, 0.16), mat('#2f7bff', { rough: 0.3 }), [1.15, 1.55, -0.25]); add(s, box(0.4, 0.34, 0.3, 0.08), mat('#2f7bff'), [1.15, 2.9, -0.4]); add(s, box(0.11, 0.85, 0.08, 0.03), mat('#ef4444'), [1.38, 1.85, -0.16], [0, 0, -0.65]); add(s, sph(0.13), mat('#2a2440'), [1.15, 1.55, -0.16]); put(who('rabbit', { fur: '#ffffff', outfit: 'racer', outfitColor: '#14b8a6', face: 'grin' }), -1.2, 0.5, 0.75, 'run', 0.12); }
  else { put(who('unicorn', { fur: '#fdf4ff', hat: 'crown', outfitColor: '#f472b6' }), -1.3, 0, 0.3, 'win', 0.2); put(who('human', { hair: 'spiky', hairColor: '#2f8bff', outfit: 'astronaut', outfitColor: '#2f7bff', acc: 'shades' }), 1.3, 0, -0.3, 'dance', 0.5); add(s, cone(0.01, 0.01), mat('#ffffff')); }
}
export function ModeArt({ mode, className = '' }: { mode: Mode | 'hero' | 'shop'; className?: string }) {
  const wide = mode === 'hero', u = useSnap('m' + mode, wide ? 1100 : 560, wide ? 620 : 350, (s, cam) => art(mode, s, cam));
  return u ? <img src={u} alt="" draggable={false} className={`object-contain ${className}`} /> : <span className={`block ${className}`} />;
}
