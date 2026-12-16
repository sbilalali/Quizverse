import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Shared geometry cache. Models are assembled from these rounded toy-like parts. */
const geos = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => { let g = geos.get(key); if (!g) geos.set(key, (g = make())); return g; };
export const box = (w: number, h: number, d: number, r = 0.08) => geo(`b${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)));
export const sph = (r = 1) => geo(`s${r}`, () => (r < 0.13 ? new THREE.SphereGeometry(r, 14, 10) : new THREE.SphereGeometry(r, 24, 18)));
/** Simple versions for scenery that repeats hundreds of times. */
export const sphLow = (r = 1) => geo(`sl${r}`, () => new THREE.SphereGeometry(r, 12, 8));
export const boxLow = (w: number, h: number, d: number, r: number) => geo(`bl${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 1, r));
export const cyl = (a: number, b: number, h: number, n = 20) => geo(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
export const cone = (r: number, h: number, n = 20) => geo(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));
export const tor = (r: number, t: number, arc = Math.PI * 2) => geo(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 10, 28, arc));
export const cap = (r: number, l: number) => geo(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 14));
export const dome = (r: number, to = Math.PI / 2) => geo(`d${r},${to}`, () => new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, to));
export const half = (r: number) => geo(`h${r}`, () => new THREE.CircleGeometry(r, 20, Math.PI, Math.PI));
const flat = (key: string, pts: [number, number][], depth: number) => geo(key, () => { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); g.center(); return g; });
export const star = (r: number, d = 0.04) => flat(`star${r},${d}`, Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r * 0.45 : r; return [Math.cos(a) * q, Math.sin(a) * q]; }), d);
export const bolt = (r: number, d = 0.04) => flat(`bolt${r},${d}`, ([[0.15, 1], [-0.6, -0.1], [-0.05, -0.1], [-0.2, -1], [0.6, 0.2], [0.05, 0.2]] as [number, number][]).map(([x, y]) => [x * r, y * r]), d);
export const flame = (r: number, d = 0.04) => flat(`flame${r},${d}`, ([[-1, -0.35], [0.2, -0.45], [0.5, -0.1], [1.1, -0.15], [0.6, 0.12], [1, 0.4], [0.3, 0.25], [0, 0.55], [-0.2, 0.25], [-1, 0.35]] as [number, number][]).map(([x, y]) => [x * r, y * r]), d);
export const heart = (r: number, d = 0.04) => flat(`heart${r},${d}`, Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * Math.PI * 2; return [(r / 17) * 16 * Math.sin(t) ** 3, (r / 17) * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }), d);

export interface MatOpts { rough?: number; metal?: number; glow?: string; map?: THREE.Texture; opacity?: number; basic?: boolean }
const mats = new Map<string, THREE.Material>();
export function mat(color: string, o: MatOpts = {}): THREE.Material {
  const k = `${color}|${o.rough}|${o.metal}|${o.glow}|${o.map?.uuid}|${o.opacity}|${o.basic}`; let m = mats.get(k);
  if (!m) {
    const common = { color, map: o.map ?? null, transparent: o.opacity !== undefined, opacity: o.opacity ?? 1, side: o.opacity !== undefined ? THREE.DoubleSide : THREE.FrontSide };
    m = o.basic ? new THREE.MeshBasicMaterial({ ...common, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ ...common, roughness: o.rough ?? 0.62, metalness: o.metal ?? 0, emissive: o.glow ?? '#000000', emissiveIntensity: o.glow ? 0.9 : 0 });
    mats.set(k, m);
  }
  return m;
}
type V3 = [number, number, number];
export function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1): THREE.Mesh {
  const x = new THREE.Mesh(g, m); x.position.set(...pos); x.rotation.set(...rot); if (typeof scale === 'number') x.scale.setScalar(scale); else x.scale.set(...scale); x.castShadow = true; parent.add(x); return x;
}
export function group(parent: THREE.Object3D, pos: V3 = [0, 0, 0]) { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; }
export const shade = (c: string, k: number) => { const x = new THREE.Color(c); const t = k < 0 ? new THREE.Color('#1a1030') : new THREE.Color('#ffffff'); return '#' + x.lerp(t, Math.abs(k)).getHexString(); };

export function texture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4; return t;
}
const envs = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
export function environment(r: THREE.WebGLRenderer) { let e = envs.get(r); if (!e) { const p = new THREE.PMREMGenerator(r); e = p.fromScene(new RoomEnvironment(), 0.04).texture; envs.set(r, e); p.dispose(); } return e; }
export function lights(scene: THREE.Scene, shadows = false) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9a8ff', 1.1)); const d = new THREE.DirectionalLight('#fff4e2', 2.1); d.position.set(3, 6, 5); scene.add(d);
  const rim = new THREE.DirectionalLight('#8fb4ff', 1); rim.position.set(-4, 3, -5); scene.add(rim);
  if (shadows) { d.castShadow = true; d.shadow.mapSize.set(1024, 1024); Object.assign(d.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); d.shadow.bias = -0.0015; d.shadow.normalBias = 0.03; }
  return d;
}
export function makeRenderer(canvas?: HTMLCanvasElement, shadows = false) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.95; r.shadowMap.enabled = shadows; r.shadowMap.type = THREE.PCFShadowMap; return r;
}
export function shadowBlob(size = 1) {
  const t = blobTex ??= texture(64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(20,10,60,.42)'); r.addColorStop(1, 'rgba(20,10,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const m = new THREE.Mesh(geo('blob', () => new THREE.PlaneGeometry(1, 1)), blobMat ??= new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.scale.setScalar(size); return m;
}
let blobTex: THREE.Texture | undefined, blobMat: THREE.Material | undefined;
