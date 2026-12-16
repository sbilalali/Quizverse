import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { TRACK, type CarState } from '../shared/race.ts';
import { autopilot } from './util.ts';

const PORT = Number(process.env.TEST_PORT ?? 8899), base = `http://127.0.0.1:${PORT}`, dir = mkdtempSync(path.join(tmpdir(), 'qv-'));
let proc: ChildProcess; const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
before(async () => {
  proc = spawn(process.execPath, ['server/index.ts', '--dev'], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i++) { try { await fetch(base + '/api/config'); return; } catch { await sleep(150); } } throw new Error('server did not start');
});
after(async () => { proc.kill(); await sleep(400); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold the file */ } });

/** A real network player: its own account, cookie and WebSocket. */
class Player {
  cookie = ''; ws!: WebSocket; id = ''; room: any; g: any; snap: any; td: any; errs: string[] = []; notes: any[] = []; name: string; onMsg: (m: any) => void = () => {};
  constructor(name: string) { this.name = name; }
  async api(method: string, url: string, body?: unknown) {
    const r = await fetch(base + '/api' + url, { method, headers: { cookie: this.cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0]; return { status: r.status, data: (await r.json()) as any };
  }
  async signup() { const r = await this.api('POST', '/signup', { username: this.name, password: 'test-pass-123' }); assert.equal(r.status, 200, JSON.stringify(r.data)); this.id = r.data.id; await this.connect(); return this; }
  connect() {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: this.cookie } });
    this.ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.t === 'room') this.room = m.room; else if (m.t === 'g') this.g = m.g; else if (m.t === 's') this.snap = m; else if (m.t === 'td') this.td = m; else if (m.t === 'err') this.errs.push(m.error); else if (m.t === 'notify') this.notes.push(m); else if (m.t === 'gb' && this.g) this.g.board = m.board; else if (m.t === 'left') this.room = null; this.onMsg(m); });
    return new Promise<void>((ok, no) => { this.ws.on('open', () => ok()); this.ws.on('error', no); });
  }
  send(m: any) { this.ws.send(JSON.stringify(m)); }
  async until(f: () => any, ms = 8000, what = f.toString()) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`${this.name} timed out: ${what}`); await sleep(15); } }
}
const right = (q: any) => q.options.findIndex((o: string) => o.startsWith('right')), wrong = (q: any) => (right(q) + 1) % q.options.length;
let quizId = '';
async function lobby(names: string[], opts: any) {
  const ps = await Promise.all(names.map((n) => new Player(n).signup())), [h, ...rest] = ps;
  if (!quizId) { const questions = Array.from({ length: 12 }, (_, i) => ({ type: 'choice', text: `Q${i}`, options: ['right' + i, 'a' + i, 'b' + i, 'c' + i], correct: 0, time: 5 })); const r = await h.api('POST', '/quizzes', { title: 'Test quiz', status: 'published', questions }); assert.equal(r.status, 200, JSON.stringify(r.data)); quizId = r.data.quiz.id; }
  h.send({ t: 'create', quizId, ...opts }); await h.until(() => h.room);
  for (const p of rest) { p.send({ t: 'join', pin: h.room.pin }); await p.until(() => p.room); }
  await h.until(() => h.room.players.length === names.length); return ps;
}
const go = async (ps: Player[]) => { for (const p of ps.slice(1)) p.send({ t: 'ready', v: true }); await ps[0].until(() => ps[0].room.players.filter((x: any) => x.ready).length === ps.length - 1); ps[0].send({ t: 'start' }); await Promise.all(ps.map((p) => p.until(() => p.g && p.room.phase === 'playing'))); };
const done = (ps: Player[], ms: number) => Promise.all(ps.map((p) => p.until(() => p.room?.phase === 'results', ms, 'results')));
/** Answers each new question once, with a chosen delay and correctness. */
function answerer(p: Player, delay: number, ok: boolean | (() => boolean)) {
  let last = 0; p.onMsg = (m) => { if (m.t !== 'g' || !m.g.q || m.g.answer !== null || m.g.q.key === last || !['question', 'play'].includes(m.g.phase)) return; last = m.g.q.key; assert.equal(m.g.q.correct, undefined, 'answer leaked before reveal'); const q = m.g.q, good = typeof ok === 'function' ? ok() : ok; setTimeout(() => p.send({ t: 'g', a: 'answer', key: q.key, i: good ? right(q) : wrong(q) }), delay); };
}

