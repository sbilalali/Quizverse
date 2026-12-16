import { EGGS, ENEMIES, PETS, petScore, TD_BLOCKED, TD_H, TD_LEN, TD_W, TD_WAVES, tdPos, TOWERS, TREASURES, type EnemyKind, type Rarity } from '../shared/catalog.ts';
import { boostFor, DT, NO_INPUT, RACE_ACTIVE_MS, RACE_QUESTION_MS, RACE_REVEAL_MS, respawn, spawn, stepCar, locate, TRACK, type CarState, type Input, type Track } from '../shared/race.ts';
import type { LiveQuestion, Question } from '../shared/types.ts';
import type { Room } from './rooms.ts';

type Msg = Record<string, any>;
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
/** Mixes the answer order so players cannot learn positions. True/false keeps its order. */
function mix(q: Question): Question {
  if (q.type === 'truefalse') return q;
  const order = shuffle([0, 1, 2, 3]); return { ...q, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct) };
}
export interface P { id: string; name: string; score: number; correct: number; total: number; gone: boolean; [k: string]: any }
interface Asked { q: Question; key: number; startsAt: number; endsAt: number }

export abstract class Game {
  room: Room; pool: Question[]; players = new Map<string, P>(); phase = 'intro'; until = 0; over = false; key = 0;
  private timers = new Set<NodeJS.Timeout>(); private deck: Question[] = [];
  constructor(room: Room, pool: Question[]) {
    this.room = room; this.pool = pool;
    for (const s of room.seats.values()) this.players.set(s.id, { id: s.id, name: s.name, score: 0, correct: 0, total: 0, gone: false });
  }
  after(ms: number, fn: () => void) { const t = setTimeout(() => { this.timers.delete(t); if (!this.over) fn(); }, ms); this.timers.add(t); return t; }
  every(ms: number, fn: () => void) { const t = setInterval(() => { if (!this.over) fn(); }, ms); this.timers.add(t); return t; }
  dispose() { this.over = true; for (const t of this.timers) { clearTimeout(t); clearInterval(t); } this.timers.clear(); }
  live() { return [...this.players.values()].filter((p) => !p.gone); }
  draw(): Question { if (!this.deck.length) this.deck = shuffle(this.pool); return mix(this.deck.pop()!); }
  show(a: Asked, reveal = false, counts?: number[]): LiveQuestion {
    return { key: a.key, text: a.q.text, image: a.q.image, options: a.q.options, startsAt: a.startsAt, endsAt: a.endsAt, ...(reveal ? { correct: a.q.correct, counts } : {}) };
  }
  board() { return [...this.players.values()].filter((p) => !p.gone || p.total > 0).map((p) => ({ id: p.id, name: p.name, score: p.score, gone: p.gone, ...this.extra(p) })).sort((a, b) => b.score - a.score); }
  extra(_p: P): object { return {}; }
  send(p: P) { this.room.sendTo(p.id, { t: 'g', g: { mode: this.room.settings.mode, phase: this.phase, until: this.until, board: this.board(), ...this.view(p) } }); }
  push() { for (const p of this.live()) this.send(p); }
  attach(id: string) { const p = this.players.get(id); if (p) this.send(p); }
  detach(_id: string) {}
  leave(id: string) { const p = this.players.get(id); if (p) { p.gone = true; this.onGone(p); } }
  onGone(_p: P) {}
  abstract start(): void;
  abstract view(p: P): object;
  abstract message(id: string, m: Msg): void;
  rankBy(p: P) { return p.score; }
  label(p: P) { return `${p.score.toLocaleString('en')} points`; }
  finish(extra: (p: P) => object = () => ({})) {
    if (this.over) return; this.over = true;
    const ps = [...this.players.values()].sort((a, b) => Number(a.gone) - Number(b.gone) || this.rankBy(b) - this.rankBy(a));
    let rank = 0; const rows = ps.map((p, i) => { if (!i || this.rankBy(ps[i - 1]) !== this.rankBy(p) || ps[i - 1].gone !== p.gone) rank = i + 1; return { id: p.id, score: p.score, label: p.gone ? 'Left the game' : this.label(p), correct: p.correct, total: p.total, active: !p.gone && (p.total > 0 || !!p.took), rank, ...extra(p) }; });
    this.room.finish(rows);
  }
}

