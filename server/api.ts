import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { ACHIEVEMENTS, ITEM, isFree } from '../shared/catalog.ts';
import { CATEGORIES, DEFAULT_SETTINGS, DIFFICULTIES, levelOf, type Question } from '../shared/types.ts';
import * as D from './db.ts';
import { all, get, HttpError, run } from './db.ts';
import * as P from './progress.ts';
import { aiConfigured, generateQuestions } from './ai.ts';
import { hub } from './rooms.ts';

interface Ctx { uid: string | undefined; body: any; query: URLSearchParams; params: string[]; token: string | undefined; ip: string; res: ServerResponse }
type Handler = (c: Ctx) => unknown | Promise<unknown>;
const routes: [string, RegExp, boolean, Handler][] = [];
const on = (method: string, pattern: string, auth: boolean, h: Handler) => routes.push([method, new RegExp('^/api' + pattern.replace(/:\w+/g, '([^/]+)') + '$'), auth, h]);

// ---- Rate limiting (in memory, per key) ----
const hits = new Map<string, number[]>();
function limit(key: string, max: number, ms: number) {
  const now = Date.now(), h = (hits.get(key) ?? []).filter((t) => now - t < ms);
  if (h.length >= max) throw new HttpError(429, 'Too many tries. Wait a while and try again.');
  h.push(now); hits.set(key, h);
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h[h.length - 1] > 36e5) hits.delete(k); }, 6e5).unref();

const cookie = (res: ServerResponse, token: string, age = 30 * 86400) =>
  res.setHeader('Set-Cookie', `qv=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.COOKIE_SECURE ? '; Secure' : ''}`);
const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