test('accounts, validation and quiz privacy', async () => {
  const a = await new Player('AuthAnn').signup(), b = await new Player('AuthBob').signup();
  assert.equal((await new Player('x').api('POST', '/signup', { username: 'authann', password: 'test-pass-123' })).status, 409);
  assert.equal((await new Player('x').api('POST', '/login', { username: 'AuthAnn', password: 'nope-nope' })).status, 401);
  assert.equal((await new Player('x').api('GET', '/friends')).status, 401);
  const q = (await a.api('POST', '/quizzes', { title: 'Secret', status: 'published', visibility: 'private', questions: [{ type: 'truefalse', text: 'Yes?', correct: 0, time: 20 }] })).data.quiz;
  assert.equal((await b.api('GET', '/quizzes/' + q.id)).status, 404); assert.equal((await b.api('PUT', '/quizzes/' + q.id, q)).status, 404); assert.equal((await b.api('DELETE', '/quizzes/' + q.id)).status, 404);
  assert.equal((await a.api('POST', '/quizzes', { title: 'Bad', status: 'published', questions: [{ type: 'choice', text: 'Q', options: ['a', '', 'c', 'd'], correct: 0 }] })).status, 400);
  assert.equal((await a.api('PATCH', '/me', { avatar: { hat: 'crown' } })).status, 403, 'locked items cannot be equipped');
  assert.equal((await a.api('POST', '/buy', { item: 'hat:beanie' })).status, 200); assert.equal((await a.api('PATCH', '/me', { avatar: { hat: 'beanie' } })).data.avatar.hat, 'beanie');
  assert.equal((await a.api('POST', '/buy', { item: 'hat:crown' })).status, 403);
  assert.equal((await a.api('POST', '/daily')).status, 200); assert.equal((await a.api('POST', '/daily')).status, 400);
  await a.api('POST', '/friends/' + b.id); await b.until(() => b.notes.length); assert.equal((await b.api('POST', '/friends/' + a.id)).data.relation, 'friends');
  assert.equal((await a.api('GET', '/friends')).data.friends[0].online, true);
  a.send({ t: 'create', mode: 'classic' }); await a.until(() => a.room); a.send({ t: 'invite', id: b.id }); await b.until(() => b.notes.some((n) => n.kind === 'invite' && n.pin === a.room.pin));
  const ev = await fetch(base + '/api/logout', { method: 'POST', headers: { origin: 'http://evil.example' } }); assert.equal(ev.status, 403);
  const guest = new Player('GuestGus'); const g = await guest.api('POST', '/guest', { username: 'GuestGus' }); const up = await guest.api('POST', '/signup', { username: 'GusFull', password: 'test-pass-123' }); assert.equal(up.data.id, g.data.id); assert.equal(up.data.guest, false);
});

test('lobby: PIN, host, ready, kick and host handover', async () => {
  const ps = await lobby(['LobHost', 'LobTwo', 'LobThree'], { mode: 'classic' }), [h, two, three] = ps;
  h.send({ t: 'start' }); await h.until(() => h.errs.some((e) => e.includes('get ready')));
  two.send({ t: 'start' }); await two.until(() => two.errs.length);
  h.send({ t: 'kick', id: three.id }); await three.until(() => three.room === null); three.send({ t: 'join', pin: h.room.pin }); await three.until(() => three.errs.length);
  h.send({ t: 'leave' }); await two.until(() => two.room.hostId === two.id && two.room.players.length === 1);
});