// ===== Everyone answers the same question together =====
abstract class RoundGame extends Game {
  cur: Asked | null = null; answers = new Map<string, { i: number; at: number }>(); round = 0; revealed = false; qTimer?: NodeJS.Timeout; revealMs = 4500;
  start() { this.phase = 'intro'; this.until = Date.now() + 4000; this.push(); this.after(4000, () => this.next()); }
  eligible() { return this.live().filter((p) => !p.out); }
  ask() {
    const q = this.draw(), now = Date.now(); this.round++; this.answers.clear(); this.revealed = false;
    this.cur = { q, key: ++this.key, startsAt: now, endsAt: now + q.time * 1000 }; this.phase = 'question'; this.until = this.cur.endsAt; this.push();
    this.qTimer = this.after(q.time * 1000 + 150, () => this.reveal());
  }
  message(id: string, m: Msg) {
    const p = this.players.get(id); if (!p || p.gone) return;
    if (m.a === 'answer') {
      const c = this.cur, i = Number(m.i);
      if (this.phase !== 'question' || !c || p.out || m.key !== c.key || this.answers.has(id) || !Number.isInteger(i) || i < 0 || i >= c.q.options.length || Date.now() > c.endsAt + 150) return;
      this.answers.set(id, { i, at: Date.now() }); this.push(); this.checkAll();
    } else this.extraMessage(p, m);
  }
  extraMessage(_p: P, _m: Msg) {}
  checkAll() { if (this.phase === 'question' && this.eligible().filter((p) => this.room.connected(p.id)).every((p) => this.answers.has(p.id))) { clearTimeout(this.qTimer); this.phase = 'locked'; this.after(350, () => this.reveal()); } }
  detach() { this.checkAll(); }
  onGone() { if (!this.live().length) return; this.push(); this.checkAll(); }
  reveal() {
    const c = this.cur!; this.phase = 'reveal'; this.revealed = true; this.until = Date.now() + this.revealMs;
    for (const p of this.eligible()) {
      const a = this.answers.get(p.id), ok = a?.i === c.q.correct, taken = a ? Math.min(1, Math.max(0, (a.at - c.startsAt) / (c.endsAt - c.startsAt))) : 1;
      p.total++; if (ok) p.correct++; p.streak = ok ? (p.streak ?? 0) + 1 : 0; p.gain = 0; p.ok = ok; p.took = taken; this.grade(p, ok, taken);
    }
    this.push(); this.after(this.revealMs, () => this.next());
  }
  abstract grade(p: P, ok: boolean, taken: number): void;
  abstract next(): void;
  view(p: P): object {
    const counts = this.revealed && this.cur ? this.cur.q.options.map((_, i) => [...this.answers.values()].filter((a) => a.i === i).length) : undefined;
    return { round: this.round, rounds: this.room.settings.questions, q: this.cur && this.show(this.cur, this.revealed, counts), answer: this.answers.get(p.id)?.i ?? null, answered: this.answers.size, waiting: this.eligible().length, me: { ok: p.ok, gain: p.gain, streak: p.streak ?? 0, out: !!p.out } };
  }
}

class Classic extends RoundGame {
  next() { if (this.round >= this.room.settings.questions) this.finish(); else this.ask(); }
  grade(p: P, ok: boolean, taken: number) { if (ok) { p.gain = Math.round(1000 * (1 - taken / 2)) + Math.min(5, p.streak - 1) * 50; p.score += p.gain; } }
  extra(p: P) { return { streak: p.streak ?? 0 }; }
}

class Survival extends RoundGame {
  constructor(r: Room, q: Question[]) { super(r, q); for (const p of this.players.values()) p.lives = 3; }
  grade(p: P, ok: boolean, taken: number) { if (ok) { p.gain = 100 + Math.round(50 * (1 - taken)); p.score += p.gain; } else if (--p.lives <= 0) { p.out = true; p.outAt = this.round; } }
  next() {
    const alive = this.eligible();
    if (!alive.length || (this.players.size > 1 && alive.length <= 1) || this.round >= 40) this.finish(); else this.ask();
  }
  rankBy(p: P) { return (p.out ? p.outAt : 1000) * 1e6 + p.lives * 1e5 + p.score; }
  label(p: P) { return p.out ? `Out in round ${p.outAt}` : `Survived ${this.round} ${this.round === 1 ? 'round' : 'rounds'}`; }
  extra(p: P) { return { lives: p.lives, out: !!p.out }; }
}