// ---- Accounts ----
on('POST', '/signup', false, ({ body, uid, ip, res }) => {
  limit('signup:' + ip, 60, 36e5);
  const guest = uid && D.userRow(uid)?.guest;
  let id = uid!; if (guest) D.upgradeGuest(id, body.username, body.password); else id = D.createUser(body.username, String(body.password ?? ''));
  cookie(res, D.newSession(id)); return D.me(id);
});
on('POST', '/login', false, ({ body, ip, res }) => { limit('login:' + ip, 15, 6e4); limit('login:' + str(body.username, 16).toLowerCase(), 8, 6e4); const id = D.login(body.username, body.password); cookie(res, D.newSession(id)); return D.me(id); });
on('POST', '/guest', false, ({ body, ip, res }) => { limit('guest:' + ip, 150, 36e5); const id = D.createUser(body.username, null); cookie(res, D.newSession(id)); return D.me(id); });
on('POST', '/logout', false, ({ token, res, uid }) => { if (token) D.endSession(token); if (uid) hub.drop(uid); cookie(res, '', 0); return { ok: true }; });
on('GET', '/me', false, ({ uid }) => (uid ? D.me(uid) : null));
on('PATCH', '/me', true, ({ uid, body }) => {
  const id = uid!, u = D.userRow(id)!;
  if (body.avatar) D.saveAvatar(id, body.avatar);
  if (body.car) D.saveCar(id, body.car);
  if (body.bio !== undefined) run('UPDATE users SET bio = ? WHERE id = ?', str(body.bio, 160), id);
  if (body.picture !== undefined) { if (body.picture !== null && !/^\/uploads\/[\w-]+\.\w+$/.test(body.picture)) throw new HttpError(400, 'Upload the picture first.'); run('UPDATE users SET picture = ? WHERE id = ?', body.picture, id); }
  if (body.username !== undefined && body.username !== u.username) {
    const n = D.validName(body.username); if (get('SELECT 1 FROM users WHERE username = ? AND id != ?', n, id)) throw new HttpError(409, 'That username is taken. Try another one.');
    run('UPDATE users SET username = ? WHERE id = ?', n, id);
  }
  if (body.settings) {
    const s: any = D.settingsOf(u);
    for (const [k, d] of Object.entries(DEFAULT_SETTINGS)) { const v = body.settings[k]; if (v !== undefined && typeof v === typeof d) s[k] = typeof v === 'number' ? Math.min(1, Math.max(0, v)) : v; }
    if (!['light', 'dark'].includes(s.theme)) s.theme = 'light'; if (!['en', 'es', 'fr', 'de'].includes(s.lang)) s.lang = 'en'; if (s.bg && !/^#[0-9a-f]{6}$/i.test(s.bg)) s.bg = '';
    if (!['public', 'friends'].includes(s.profileVisibility)) s.profileVisibility = 'public';
    run('UPDATE users SET settings = ? WHERE id = ?', JSON.stringify(s), id);
  }
  hub.refresh(id); return D.me(id);
});
on('POST', '/password', true, ({ uid, body, token }) => {
  limit('pw:' + uid, 8, 6e5); const u = D.userRow(uid!)!; if (!u.pass) throw new HttpError(400, 'Guests can create an account to set a password.');
  if (!D.checkPw(String(body.current ?? ''), u.pass)) throw new HttpError(403, 'Your current password is not right.');
  D.setPw(uid!, body.password); D.endOtherSessions(uid!, token!); return { ok: true };
});
on('POST', '/delete-account', true, ({ uid, body, res }) => {
  limit('pw:' + uid, 8, 6e5); const u = D.userRow(uid!)!; if (u.pass && !D.checkPw(String(body.password ?? ''), u.pass)) throw new HttpError(403, 'That password is not right.');
  hub.drop(uid!); run('DELETE FROM users WHERE id = ?', uid); cookie(res, '', 0); return { ok: true };
});

// ---- Profiles and friends ----
on('GET', '/users/:name', false, ({ uid, params }) => {
  const r = get('SELECT * FROM users WHERE username = ?', params[0]); if (!r) throw new HttpError(404, 'No player has that username.');
  const s = D.settingsOf(r), self = r.id === uid, friend = !!uid && D.areFriends(uid, r.id), hidden = !self && !friend && s.profileVisibility === 'friends';
  const rel = !uid || self ? null : friend ? 'friends' : get('SELECT 1 FROM friends WHERE a = ? AND b = ?', uid, r.id) ? 'sent' : get('SELECT 1 FROM friends WHERE a = ? AND b = ?', r.id, uid) ? 'received' : null;
  const base = { user: D.toPublic(r), self, relation: rel, hidden, system: !!r.system };
  if (hidden) return { ...base, history: [], achievements: [], pets: {}, quizzes: [] };
  return {
    ...base, history: all('SELECT mode, quiz_title, label, rank, players, won, correct, total, xp, at FROM history WHERE user_id = ? ORDER BY at DESC LIMIT 25', r.id),
    achievements: all('SELECT key, at FROM achievements WHERE user_id = ?', r.id),
    pets: Object.fromEntries(all('SELECT pet, count FROM pets WHERE user_id = ?', r.id).map((p) => [p.pet, p.count])),
    quizzes: D.quizRows("WHERE q.owner = ? AND q.status = 'published' AND q.visibility = 'public' ORDER BY q.plays DESC LIMIT 12", r.id),
  };
});
on('GET', '/friends', true, ({ uid }) => {
  const id = uid!, list = (sql: string, ...p: any[]) => all(sql, ...p).map((r) => ({ ...D.toPublic(r), online: D.settingsOf(r).showOnline && hub.online(r.id) }));
  return {
    friends: list('SELECT u.* FROM users u JOIN friends f ON f.accepted = 1 AND ((f.a = ? AND f.b = u.id) OR (f.b = ? AND f.a = u.id)) ORDER BY u.username', id, id),
    incoming: list('SELECT u.* FROM users u JOIN friends f ON f.accepted = 0 AND f.b = ? AND f.a = u.id', id),
    outgoing: list('SELECT u.* FROM users u JOIN friends f ON f.accepted = 0 AND f.a = ? AND f.b = u.id', id),
  };
});
on('GET', '/search-users', true, ({ uid, query }) => {
  const q = str(query.get('q'), 16).replace(/[%_\\]/g, (m) => '\\' + m); if (q.length < 2) return [];
  return all("SELECT * FROM users WHERE username LIKE ? ESCAPE '\\' AND id != ? AND system = 0 LIMIT 12", q + '%', uid).map(D.toPublic);
});
on('POST', '/friends/:id', true, ({ uid, params: [other] }) => {
  limit('fr:' + uid, 40, 36e5); const u = D.userRow(other); if (!u || u.system || other === uid) throw new HttpError(404, 'That player is not available.');
  if (get('SELECT 1 FROM friends WHERE a = ? AND b = ?', other, uid)) { run('UPDATE friends SET accepted = 1 WHERE a = ? AND b = ?', other, uid); hub.notify(other, { kind: 'friend', text: `${D.userRow(uid!)!.username} accepted your friend request` }); return { relation: 'friends' }; }
  if (!D.settingsOf(u).allowRequests) throw new HttpError(403, 'This player is not taking friend requests.');
  run('INSERT OR IGNORE INTO friends VALUES (?,?,0,?)', uid, other, Date.now());
  if (D.settingsOf(u).notifyFriends) hub.notify(other, { kind: 'friend', text: `${D.userRow(uid!)!.username} wants to be friends` });
  return { relation: 'sent' };
});
on('DELETE', '/friends/:id', true, ({ uid, params: [o] }) => { run('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', uid, o, o, uid); return { relation: null }; });

// ---- Shop ----
on('POST', '/buy', true, ({ uid, body }) => {
  const item = ITEM.get(String(body.item)); if (!item || isFree(item.id)) throw new HttpError(400, 'That item is not for sale.');
  return D.tx(() => {
    const u = D.userRow(uid!)!; if (get('SELECT 1 FROM owned WHERE user_id = ? AND item = ?', uid, item.id)) throw new HttpError(400, 'You already own this.');
    if (levelOf(u.xp) < item.level) throw new HttpError(403, `This unlocks at level ${item.level}.`);
    if (u.coins < item.price) throw new HttpError(402, `You need ${item.price - u.coins} more coins.`);
    run('UPDATE users SET coins = coins - ? WHERE id = ?', item.price, uid); run('INSERT INTO owned VALUES (?,?)', uid, item.id); return D.me(uid!);
  });
});

// ---- Progress ----
on('GET', '/challenges', true, ({ uid }) => ({ challenges: P.challengeState(uid!), me: D.me(uid!), achievements: all('SELECT key, at FROM achievements WHERE user_id = ?', uid), total: ACHIEVEMENTS.length }));
on('POST', '/challenges/:key', true, ({ uid, params }) => ({ ...P.claimChallenge(uid!, params[0]), me: D.me(uid!) }));
on('POST', '/daily', true, ({ uid }) => ({ ...P.claimDaily(uid!), me: D.me(uid!) }));
on('GET', '/leaderboard/:board', false, ({ uid, params: [board] }) => {
  const week = Date.now() - 7 * 864e5; let rows: any[];
  const pub = (r: any) => ({ ...D.toPublic(r), value: r.value as number });
  if (board === 'global') rows = all('SELECT *, xp AS value FROM users WHERE system = 0 AND xp > 0 ORDER BY xp DESC LIMIT 200');
  else if (board === 'weekly') rows = all('SELECT u.*, SUM(l.amount) AS value FROM xp_log l JOIN users u ON u.id = l.user_id WHERE l.at > ? GROUP BY u.id ORDER BY value DESC LIMIT 200', week);
  else if (board === 'racing') rows = all("SELECT u.*, SUM(h.won) AS value FROM history h JOIN users u ON u.id = h.user_id WHERE h.mode = 'race' GROUP BY u.id HAVING value > 0 ORDER BY value DESC, u.xp DESC LIMIT 200");
  else if (board === 'quiz') rows = all("SELECT u.*, SUM(h.correct) AS value FROM history h JOIN users u ON u.id = h.user_id WHERE h.mode != 'race' GROUP BY u.id HAVING value > 0 ORDER BY value DESC LIMIT 200");
  else if (board === 'friends') { if (!uid) throw new HttpError(401, 'Sign in to see your friends.'); const ids = [uid, ...D.friendIds(uid)]; return ids.map((i) => D.userRow(i)!).sort((a, b) => b.xp - a.xp).map((r) => pub({ ...r, value: r.xp })); }
  else throw new HttpError(404, 'No such leaderboard.');
  return rows.filter((r) => r.id === uid || D.settingsOf(r).showOnBoards).slice(0, 100).map(pub);
});

// ---- Quizzes ----
function cleanQuiz(b: any) {
  const status = b.status === 'published' ? 'published' : 'draft', strict = status === 'published';
  const title = str(b.title, 80) || (strict ? '' : 'Untitled quiz'); if (!title) throw new HttpError(400, 'Give your quiz a title.');
  if (!Array.isArray(b.questions)) throw new HttpError(400, 'Questions are missing.');
  const questions: Question[] = b.questions.map((q: any, i: number) => {
    const type = q.type === 'truefalse' ? 'truefalse' : 'choice', text = str(q.text, 300);
    const options = type === 'truefalse' ? ['True', 'False'] : [0, 1, 2, 3].map((k) => str(q.options?.[k], 120)), correct = Number(q.correct);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) throw new HttpError(400, `Question ${i + 1} needs a correct answer.`);
    if (strict && !text && !q.image) throw new HttpError(400, `Question ${i + 1} is empty.`);
    if (strict && options.some((o) => !o)) throw new HttpError(400, `Question ${i + 1} needs four answers.`);
    if (strict && new Set(options.map((o) => o.toLowerCase())).size < options.length) throw new HttpError(400, `Question ${i + 1} has two answers that are the same.`);
    const image = typeof q.image === 'string' && /^\/uploads\/[\w-]+\.\w+$/.test(q.image) ? q.image : undefined;
    return { id: str(q.id, 40) || randomUUID(), type, text, image, options, correct, time: Math.min(120, Math.max(5, Math.round(Number(q.time)) || 20)) };
  });
  if (strict && questions.length < 1) throw new HttpError(400, 'Add at least one question before publishing.');
  return {
    title, description: str(b.description, 400), category: CATEGORIES.includes(b.category) ? b.category : 'General knowledge', difficulty: DIFFICULTIES.includes(b.difficulty) ? b.difficulty : 'medium',
    visibility: b.visibility === 'private' ? 'private' : 'public', status, questions,
  };
}
const ownQuiz = (id: string, uid: string) => { const q = D.quizById(id); if (!q || q.owner.id !== uid) throw new HttpError(404, 'Quiz not found.'); return q; };
const PUB = "q.status = 'published' AND q.visibility = 'public'";
on('GET', '/quizzes', false, ({ query }) => {
  const where = [PUB], p: any[] = [], q = str(query.get('q'), 60), cat = query.get('category'), dif = query.get('difficulty');
  if (q) { const l = '%' + q.replace(/[%_\\]/g, (m) => '\\' + m) + '%'; where.push("(q.title LIKE ? ESCAPE '\\' OR q.description LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')"); p.push(l, l, l); }
  if (cat) { where.push('q.category = ?'); p.push(cat); } if (dif) { where.push('q.difficulty = ?'); p.push(dif); }
  const order = ({ new: 'q.created DESC', plays: 'q.plays DESC, q.created DESC', trending: '(SELECT COUNT(*) FROM plays p WHERE p.quiz_id = q.id AND p.at > ' + (Date.now() - 7 * 864e5) + ') DESC, q.plays DESC, q.created DESC' } as any)[query.get('sort') ?? 'trending'] ?? 'q.created DESC';
  return D.quizRows(`WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 60`, ...p);
});
on('GET', '/creators', false, () => all(`SELECT u.*, COUNT(q.id) AS quizzes, SUM(q.plays) AS plays FROM quizzes q JOIN users u ON u.id = q.owner WHERE ${PUB} GROUP BY u.id ORDER BY plays DESC, quizzes DESC LIMIT 8`).map((r) => ({ ...D.toPublic(r), quizzes: r.quizzes, plays: r.plays })));
on('GET', '/recent', true, ({ uid }) => all('SELECT mode, quiz_id, quiz_title, label, rank, players, at FROM history WHERE user_id = ? ORDER BY at DESC LIMIT 6', uid));
on('GET', '/my-quizzes', true, ({ uid }) => D.quizRows('WHERE q.owner = ? ORDER BY q.updated DESC', uid));
on('GET', '/quizzes/:id', false, ({ uid, params }) => {
  const q = D.quizById(params[0]); if (!q || (q.owner.id !== uid && !D.canPlay(q, uid ?? ''))) throw new HttpError(404, 'This quiz does not exist or is private.');
  // Only the owner gets the answers; everyone else sees the questions as a preview.
  return q.owner.id === uid ? q : { ...q, questions: q.questions.map((x) => ({ ...x, correct: -1, options: [] })) };
});
on('POST', '/quizzes', true, ({ uid, body }) => {
  limit('quiz:' + uid, 60, 36e5); const q = cleanQuiz(body), id = randomUUID(), now = Date.now();
  run('INSERT INTO quizzes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', id, uid, q.title, q.description, q.category, q.difficulty, q.visibility, q.status, JSON.stringify(q.questions), q.questions.length, 0, now, now);
  return { quiz: D.quizById(id), unlocked: P.checkAchievements(uid!) };
});
on('PUT', '/quizzes/:id', true, ({ uid, body, params }) => {
  ownQuiz(params[0], uid!); const q = cleanQuiz(body);
  run('UPDATE quizzes SET title=?, description=?, category=?, difficulty=?, visibility=?, status=?, questions=?, count=?, updated=? WHERE id=?', q.title, q.description, q.category, q.difficulty, q.visibility, q.status, JSON.stringify(q.questions), q.questions.length, Date.now(), params[0]);
  return { quiz: D.quizById(params[0]), unlocked: P.checkAchievements(uid!) };
});
on('DELETE', '/quizzes/:id', true, ({ uid, params }) => { ownQuiz(params[0], uid!); run('DELETE FROM quizzes WHERE id = ?', params[0]); return { ok: true }; });
on('GET', '/config', false, () => ({ ai: aiConfigured() }));
on('POST', '/ai/questions', true, async ({ uid, body }) => {
  if (!aiConfigured()) throw new HttpError(503, 'The AI generator is not set up on this server.');
  limit('ai:' + uid, 10, 36e5); const topic = str(body.topic, 200); if (!topic) throw new HttpError(400, 'Type a topic first.');
  return generateQuestions(topic, Math.min(15, Math.max(1, Number(body.count) || 5)), DIFFICULTIES.includes(body.difficulty) ? body.difficulty : 'medium');
});

