import type { WebSocket } from 'ws';
import { randomInt } from 'node:crypto';
import { MODE } from '../shared/catalog.ts';
import { TRACK } from '../shared/race.ts';
import { SUBJECTS, subjectOf, type Mode, type Question, type ResultRow, type RoomPlayer, type RoomSettings, type RoomState } from '../shared/types.ts';
import { areFriends, canPlay, quizById, randomQuestions, settingsOf, subjectQuestions, toPublic, userRow } from './db.ts';
import { recordGame } from './progress.ts';
import { createGame, type Game } from './games.ts';

export interface Client { ws: WebSocket; uid: string; room: Room | null; budget: number; alive: boolean }
type Msg = Record<string, any>;
const send = (c: Client, m: Msg) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };
export class GameError extends Error {}

/** Everyone connected, for presence, notifications and invites. */
class Hub {
  clients = new Map<string, Set<Client>>();
  online = (id: string) => this.clients.has(id);
  add(c: Client) { let s = this.clients.get(c.uid); if (!s) this.clients.set(c.uid, (s = new Set())); s.add(c); }
  remove(c: Client) { const s = this.clients.get(c.uid); s?.delete(c); if (!s?.size) this.clients.delete(c.uid); c.room?.detach(c); }
  notify(id: string, n: Msg) { for (const c of this.clients.get(id) ?? []) send(c, { t: 'notify', ...n }); }
  /** Pushes new names and looks into any lobby the player is in. */
  refresh(id: string) { for (const c of this.clients.get(id) ?? []) c.room?.refresh(id); }
  drop(id: string) { for (const c of [...(this.clients.get(id) ?? [])]) { c.room?.leave(id); c.ws.close(4001, 'signed out'); } }
}
export const hub = new Hub();
export const rooms = new Map<string, Room>();

interface Seat extends RoomPlayer { client: Client | null; goneTimer?: NodeJS.Timeout }