class Battle extends RoundGame {
  events: object[] = []; moves = new Map<string, { act: string; target?: string }>(); mTimer?: NodeJS.Timeout;
  constructor(r: Room, q: Question[]) { super(r, q); this.revealMs = 2600; for (const p of this.players.values()) { p.hp = 100; p.dealt = 0; } }
  grade(p: P, ok: boolean, taken: number) { p.can = ok; p.force = ok ? Math.round(16 + 18 * (1 - taken)) : 0; }
  next() {
    if (this.phase === 'reveal') {
      const movers = this.eligible().filter((p) => p.can); this.moves.clear(); this.events = [];
      if (!movers.length) { this.after(0, () => this.resolve()); return; }
      this.phase = 'move'; this.until = Date.now() + 9000; this.push(); this.mTimer = this.after(9000, () => this.resolve()); return;
    }
    const alive = this.eligible(); if (alive.length <= 1 || this.round >= 20) this.finish(); else this.ask();
  }
  extraMessage(p: P, m: Msg) {
    if (m.a !== 'move' || this.phase !== 'move' || !p.can || p.out || this.moves.has(p.id) || !['attack', 'shield', 'heal'].includes(m.act)) return;
    if (m.act === 'attack') { const t = this.players.get(m.target); if (!t || t === p || t.out || t.gone) return; }
    this.moves.set(p.id, { act: m.act, target: m.target }); this.push(); this.checkMoves();
  }
  checkMoves() { if (this.phase === 'move' && this.eligible().filter((x) => x.can && this.room.connected(x.id)).every((x) => this.moves.has(x.id))) { clearTimeout(this.mTimer); this.phase = 'locked'; this.after(250, () => this.resolve()); } }
  checkAll() { super.checkAll(); this.checkMoves(); }
  resolve() {
    const on = (id: string, act: string) => this.moves.get(id)?.act === act;
    for (const p of this.eligible()) if (on(p.id, 'heal')) { const h = Math.min(100 - p.hp, 12 + Math.round(p.force / 3)); p.hp += h; this.events.push({ from: p.id, act: 'heal', n: h }); } else if (on(p.id, 'shield')) this.events.push({ from: p.id, act: 'shield', n: 0 });
    for (const p of this.eligible()) {
      const mv = this.moves.get(p.id); if (mv?.act !== 'attack') continue; const t = this.players.get(mv.target!)!; if (t.gone) continue;
      const n = on(t.id, 'shield') ? Math.round(p.force * 0.25) : p.force; t.hp = Math.max(0, t.hp - n); p.dealt += n; p.score += n; this.events.push({ from: p.id, act: 'attack', to: t.id, n, blocked: on(t.id, 'shield') });
    }
    for (const p of this.eligible()) if (p.hp <= 0) { p.out = true; p.outAt = this.round; }
    for (const p of this.players.values()) p.can = false;
    const ms = this.events.length ? 3800 : 1500; this.phase = 'resolve'; this.until = Date.now() + ms; this.push(); this.after(ms, () => this.next());
  }
  rankBy(p: P) { return (p.out ? p.outAt : 1000) * 1e7 + p.hp * 1e4 + p.dealt; }
  label(p: P) { return p.out ? `${p.dealt} damage, out in round ${p.outAt}` : `${p.hp} health left`; }
  extra(p: P) { return { hp: p.hp, out: !!p.out }; }
  view(p: P) { return { ...super.view(p), can: !!p.can, force: p.force ?? 0, move: this.moves.get(p.id) ?? null, events: this.phase === 'resolve' ? this.events : [] }; }
}

