import { create } from 'zustand';
import { DEFAULT_SETTINGS, type Me, type RoomState, type Settings } from '../../shared/types.ts';
import { audio } from './audio.ts';

export class ApiError extends Error { status: number; constructor(s: number, m: string) { super(m); this.status = s; } }
export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch('/api' + url, { method, headers: body && !(body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body) }); }
  catch { throw new ApiError(0, 'No connection to the server. Check your internet and try again.'); }
  const d = await r.json().catch(() => null); if (!r.ok) throw new ApiError(r.status, d?.error ?? 'Something went wrong. Try again.'); return d as T;
}

export interface Toast { id: number; text: string; kind: 'info' | 'good' | 'bad'; action?: { label: string; to: string } }
interface State { ready: boolean; offline: boolean; me: Me | null; online: boolean; room: RoomState | null; game: any; td: any; leftReason: string | null; toasts: Toast[]; friendPing: number }
export const useStore = create<State>(() => ({ ready: false, offline: false, me: null, online: false, room: null, game: null, td: null, leftReason: null, toasts: [], friendPing: 0 }));
const set = useStore.setState, get = useStore.getState;

let tid = 0;
export function toast(text: string, kind: Toast['kind'] = 'info', action?: Toast['action']) {
  const id = ++tid; set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind, action }] })); setTimeout(() => dismiss(id), action ? 12000 : 4200);
}
export const dismiss = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
export const fail = (e: unknown) => { audio.sfx('wrong'); toast(e instanceof Error ? e.message : 'Something went wrong. Try again.', 'bad'); };

// ---- Session ----
const LOCAL = 'qv-look';
export function look(): Settings { const m = get().me; if (m) return m.settings; try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(LOCAL) ?? '{}') }; } catch { return DEFAULT_SETTINGS; } }
export function applyLook() { const s = look(), r = document.documentElement; r.dataset.theme = s.theme; r.lang = s.lang; if (s.bg) r.style.setProperty('--page', s.bg); else r.style.removeProperty('--page'); r.dataset.tint = s.bg ? (lum(s.bg) < 0.4 ? 'dark' : 'light') : ''; audio.configure(s); }
const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
export function setMe(me: Me | null) { const was = get().me?.id; set({ me }); if (me) localStorage.setItem(LOCAL, JSON.stringify(me.settings)); applyLook(); if (me?.id !== was) { closeSocket(); if (me) openSocket(); } }
export async function loadMe() { try { setMe(await api<Me | null>('GET', '/me')); set({ ready: true, offline: false }); } catch { set({ ready: true, offline: true }); } }
let pending: Partial<Settings> = {}, timer: ReturnType<typeof setTimeout> | undefined;
/** Applies a setting at once and saves it shortly after. */
export function saveSettings(p: Partial<Settings>) {
  const me = get().me; if (!me) { localStorage.setItem(LOCAL, JSON.stringify({ ...look(), ...p })); applyLook(); set({}); return; }
  set({ me: { ...me, settings: { ...me.settings, ...p } } }); applyLook(); pending = { ...pending, ...p }; clearTimeout(timer);
  timer = setTimeout(() => { const s = pending; pending = {}; api<Me>('PATCH', '/me', { settings: s }).then((m) => { if (!Object.keys(pending).length) { localStorage.setItem(LOCAL, JSON.stringify(m.settings)); } }).catch(fail); }, 350);
}

// ---- Real-time connection ----
let ws: WebSocket | null = null, retry = 0, wantPin: string | null = null, pingTimer: ReturnType<typeof setInterval> | undefined, best = Infinity;
export const clock = { offset: 0, rtt: 60 };
export const serverNow = () => Date.now() + clock.offset;
const listeners = new Set<(m: any) => void>();
/** For high-rate messages (car positions) that should not go through React state. */
export const onMessage = (f: (m: any) => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const send = (m: Record<string, unknown>) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };
export const act = (a: string, m: Record<string, unknown> = {}) => send({ t: 'g', a, ...m });

function openSocket() {
  if (ws) return; const s = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); ws = s;
  const ping = () => send({ t: 'ping', c: Date.now() });
  s.onopen = () => { retry = 0; best = Infinity; set({ online: true }); for (let i = 0; i < 5; i++) setTimeout(ping, i * 150); pingTimer = setInterval(ping, 4000); if (wantPin) send({ t: 'join', pin: wantPin }); };
  s.onmessage = (e) => { if (ws === s) handle(JSON.parse(e.data)); };
  s.onclose = () => { if (ws !== s) return; ws = null; clearInterval(pingTimer); set({ online: false }); if (get().me) { retry++; setTimeout(() => { if (get().me) openSocket(); }, Math.min(6000, 400 * 1.6 ** retry)); } };
}
function closeSocket() { const s = ws; ws = null; clearInterval(pingTimer); s?.close(); wantPin = null; set({ online: false, room: null, game: null, td: null }); }

function handle(m: any) {
  switch (m.t) {
    case 'pong': { const rtt = Date.now() - m.c; if (rtt < best * 1.3 + 4) { best = Math.min(best, rtt); clock.rtt = rtt; clock.offset = m.s + rtt / 2 - Date.now(); } else best *= 1.05; return; }
    case 'room': { const prev = get().room; wantPin = m.room.pin; set({ room: m.room, leftReason: null, ...(m.room.phase !== 'playing' ? { game: null, td: null } : {}) });
      if (prev && prev.pin === m.room.pin) { if (m.room.phase === 'lobby' && m.room.players.length > prev.players.length) audio.sfx('join'); if (m.room.phase === 'results' && prev.phase !== 'results') void api<Me>('GET', '/me').then(setMe).catch(() => {}); } return; }
    case 'g': set({ game: m.g }); return;
    case 'gb': set((s) => (s.game ? { game: { ...s.game, board: m.board, feed: m.feed } } : s)); return;
    case 'td': set({ td: m }); return;
    case 'left': wantPin = null; set({ room: null, game: null, td: null, leftReason: m.reason ?? null }); return;
    case 'err': if (m.re === 'join') { wantPin = null; set({ room: null, game: null, leftReason: m.error }); } audio.sfx('wrong'); toast(m.error, 'bad'); return;
    case 'notify': if (m.kind === 'friend') set((s) => ({ friendPing: s.friendPing + 1 })); audio.sfx('join'); toast(m.text, 'info', m.kind === 'invite' ? { label: 'Join', to: `/room/${m.pin}` } : m.kind === 'friend' ? { label: 'Friends', to: '/friends' } : undefined); return;
    default: for (const f of listeners) f(m);
  }
}
export function joinRoom(pin: string) { wantPin = pin; set({ leftReason: null }); send({ t: 'join', pin }); }
export function createRoom(opts: Record<string, unknown>) {
  if (!send({ t: 'create', ...opts })) { toast('Still connecting. Try again in a moment.', 'bad'); return Promise.resolve(null); }
  const before = get().room?.pin; return new Promise<string | null>((ok) => { const un = useStore.subscribe((s) => { if (s.room && s.room.pin !== before) { un(); clearTimeout(t); ok(s.room.pin); } }), t = setTimeout(() => { un(); ok(null); }, 5000); });
}
export function leaveRoom() { wantPin = null; send({ t: 'leave' }); set({ room: null, game: null, td: null }); }