// ---- Uploads: raw image bytes, checked by signature ----
const KINDS: [string, (b: Buffer) => boolean][] = [
  ['png', (b) => b.readUInt32BE(0) === 0x89504e47], ['jpg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'], ['gif', (b) => b.toString('latin1', 0, 4) === 'GIF8'],
];
on('POST', '/upload', true, ({ uid, body }) => {
  limit('up:' + uid, 60, 36e5); const b = body as Buffer; if (!Buffer.isBuffer(b) || b.length < 16) throw new HttpError(400, 'Choose an image file.');
  const kind = KINDS.find(([, f]) => f(b)); if (!kind) throw new HttpError(400, 'Use a PNG, JPG, WebP or GIF image.');
  const name = `${randomUUID()}.${kind[0]}`; writeFileSync(path.join(D.UPLOADS, name), b); return { url: '/uploads/' + name };
});

export const readToken = (req: IncomingMessage) => /(?:^|;\s*)qv=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
/** Cross-site pages must not be able to act as the signed-in player. */
/** Behind a host's proxy every socket has the proxy's address, so TRUST_PROXY=1 reads the visitor's from its headers. Leave it unset otherwise: visitors could fake them. */
const clientIp = (req: IncomingMessage) => {
  const h = req.headers, real = process.env.TRUST_PROXY ? String(h['cf-connecting-ip'] ?? String(h['x-forwarded-for'] ?? '').split(',')[0]).trim().slice(0, 64) : '';
  return real || (req.socket.remoteAddress ?? '');
};
export const sameOrigin = (req: IncomingMessage) => { const o = req.headers.origin; if (!o) return true; try { return new URL(o).host === req.headers.host; } catch { return false; } };