// ===== Everyone works through questions at their own pace =====
abstract class PacedGame extends Game {
  dirty = false; feed: { at: number; text: string }[] = [];
  start() {
    this.phase = 'intro'; this.until = Date.now() + 4000; this.push();
    this.after(4000, () => { this.phase = 'play'; this.until = Date.now() + this.length(); for (const p of this.live()) this.give(p); if (Number.isFinite(this.length())) this.after(this.length(), () => this.finish((p) => this.prize(p))); this.begin(); });
    this.every(700, () => { if (this.dirty) { this.dirty = false; this.room.broadcast({ t: 'gb', board: this.board(), feed: this.feed.slice(-4) }); } });
  }
  begin() {}
  prize(_p: P): object { return {}; }
  length() { return this.room.settings.minutes * 60_000; }
  give(p: P) {
    if (p.gone || p.out) return; if (!p.deck?.length) p.deck = shuffle(this.pool);
    const now = Date.now(); p.cur = { q: mix(p.deck.pop()), key: ++this.key, startsAt: now, endsAt: this.until }; p.pick = null; p.chests = null; p.outcome = null; this.send(p);
  }
  message(id: string, m: Msg) {
    const p = this.players.get(id); if (!p || p.gone || p.out || this.phase !== 'play') return;
    if (m.a !== 'answer') { this.action(p, m); return; }
    const c: Asked | undefined = p.cur, i = Number(m.i); if (!c || m.key !== c.key || p.pick !== null || !Number.isInteger(i) || i < 0 || i >= c.q.options.length) return;
    const ok = i === c.q.correct; p.pick = i; p.ok = ok; p.total++; p.streak = ok ? (p.streak ?? 0) + 1 : 0; p.gain = 0; if (ok) p.correct++;
    this.graded(p, ok, (Date.now() - c.startsAt) / 1000); this.dirty = true; this.send(p);
    if (!p.chests) this.after(ok ? 750 : 2400, () => this.give(p));
  }
  abstract graded(p: P, ok: boolean, secs: number): void;
  action(_p: P, _m: Msg) {}
  say(text: string) { this.feed.push({ at: Date.now(), text }); if (this.feed.length > 20) this.feed.shift(); this.dirty = true; }
  onGone() { this.dirty = true; }
  view(p: P): object { return { q: p.cur && this.show(p.cur, p.pick !== null), answer: p.pick, me: { ok: p.ok, gain: p.gain ?? 0, streak: p.streak ?? 0, score: p.score, correct: p.correct, total: p.total }, feed: this.feed.slice(-4) }; }
}

class Speed extends PacedGame {
  graded(p: P, ok: boolean, secs: number) { if (ok) { p.gain = 100 + Math.max(0, Math.round(60 - secs * 8)) + Math.min(10, p.streak - 1) * 10; p.score += p.gain; } }
  label(p: P) { return `${p.correct} right, ${p.score.toLocaleString('en')} points`; }
}

class Gold extends PacedGame {
  graded(p: P, ok: boolean) { if (ok) p.chests = [this.roll(p), this.roll(p), this.roll(p)]; }
  roll(p: P) {
    const r = Math.random() * 100, rich = this.live().some((o) => o !== p && o.score >= 20);
    if (r < 46) return { kind: 'gold', n: 20 + rnd(41) }; if (r < 64) return { kind: 'gold', n: 80 + rnd(71) };
    if (r < 72) return { kind: 'double', n: 0 }; if (r < 82) return { kind: 'lose', n: 25 }; if (r < 96 && rich) return { kind: 'steal', n: 15 + rnd(11) };
    return r >= 96 ? { kind: 'jackpot', n: 250 } : { kind: 'gold', n: 50 };
  }
  action(p: P, m: Msg) {
    if (m.a !== 'chest' || !p.chests || p.outcome || ![0, 1, 2].includes(m.i)) return;
    const c = p.chests[m.i]; let gain = c.n, victim: P | undefined;
    if (c.kind === 'double') gain = Math.min(300, Math.max(30, p.score));
    if (c.kind === 'lose') gain = -Math.round(p.score * 0.25);
    if (c.kind === 'steal') {
      victim = shuffle(this.live().filter((o) => o !== p && o.score >= 20))[0]; gain = victim ? Math.round(victim.score * (c.n / 100)) : 50;
      if (victim) { victim.score -= gain; this.say(`${p.name} stole ${gain} gold from ${victim.name}`); this.room.sendTo(victim.id, { t: 'notify', kind: 'game', text: `${p.name} stole ${gain} of your gold!` }); this.send(victim); }
    }
    if (c.kind === 'jackpot') this.say(`${p.name} found a 250 gold jackpot!`);
    p.score = Math.max(0, p.score + gain); p.gain = gain; p.outcome = { i: m.i, kind: c.kind, n: gain, from: victim?.name }; this.dirty = true; this.send(p); this.after(2300, () => this.give(p));
  }
  prize(p: P) { return { bonusCoins: TREASURES.filter((t) => p.score >= t.at).length * 8 }; }
  label(p: P) { return `${p.score.toLocaleString('en')} gold`; }
  view(p: P) { return { ...super.view(p), choosing: !!p.chests, chests: p.outcome ? p.chests : null, outcome: p.outcome ?? null }; }
}