test('racing: cars stop for questions, faster answers win, server decides', { timeout: 200_000 }, async () => {
  const ps = await lobby(['Speedy', 'Slowly', 'Wrongly'], { mode: 'race', laps: 1 }); await go(ps);
  const track = TRACK.get('meadow')!; answerer(ps[0], 300, true); answerer(ps[1], 5000, true); answerer(ps[2], 300, false);
  for (const p of ps) p.send({ t: 'g', a: 'loaded' });
  const car = (p: Player, id = p.id) => { const r = p.snap?.c.find((c: any) => c[0] === id); return r && { x: r[1], z: r[2], h: r[4], v: r[5], boost: r[7], power: r[8], dist: r[9] }; };
  const drive = setInterval(() => { for (const p of ps) { const c = car(p); if (!c || p.ws.readyState !== 1) continue; let idx = 0, bd = 1e9; track.pts.forEach((q, i) => { const d = (q.x - c.x) ** 2 + (q.z - c.z) ** 2; if (d < bd) { bd = d; idx = i; } }); const i = autopilot({ ...c, idx } as CarState, track); p.send({ t: 'g', a: 'i', th: 1, br: 0, st: i.steer, j: false }); } }, 33);
  await ps[0].until(() => ps[0].g.phase === 'race', 20000); const t0 = ps[0].snap.a; const cheat = car(ps[0])!.dist; ps[0].send({ t: 'g', a: 'i', th: 99, st: 0, dist: 9999 }); await sleep(100); assert.ok(car(ps[0])!.dist - cheat < 5, 'client cannot teleport');
  await ps[0].until(() => ps[0].g.phase === 'question', 15000); const activeAt = ps[0].snap.a - t0; console.log('question after', activeAt, 'ms of racing'); assert.ok(Math.abs(activeAt - 10000) < 250);
  await sleep(150); assert.equal(new Set(ps.map((p) => p.g.q.text + p.g.q.startsAt + p.g.q.endsAt + p.g.q.options)).size, 1, 'everyone sees the same question and clock'); assert.equal(ps[0].g.q.options.length, 4); assert.ok(Math.abs(ps[0].g.q.endsAt - ps[0].g.q.startsAt - 10000) < 5);
  await sleep(1000); for (const p of ps) assert.equal(car(p)!.v, 0, 'car is stopped'); const x = ps.map((p) => car(p)!.dist); await sleep(1500); assert.deepEqual(ps.map((p) => car(p)!.dist), x);
  await ps[0].until(() => ps[0].g.phase === 'reveal', 12000); const b = ps[0].g.boosts; console.log('boosts', ps.map((p) => b[p.id].power.toFixed(2)));
  assert.ok(b[ps[0].id].power > b[ps[1].id].power && b[ps[1].id].power > 0 && b[ps[2].id].power === 0);
  // Drop and reconnect in the middle of the race.
  ps[1].ws.close(); await ps[0].until(() => !ps[0].room.players.find((r: any) => r.id === ps[1].id).connected); ps[1].g = null; await ps[1].connect(); ps[1].send({ t: 'join', pin: ps[0].room.pin }); await ps[1].until(() => ps[1].g?.mode === 'race'); console.log('reconnected mid-race');
  await ps[0].until(() => ps[0].g.phase === 'race'); await sleep(800); console.log('speeds after restart', ps.map((p) => car(p)!.v.toFixed(0)), 'boosting', ps.map((p) => car(p)!.boost > 0)); assert.ok(car(ps[0])!.v > car(ps[2])!.v + 5);
  await done(ps, 120000); clearInterval(drive); const r = ps[0].room.results; console.log(r.map((x: any) => `${x.rank}. ${x.name} ${x.label} +${x.xp}xp`));
  assert.equal(r[0].name, 'Speedy'); assert.deepEqual(r, ps[2].room.results); assert.equal((await ps[0].api('GET', '/me')).data.wins, 1);
  ps[0].send({ t: 'lobby' }); await ps[1].until(() => ps[1].room.phase === 'lobby');
});