export async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL) {
  const send = (status: number, data: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); };
  try {
    if (req.method !== 'GET' && !sameOrigin(req)) throw new HttpError(403, 'Request blocked.');
    const chunks: Buffer[] = []; let size = 0;
    for await (const c of req) { size += (c as Buffer).length; if (size > 4e6) throw new HttpError(413, 'That file is too big. The limit is 4 MB.'); chunks.push(c as Buffer); }
    const raw = Buffer.concat(chunks); let body: any = {};
    if (url.pathname === '/api/upload') body = raw;
    else if (raw.length) { try { body = JSON.parse(raw.toString()); } catch { throw new HttpError(400, 'Bad request.'); } if (!body || typeof body !== 'object') body = {}; }
    const token = readToken(req), uid = D.sessionUser(token); let known = false;
    for (const [m, re, auth, h] of routes) {
      const hit = re.exec(url.pathname); if (!hit) continue; known = true; if (m !== req.method) continue;
      if (auth && !uid) throw new HttpError(401, 'Please sign in first.');
      return send(200, await h({ uid, body, query: url.searchParams, params: hit.slice(1).map(decodeURIComponent), token, ip: clientIp(req), res }));
    }
    throw new HttpError(known ? 405 : 404, 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { error: e.message });
    console.error(e); send(500, { error: 'Something went wrong on the server. Try again.' });
  }
}