class Pets extends PacedGame {
  constructor(r: Room, q: Question[]) { super(r, q); for (const p of this.players.values()) { p.tokens = 0; p.pets = {}; } }
  graded(p: P, ok: boolean, secs: number) { if (ok) { p.gain = 12 + Math.max(0, Math.round(8 - secs)); p.tokens += p.gain; } }
  action(p: P, m: Msg) {
    if (m.a !== 'egg') return; const e = EGGS.find((x) => x.key === m.k); if (!e || p.tokens < e.cost) return;
    p.tokens -= e.cost; let r = Math.random() * 100, rarity: Rarity = 'common'; for (const [k, w] of Object.entries(e.odds) as [Rarity, number][]) { if (r < w) { rarity = k; break; } r -= w; }
    const opts = PETS.filter((x) => x.rarity === rarity), pet = opts[rnd(opts.length)]; p.pets[pet.id] = (p.pets[pet.id] ?? 0) + 1; p.score = petScore(p.pets); p.hatched = { id: pet.id, n: (p.hatched?.n ?? 0) + 1, egg: e.key };
    if (rarity === 'legendary' || rarity === 'epic') this.say(`${p.name} hatched ${pet.name}, ${rarity === 'epic' ? 'an epic' : 'a legendary'} pet!`); this.dirty = true; this.send(p);
  }
  prize(p: P) { return { pets: p.pets }; }
  label(p: P) { return `${p.score.toLocaleString('en')} pet power`; }
  view(p: P) { return { ...super.view(p), tokens: p.tokens, pets: p.pets, hatched: p.hatched ?? null }; }
}