test('classic quiz', { timeout: 90_000, concurrency: true }, async () => {
  const ps = await lobby(['ClaFast', 'ClaWrong'], { mode: 'classic', questions: 3 }); answerer(ps[0], 100, true); answerer(ps[1], 200, false); await go(ps); await done(ps, 60000);
  const [a, b] = ps[0].room.results; assert.equal(a.name, 'ClaFast'); assert.equal(a.correct, 3); assert.equal(b.score, 0);
});
test('survival', { timeout: 90_000, concurrency: true }, async () => {
  const ps = await lobby(['SurGood', 'SurBad'], { mode: 'survival' }); answerer(ps[0], 100, true); answerer(ps[1], 100, false); await go(ps); await done(ps, 60000); assert.equal(ps[0].room.results[0].name, 'SurGood'); assert.match(ps[0].room.results[1].label, /Out in round 3/);
});
test('battle quiz', { timeout: 200_000, concurrency: true }, async () => {
  const ps = await lobby(['BatHit', 'BatMiss'], { mode: 'battle' }); answerer(ps[0], 100, true); answerer(ps[1], 100, false); const f = ps[0].onMsg; let r = 0;
  ps[0].onMsg = (m) => { f(m); if (m.t === 'g' && m.g.phase === 'move' && m.g.can && r !== m.g.round) { r = m.g.round; ps[0].send({ t: 'g', a: 'move', act: 'attack', target: ps[1].id }); } };
  await go(ps); await done(ps, 180000); console.log(ps[0].room.results.map((x: any) => x.label)); assert.equal(ps[0].room.results[0].name, 'BatHit');
});
test('speed quiz', { timeout: 100_000, concurrency: true }, async () => {
  const ps = await lobby(['SpdOne', 'SpdTwo'], { mode: 'speed', minutes: 1 }); answerer(ps[0], 200, true); answerer(ps[1], 900, true); await go(ps); await done(ps, 80000); const [a, b] = ps[0].room.results; console.log(a.label, '/', b.label); assert.ok(a.name === 'SpdOne' && a.correct > b.correct && a.correct > 30);
});
test('gold quest', { timeout: 100_000, concurrency: true }, async () => {
  const ps = await lobby(['GolOne', 'GolTwo'], { mode: 'gold', minutes: 1 }); answerer(ps[0], 200, true); answerer(ps[1], 200, false); const f = ps[0].onMsg; let opened = 0;
  ps[0].onMsg = (m) => { f(m); if (m.t === 'g' && m.g.choosing && !m.g.outcome) { assert.equal(m.g.chests, null, 'chest contents stay hidden'); ps[0].send({ t: 'g', a: 'chest', i: 1 }); } if (m.t === 'g' && m.g.outcome) opened++; };
  await go(ps); await done(ps, 80000); console.log('chests', opened, ps[0].room.results.map((x: any) => x.label)); assert.ok(opened > 8); assert.equal(ps[0].room.results[0].name, 'GolOne');
});
test('pet collector saves pets', { timeout: 100_000, concurrency: true }, async () => {
  const ps = await lobby(['PetOne', 'PetTwo'], { mode: 'pets', minutes: 1 }); answerer(ps[0], 300, true); answerer(ps[1], 300, false); const f = ps[0].onMsg; ps[0].onMsg = (m) => { f(m); if (m.t === 'g' && m.g.tokens >= 50) ps[0].send({ t: 'g', a: 'egg', k: 'crystal' }); };
  await go(ps); await done(ps, 80000); console.log(ps[0].room.results[0].label); const u = (await ps[0].api('GET', '/users/PetOne')).data; assert.ok(Object.keys(u.pets).length > 2);
});
test('tower defence', { timeout: 420_000, concurrency: true }, async () => {
  const ps = await lobby(['TowBuild', 'TowIdle'], { mode: 'tower' }); answerer(ps[0], 2500, true); answerer(ps[1], 2500, false); const spots = [[2, 2], [4, 3], [2, 4], [5, 4], [7, 3], [5, 3], [8, 3], [7, 1], [4, 6], [8, 1], [10, 4], [8, 5], [10, 5], [1, 2], [2, 3], [4, 4]]; let n = 0;
  const b = setInterval(() => { const p = ps[0]; if (!p.td || !p.g?.towers) return; if (n < spots.length) { const k = n % 4 === 2 ? 'cannon' : n % 4 === 1 ? 'frost' : 'blaster', cost = { cannon: 120, frost: 80, blaster: 60 }[k]!; if (p.td.r >= cost) { const [x, y] = spots[n++]; p.send({ t: 'g', a: 'build', x, y, k }); } } else for (const t of p.g.towers) if (t.lvl < 3 && p.td.r > 250) { p.send({ t: 'g', a: 'upgrade', x: t.x, y: t.y }); break; } }, 500);
  await go(ps); await done(ps, 400000); clearInterval(b); console.log(ps[0].room.results.map((x: any) => `${x.name}: ${x.label}, ${x.score}`)); assert.equal(ps[0].room.results[0].name, 'TowBuild');
});

test('a room can use a whole subject, and friends can be added', async () => {
  const ps = await lobby(['SubAnn', 'SubBob'], { mode: 'classic', questions: 5 }), [a, b] = ps;
  a.send({ t: 'settings', quizId: 'subject:Mathematics' }); await a.until(() => a.room.settings.quizTitle === 'Maths questions');
  const maths = new Set<string>(); for (const q of (await a.api('GET', '/quizzes?category=Mathematics')).data) for (const x of (await a.api('GET', '/quizzes/' + q.id)).data.questions) maths.add(x.text);
  await go(ps); await a.until(() => a.g?.q, 12000); assert.ok(maths.has(a.g.q.text), 'question is from the chosen subject: ' + a.g.q.text);
  a.send({ t: 'leave' }); b.send({ t: 'leave' });
  assert.equal((await a.api('POST', '/friends/' + b.id)).data.relation, 'sent'); assert.equal((await b.api('POST', '/friends/' + a.id)).data.relation, 'friends');
  const f = (await a.api('GET', '/friends')).data.friends; assert.equal(f.length, 1); assert.equal(f[0].online, true);
});