function newPin() { for (;;) { const p = String(randomInt(100000, 1000000)); if (!rooms.has(p)) return p; } }
const clamp = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export class Room {
  pin = newPin();
  hostId: string;
  phase: RoomState['phase'] = 'lobby';
  seats = new Map<string, Seat>();
  settings: RoomSettings = { mode: 'race', quizId: null, quizTitle: 'Random questions', questions: 10, minutes: 3, track: 'meadow', laps: 3 };
  results: ResultRow[] | null = null;
  practice = false;
  game: Game | null = null;
  kicked = new Set<string>();

  constructor(host: Client, opts: Msg) { this.hostId = host.uid; this.apply(opts, host.uid); rooms.set(this.pin, this); this.join(host); }

  private look(uid: string) { const u = toPublic(userRow(uid)!); return { name: u.username, level: u.level, avatar: u.avatar, car: u.car }; }

  join(c: Client) {
    const old = this.seats.get(c.uid);
    if (c.room && c.room !== this) c.room.leave(c.uid);
    if (old) {
      if (old.client && old.client !== c) { old.client.room = null; send(old.client, { t: 'left', reason: 'You opened this room in another tab.' }); }
      clearTimeout(old.goneTimer); old.client = c; old.connected = true; c.room = this;
      this.sync(); this.game?.attach(c.uid); return;
    }
    if (this.kicked.has(c.uid)) throw new GameError('The host removed you from this room.');
    if (this.phase === 'playing') throw new GameError('This game has already started. Ask the host to let you into the next one.');
    if (this.seats.size >= MODE[this.settings.mode].max) throw new GameError('This room is full.');
    this.seats.set(c.uid, { id: c.uid, ...this.look(c.uid), ready: false, connected: true, client: c }); c.room = this; this.sync();
  }
  detach(c: Client) {
    const s = this.seats.get(c.uid); if (!s || s.client !== c) return;
    s.client = null; s.connected = false; c.room = null; this.game?.detach(c.uid); this.sync();
    // Short drops keep the seat so the player can reconnect.
    s.goneTimer = setTimeout(() => this.leave(c.uid), this.phase === 'playing' ? 60_000 : 120_000);
  }
  leave(uid: string) {
    const s = this.seats.get(uid); if (!s) return;
    clearTimeout(s.goneTimer); if (s.client) { s.client.room = null; send(s.client, { t: 'left' }); }
    this.seats.delete(uid); this.game?.leave(uid);
    if (!this.seats.size) { this.game?.dispose(); this.game = null; rooms.delete(this.pin); return; }
    if (uid === this.hostId) { const next = [...this.seats.values()].find((x) => x.connected) ?? [...this.seats.values()][0]; this.hostId = next.id; }
    this.sync();
  }
  refresh(uid: string) { const s = this.seats.get(uid); if (s && this.phase !== 'playing' && userRow(uid)) { Object.assign(s, this.look(uid)); this.sync(); } }

  private apply(o: Msg, uid: string) {
    const s = this.settings;
    if (o.mode !== undefined) { if (!MODE[o.mode as Mode]) throw new GameError('Unknown game mode.'); if (this.seats.size > MODE[o.mode as Mode].max) throw new GameError(`${MODE[o.mode as Mode].name} takes up to ${MODE[o.mode as Mode].max} players.`); s.mode = o.mode; }
    if (o.quizId !== undefined) {
      if (!o.quizId) { s.quizId = null; s.quizTitle = 'Random questions'; }
      else if (subjectOf(String(o.quizId))) { s.quizId = String(o.quizId); s.quizTitle = `${SUBJECTS[subjectOf(s.quizId)!]} questions`; }
      else { const q = quizById(String(o.quizId)); if (!q || !canPlay(q, uid)) throw new GameError('That quiz is not available.'); s.quizId = q.id; s.quizTitle = q.title; }
    }
    if (o.questions !== undefined) s.questions = clamp(o.questions, 3, 40, 10);
    if (o.minutes !== undefined) s.minutes = clamp(o.minutes, 1, 10, 3);
    if (o.laps !== undefined) s.laps = clamp(o.laps, 1, 6, 3);
    if (o.track !== undefined && TRACK.has(o.track)) s.track = o.track;
  }

  message(c: Client, m: Msg) {
    const seat = this.seats.get(c.uid); if (!seat) return;
    const host = c.uid === this.hostId;
    switch (m.t) {
      case 'g': this.game?.message(c.uid, m); return;
      case 'leave': this.leave(c.uid); return;
      case 'ready': seat.ready = !!m.v; break;
      case 'emote': if (['dance', 'jump', 'celebrate', 'walk'].includes(m.v)) { seat.emote = m.v; seat.emoteAt = Date.now(); } break;
      case 'settings': if (!host || this.phase === 'playing') return; this.apply(m, c.uid); break;
      case 'kick': if (!host || m.id === c.uid || !this.seats.has(m.id)) return; this.kicked.add(m.id); { const k = this.seats.get(m.id)!.client; this.leave(m.id); if (k) send(k, { t: 'left', reason: 'The host removed you from the room.' }); } return;
      case 'invite': this.invite(c.uid, String(m.id)); return;
      case 'lobby': if (!host || this.phase !== 'results') return; this.phase = 'lobby'; this.results = null; for (const s of this.seats.values()) { s.ready = false; Object.assign(s, this.look(s.id)); } break;
      case 'start': if (!host) throw new GameError('Only the host can start.'); this.start(); return;
      default: return;
    }
    this.sync();
  }
  private invite(from: string, to: string) {
    if (!areFriends(from, to)) throw new GameError('You can only invite friends.');
    const u = userRow(to); if (!u || !hub.online(to)) throw new GameError('That friend is offline. Send them the PIN instead.');
    if (settingsOf(u).notifyInvites) hub.notify(to, { kind: 'invite', text: `${userRow(from)!.username} invited you to ${MODE[this.settings.mode].name}`, pin: this.pin });
  }

  private start() {
    if (this.phase === 'playing') return;
    for (const s of [...this.seats.values()]) if (!s.connected) this.leave(s.id);
    const info = MODE[this.settings.mode], waiting = [...this.seats.values()].filter((s) => s.id !== this.hostId && !s.ready);
    if (this.settings.mode === 'battle' && this.seats.size < 2) throw new GameError('Battle Quiz needs at least 2 players.');
    if (this.seats.size > info.max) throw new GameError(`${info.name} takes up to ${info.max} players.`);
    if (waiting.length) throw new GameError(`Waiting for ${waiting.map((s) => s.name).join(', ')} to get ready.`);
    let qs: Question[] = [];
    const subject = subjectOf(this.settings.quizId);
    if (subject) qs = subjectQuestions(subject);
    else if (this.settings.quizId) { const q = quizById(this.settings.quizId); if (!q || !canPlay(q, this.hostId)) { this.settings.quizId = null; this.settings.quizTitle = 'Random questions'; this.sync(); throw new GameError('That quiz is no longer available. Choose another one.'); } qs = q.questions; }
    // Racing always shows four answers, so true/false questions are left out there.
    if (this.settings.mode === 'race') qs = qs.filter((q) => q.options.length === 4);
    if (!qs.length) qs = randomQuestions();
    for (const s of this.seats.values()) Object.assign(s, this.look(s.id));
    this.practice = this.seats.size === 1; this.phase = 'playing'; this.results = null;
    this.game = createGame(this, qs); this.sync(); this.game.start();
  }

  finish(rows: { id: string; score: number; label: string; correct: number; total: number; active: boolean; rank: number; pets?: Record<string, number>; bonusCoins?: number }[]) {
    const paid = recordGame(this.settings.mode, { id: this.settings.quizId, title: this.settings.quizTitle }, rows, this.practice);
    this.results = rows.map((r) => {
      const u = userRow(r.id), p = u && toPublic(u), s = this.seats.get(r.id);
      return { id: r.id, name: s?.name ?? p?.username ?? 'Player', avatar: (s ?? p)!.avatar, car: (s ?? p)!.car, rank: r.rank, score: r.score, label: r.label, correct: r.correct, total: r.total, xp: 0, coins: 0, friendBonus: false, unlocked: [], ...paid.get(r.id) };
    });
    this.game?.dispose(); this.game = null; this.phase = 'results';
    for (const s of this.seats.values()) { s.ready = false; if (userRow(s.id)) Object.assign(s, this.look(s.id)); }
    this.sync();
  }

  connected = (uid: string) => !!this.seats.get(uid)?.connected;
  sendTo(uid: string, m: Msg) { const c = this.seats.get(uid)?.client; if (c) send(c, m); }
  broadcast(m: Msg) { const s = JSON.stringify(m); for (const x of this.seats.values()) if (x.client?.ws.readyState === 1) x.client.ws.send(s); }
  state(): RoomState {
    return {
      pin: this.pin, hostId: this.hostId, phase: this.phase, settings: this.settings, results: this.results, practice: this.practice,
      players: [...this.seats.values()].map(({ client, goneTimer, ...p }) => p),
    };
  }
  sync() { this.broadcast({ t: 'room', room: this.state() }); }
}

export function handleMessage(c: Client, m: Msg) {
  try {
    switch (m.t) {
      case 'ping': send(c, { t: 'pong', c: m.c, s: Date.now() }); return;
      case 'create': c.room?.leave(c.uid); new Room(c, m); return;
      case 'join': { const r = rooms.get(String(m.pin ?? '').replace(/\D/g, '')); if (!r) throw new GameError('No room has that PIN. Check the numbers and try again.'); r.join(c); return; }
      default: c.room?.message(c, m);
    }
  } catch (e) {
    if (e instanceof GameError) send(c, { t: 'err', error: e.message, re: m.t });
    else { console.error(e); send(c, { t: 'err', error: 'Something went wrong. Try again.', re: m.t }); }
  }
}