interface Enemy { id: number; k: EnemyKind; d: number; hp: number; max: number; slow: number }
interface Tower { x: number; y: number; k: string; lvl: number; cd: number; spent: number }
const TICK = 0.1, KINDS = Object.keys(ENEMIES) as EnemyKind[];
class TowerGame extends PacedGame {
  wave = 0; nextWave = 0; spawns: { at: number; k: EnemyKind; hp: number }[] = []; clock = 0; eid = 0;
  constructor(r: Room, q: Question[]) { super(r, q); for (const p of this.players.values()) { p.energy = 130; p.lives = 20; p.enemies = []; p.towers = []; p.kills = 0; } }
  length() { return Infinity; }
  begin() { this.until = 0; this.nextWave = 15; this.every(TICK * 1000, () => this.tick()); }
  graded(p: P, ok: boolean, secs: number) { if (ok) { p.gain = 35 + Math.max(0, Math.round(18 - secs * 2)); p.energy += p.gain; } }
  action(p: P, m: Msg) {
    const x = Number(m.x), y = Number(m.y); if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= TD_W || y >= TD_H) return;
    const t: Tower | undefined = p.towers.find((o: Tower) => o.x === x && o.y === y);
    if (m.a === 'build') { const def = TOWERS.find((d) => d.key === m.k); if (!def || t || TD_BLOCKED.has(`${x},${y}`) || p.energy < def.cost) return; p.energy -= def.cost; p.towers.push({ x, y, k: def.key, lvl: 1, cd: 0, spent: def.cost }); }
    else if (m.a === 'upgrade') { if (!t || t.lvl >= 3) return; const c = Math.round(TOWERS.find((d) => d.key === t.k)!.cost * 0.8 * t.lvl); if (p.energy < c) return; p.energy -= c; t.lvl++; t.spent += c; }
    else if (m.a === 'sell') { if (!t) return; p.energy += Math.round(t.spent * 0.6); p.towers = p.towers.filter((o: Tower) => o !== t); } else return;
    this.send(p);
  }
  launch() {
    const n = ++this.wave, hp = 1.24 ** (n - 1); let at = this.clock; const add = (k: EnemyKind, c: number, gap: number) => { for (let i = 0; i < c; i++) { this.spawns.push({ at, k, hp: ENEMIES[k].hp * hp }); at += gap; } };
    add('grunt', 4 + n, 0.9); if (n >= 3) add('fast', n, 0.5); if (n >= 4 && n % 2 === 0) add('tank', Math.floor(n / 3), 1.6); if (n % 6 === 0) add('boss', 1, 1);
    this.nextWave = n < TD_WAVES ? this.clock + 21 : Infinity; this.dirty = true;
  }
  tick() {
    this.clock += TICK; if (this.clock >= this.nextWave) this.launch();
    const due = this.spawns.filter((s) => s.at <= this.clock); this.spawns = this.spawns.filter((s) => s.at > this.clock);
    let busy = this.spawns.length > 0 || this.nextWave !== Infinity; const playing = this.live().filter((p) => !p.out);
    for (const p of playing) {
      for (const s of due) p.enemies.push({ id: ++this.eid, k: s.k, d: 0, hp: s.hp, max: s.hp, slow: 0 });
      const shots: number[][] = [];
      for (const e of p.enemies as Enemy[]) { e.slow = Math.max(0, e.slow - TICK); e.d += ENEMIES[e.k].speed * (e.slow > 0 ? 0.5 : 1) * TICK; if (e.d >= TD_LEN) { p.lives = Math.max(0, p.lives - ENEMIES[e.k].dmg); e.hp = -1e9; this.dirty = true; } }
      for (const t of p.towers as Tower[]) {
        t.cd -= TICK; if (t.cd > 0) continue; const def = TOWERS.find((d) => d.key === t.k)!, range = def.range + (t.lvl - 1) * 0.35;
        let best: Enemy | null = null; for (const e of p.enemies as Enemy[]) { if (e.hp <= 0 || (best && e.d <= best.d)) continue; const [ex, ey] = tdPos(e.d); if (Math.hypot(ex - t.x, ey - t.y) <= range) best = e; }
        if (!best) { t.cd = 0; continue; } t.cd = def.rate; const dmg = def.dmg * (1 + 0.65 * (t.lvl - 1)), [bx, by] = tdPos(best.d); shots.push([t.x, t.y, best.id]);
        for (const e of p.enemies as Enemy[]) { if (e !== best) { if (!def.splash) continue; const [ex, ey] = tdPos(e.d); if (Math.hypot(ex - bx, ey - by) > def.splash) continue; } e.hp -= dmg; if (def.slow) e.slow = 1.6; }
      }
      const before = p.enemies.length; p.enemies = p.enemies.filter((e: Enemy) => { if (e.hp > 0) return true; if (e.hp > -1e8) { p.kills++; p.energy += e.k === 'boss' ? 40 : 2; } return false; }); if (before !== p.enemies.length) this.dirty = true;
      p.reached = this.wave; p.score = (this.wave - 1) * 100 + p.kills * 5 + p.lives * 20; if (p.score < 0) p.score = 0;
      if (p.lives <= 0) { p.out = true; p.cur = null; p.score = Math.max(0, (this.wave - 1) * 100 + p.kills * 5); this.say(`${p.name}'s base fell in wave ${this.wave}`); this.send(p); }
      if (p.enemies.length) busy = true;
      this.room.sendTo(p.id, { t: 'td', e: p.enemies.map((e: Enemy) => [e.id, KINDS.indexOf(e.k), Math.round(e.d * 100) / 100, Math.round((e.hp / e.max) * 100), e.slow > 0 ? 1 : 0]), s: shots, r: p.energy, l: p.lives, w: this.wave, n: this.nextWave === Infinity ? null : Math.max(0, Math.ceil(this.nextWave - this.clock)) });
    }
    if (!busy || !this.live().some((p) => !p.out)) this.finish();
  }
  extra(p: P) { return { lives: p.lives, out: !!p.out }; }
  label(p: P) { return p.out ? `Fell in wave ${p.reached}` : `Held all ${TD_WAVES} waves`; }
  view(p: P) { return { ...super.view(p), energy: p.energy, towers: p.towers.map(({ x, y, k, lvl, spent }: Tower) => ({ x, y, k, lvl, spent })), out: !!p.out }; }
}

// ===== 3D racing. The server simulates every car and decides laps, answers, boosts and the winner. =====
interface Racer extends P { c: CarState; inp: Input; loaded: boolean; fin: number; ans: { i: number; at: number } | null; jump: boolean }
class Race extends Game {
  track: Track; laps: number; cur: Asked | null = null; active = 0; lastQ = 0; firstFin = 0; boosts: Record<string, { ok: boolean; secs: number; power: number }> = {}; qEnd = 0; loadBy = 0; frame = 0;
  constructor(r: Room, q: Question[]) {
    super(r, q); this.track = TRACK.get(r.settings.track)!; this.laps = r.settings.laps; let slot = 0;
    for (const p of shuffle([...this.players.values()])) Object.assign(p, { c: spawn(this.track, slot++), inp: { ...NO_INPUT }, loaded: false, fin: 0, ans: null });
  }
  racers() { return this.live() as Racer[]; }
  start() {
    this.phase = 'load'; this.loadBy = Date.now() + 12_000; this.push();
    let last = performance.now(), acc = 0;
    this.every(8, () => { const now = performance.now(); acc = Math.min(0.25, acc + (now - last) / 1000); last = now; while (acc >= DT && !this.over) { acc -= DT; this.step(); } });
  }
  step() {
    const now = Date.now(), rs = this.racers();
    if (this.phase === 'load') { if (now < this.loadBy && rs.some((r) => !r.loaded && this.room.connected(r.id))) return; this.phase = 'countdown'; this.until = now + 4000; this.push(); }
    if (this.phase === 'countdown' && now >= this.until) { this.phase = 'race'; this.until = 0; this.push(); }
    if (this.phase === 'question' && (now > this.cur!.endsAt + 120 || (now - this.cur!.startsAt > 700 && rs.filter((r) => !r.fin && this.room.connected(r.id)).every((r) => r.ans)))) this.grade(now);
    if (this.phase === 'reveal' && now >= this.until) this.resume();
    const racing = this.phase === 'race';
    if (racing) this.active += DT * 1000;
    if (racing || this.phase === 'question' || this.phase === 'reveal') {
      for (const r of rs) {
        const inp = r.fin ? { throttle: 0, brake: 0.35, steer: 0, jump: false } : this.room.connected(r.id) ? r.inp : NO_INPUT; if (r.fin && r.c.v < 0.5) { r.c.v = 0; continue; }
        const before = r.c.dist; stepCar(r.c, inp, this.track, !racing); r.inp.jump = false;
        const goal = this.laps * this.track.len;
        if (racing && !r.fin && r.c.dist >= goal) { const k = r.c.dist > before ? (goal - before) / (r.c.dist - before) : 1; r.fin = Math.round(this.active - DT * 1000 * (1 - k)); r.took = 1; this.firstFin ||= this.active; this.push(); }
      }
      if (racing) this.bump(rs);
    }
    if (racing) {
      if (rs.every((r) => r.fin) || (this.firstFin && this.active - this.firstFin > 40_000) || this.active > this.laps * 120_000) { this.phase = 'done'; this.until = now + 3000; this.push(); this.after(3000, () => this.end()); }
      else if (this.active - this.lastQ >= RACE_ACTIVE_MS && rs.some((r) => !r.fin)) this.question(now);
    }
    if (++this.frame % 3 === 0) this.room.broadcast({ t: 's', now, a: Math.round(this.active), c: rs.map((r) => [r.id, r3(r.c.x), r3(r.c.z), r3(r.c.y), r3(r.c.h), r3(r.c.v), r3(r.c.st), r3(r.c.boost), r3(r.c.power), r3(r.c.dist), r.fin, r3(r.c.slick), r3(r.c.vy)]) });
  }
  /** Cars nudge each other apart instead of overlapping. */
  bump(rs: Racer[]) {
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i].c, b = rs[j].c, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > 3.1 || d < 1e-4 || Math.abs(a.y - b.y) > 1) continue;
      const p = (3.1 - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; locate(a, this.track); locate(b, this.track);
    }
  }
  question(now: number) {
    this.lastQ = this.active; for (const r of this.racers()) r.ans = null; this.boosts = {};
    this.cur = { q: this.draw(), key: ++this.key, startsAt: now, endsAt: now + RACE_QUESTION_MS }; this.phase = 'question'; this.until = this.cur.endsAt; this.push();
  }
  grade(now: number) {
    for (const r of this.racers()) {
      if (r.fin) continue; const ok = r.ans?.i === this.cur!.q.correct, taken = r.ans ? (r.ans.at - this.cur!.startsAt) / RACE_QUESTION_MS : 1; r.total++; if (ok) r.correct++;
      const b = boostFor(taken); this.boosts[r.id] = ok ? { ok, secs: Math.round(taken * 100) / 10, power: b.power } : { ok: false, secs: 0, power: 0 };
      if (ok) { r.nextBoost = b.seconds; r.nextPower = b.power; } else r.nextBoost = 0;
    }
    this.phase = 'reveal'; this.until = now + RACE_REVEAL_MS; this.push();
  }
  resume() { for (const r of this.racers()) if (r.nextBoost) { r.c.boost = r.nextBoost; r.c.power = r.nextPower; r.nextBoost = 0; } this.phase = 'race'; this.until = 0; this.push(); }
  message(id: string, m: Msg) {
    const r = this.players.get(id) as Racer | undefined; if (!r || r.gone) return;
    if (m.a === 'i') { const n = (v: unknown, lo: number) => Math.min(1, Math.max(lo, Number(v) || 0)); r.inp = { throttle: n(m.th, 0), brake: n(m.br, 0), steer: n(m.st, -1), jump: r.inp.jump || !!m.j }; }
    else if (m.a === 'loaded') r.loaded = true;
    else if (m.a === 'respawn') { if (this.phase === 'race' && !r.fin) respawn(r.c, this.track); }
    else if (m.a === 'answer') { const i = Number(m.i); if (this.phase !== 'question' || r.fin || r.ans || m.key !== this.cur!.key || !Number.isInteger(i) || i < 0 || i > 3) return; r.ans = { i, at: Date.now() }; this.push(); }
  }
  detach(id: string) { const r = this.players.get(id) as Racer; if (r) { r.inp = { ...NO_INPUT }; r.loaded = false; } }
  onGone() { if (this.live().length) this.push(); }
  end() { for (const r of this.racers()) { if (!r.took && r.c.dist > this.track.len * 0.25) r.took = 1; r.score = Math.round((1000 * Math.max(0, r.c.dist)) / (this.laps * this.track.len)); } this.finish(); }
  rankBy(p: P) { const r = p as Racer; return r.fin ? 1e9 - r.fin : r.c.dist; }
  label(p: P) { const f = (p as Racer).fin; return f ? `${Math.floor(f / 60000)}:${((f % 60000) / 1000).toFixed(2).padStart(5, '0')}` : 'Did not finish'; }
  view(p: P): object {
    const r = p as Racer, shown = this.phase === 'question' || this.phase === 'reveal', rs = this.racers().filter((x) => !x.fin);
    const counts = this.phase === 'reveal' ? [0, 1, 2, 3].map((i) => rs.filter((x) => x.ans?.i === i).length) : undefined;
    return { track: this.track.id, laps: this.laps, q: shown && this.cur ? this.show(this.cur, this.phase === 'reveal', counts) : null, answer: r.ans?.i ?? null, answered: rs.filter((x) => x.ans).length, waiting: rs.length, boosts: this.boosts, fin: r.fin };
  }
}
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function createGame(room: Room, pool: Question[]): Game {
  const G = { race: Race, classic: Classic, tower: TowerGame, gold: Gold, pets: Pets, battle: Battle, survival: Survival, speed: Speed }[room.settings.mode];
  return new G(room, pool);
}
