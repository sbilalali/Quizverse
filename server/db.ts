import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import path from 'node:path';
import { ITEMS, isFree, randomLook } from '../shared/catalog.ts';
import { DEFAULT_SETTINGS, levelOf, type Avatar, type Car, type Me, type PublicUser, type Question, type Quiz, type QuizMeta, type Settings } from '../shared/types.ts';

export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'data');
export const UPLOADS = path.join(DATA_DIR, 'uploads');
mkdirSync(UPLOADS, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'quizverse.db'));
db.exec(`
PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT, guest INTEGER NOT NULL DEFAULT 0, system INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 200, wins INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0,
  avatar TEXT NOT NULL, car TEXT NOT NULL, picture TEXT, bio TEXT NOT NULL DEFAULT '', settings TEXT NOT NULL,
  streak INTEGER NOT NULL DEFAULT 0, last_daily TEXT, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, accepted INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, PRIMARY KEY (a, b));
CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, difficulty TEXT NOT NULL,
  visibility TEXT NOT NULL, status TEXT NOT NULL, questions TEXT NOT NULL, count INTEGER NOT NULL, plays INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS plays (quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS owned (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL, PRIMARY KEY (user_id, item));
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, mode TEXT NOT NULL, quiz_id TEXT, quiz_title TEXT NOT NULL, label TEXT NOT NULL,
  rank INTEGER NOT NULL, players INTEGER NOT NULL, won INTEGER NOT NULL, correct INTEGER NOT NULL, total INTEGER NOT NULL, xp INTEGER NOT NULL, coins INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS history_user ON history(user_id, at);
CREATE TABLE IF NOT EXISTS xp_log (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, amount INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS xp_at ON xp_log(at);
CREATE TABLE IF NOT EXISTS achievements (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, key));
CREATE TABLE IF NOT EXISTS challenges (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, key TEXT NOT NULL, progress INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day, key));
CREATE TABLE IF NOT EXISTS pets (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, pet TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (user_id, pet));
`);

type Row = Record<string, any>;
const cache = new Map<string, ReturnType<typeof db.prepare>>();
const prep = (sql: string) => { let s = cache.get(sql); if (!s) cache.set(sql, (s = db.prepare(sql))); return s; };
export const get = (sql: string, ...p: any[]) => prep(sql).get(...p) as Row | undefined;
export const all = (sql: string, ...p: any[]) => prep(sql).all(...p) as Row[];
export const run = (sql: string, ...p: any[]) => prep(sql).run(...p);
export function tx<T>(fn: () => T): T { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }

export class HttpError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }
export const today = () => new Date().toISOString().slice(0, 10);

// ---- Accounts ----
const hash = (pw: string) => { const salt = randomBytes(16); return salt.toString('hex') + ':' + scryptSync(pw, salt, 64).toString('hex'); };
export const checkPw = (pw: string, stored: string) => { const [s, h] = stored.split(':'); return timingSafeEqual(scryptSync(pw, Buffer.from(s, 'hex'), 64), Buffer.from(h, 'hex')); };
const DUMMY = hash(randomUUID());
const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');

export function validName(name: unknown): string {
  const n = String(name ?? '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) throw new HttpError(400, 'Usernames are 3 to 16 letters, numbers or underscores.');
  return n;
}
const validPw = (pw: unknown) => { if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new HttpError(400, 'Use a password with at least 8 characters.'); return pw; };
const assertFree = (name: string, except = '') => { if (get('SELECT 1 FROM users WHERE username = ? AND id != ?', name, except)) throw new HttpError(409, 'That username is taken. Try another one.'); };

export function createUser(name: unknown, pw: unknown | null, opts: { system?: boolean } = {}): string {
  const n = validName(name), pass = pw === null ? null : hash(validPw(pw)); assertFree(n);
  const id = randomUUID(), first = randomLook();
  run('INSERT INTO users (id, username, pass, guest, system, avatar, car, settings, created) VALUES (?,?,?,?,?,?,?,?,?)', id, n, pass, pw === null && !opts.system ? 1 : 0, opts.system ? 1 : 0,
    JSON.stringify(first.avatar), JSON.stringify(first.car), JSON.stringify(DEFAULT_SETTINGS), Date.now());
  return id;
}
/** Turns a guest into a full account and keeps their progress. */
export function upgradeGuest(id: string, name: unknown, pw: unknown) {
  const n = validName(name), p = hash(validPw(pw)); assertFree(n, id);
  run('UPDATE users SET username = ?, pass = ?, guest = 0 WHERE id = ?', n, p, id);
}
export function login(name: unknown, pw: unknown): string {
  const u = get('SELECT id, pass FROM users WHERE username = ?', String(name ?? '').trim());
  const ok = checkPw(String(pw ?? ''), u?.pass ?? DUMMY);
  if (!u?.pass || !ok) throw new HttpError(401, 'That username and password do not match.');
  return u.id;
}
export const setPw = (id: string, pw: unknown) => { run('UPDATE users SET pass = ? WHERE id = ?', hash(validPw(pw)), id); };
export function newSession(userId: string) {
  const t = randomBytes(32).toString('base64url');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());
  run('INSERT INTO sessions VALUES (?,?,?)', tokenHash(t), userId, Date.now() + 30 * 864e5);
  return t;
}
export const sessionUser = (t: string | undefined) => (t ? (get('SELECT user_id FROM sessions WHERE token = ? AND expires > ?', tokenHash(t), Date.now())?.user_id as string | undefined) : undefined);
export const endSession = (t: string) => { run('DELETE FROM sessions WHERE token = ?', tokenHash(t)); };
export const endOtherSessions = (id: string, keep: string) => { run('DELETE FROM sessions WHERE user_id = ? AND token != ?', id, tokenHash(keep)); };

export const userRow = (id: string) => get('SELECT * FROM users WHERE id = ?', id);
export const toPublic = (r: Row): PublicUser => ({
  id: r.id, username: r.username, guest: !!r.guest, xp: r.xp, level: levelOf(r.xp), wins: r.wins, games: r.games,
  avatar: JSON.parse(r.avatar) as Avatar, car: JSON.parse(r.car) as Car, picture: r.picture, bio: r.bio,
});
export const settingsOf = (r: Row): Settings => ({ ...DEFAULT_SETTINGS, ...JSON.parse(r.settings) });
export const ownedItems = (id: string) => all('SELECT item FROM owned WHERE user_id = ?', id).map((r) => r.item as string);
export function me(id: string): Me {
  const r = userRow(id); if (!r) throw new HttpError(401, 'Please sign in.');
  return { ...toPublic(r), coins: r.coins, owned: ownedItems(id), settings: settingsOf(r), streak: r.streak, dailyReady: r.last_daily !== today() };
}

const HEX = /^#[0-9a-f]{6}$/i;
function checkLook<T extends object>(id: string, base: T, input: any, kinds: string[]): T {
  const have = new Set(ownedItems(id)), out: any = { ...base };
  for (const k of Object.keys(base)) {
    const v = input?.[k]; if (v === undefined) continue;
    if (kinds.includes(k)) {
      const item = `${k}:${v}`; if (!ITEMS.some((i) => i.id === item)) throw new HttpError(400, `Unknown ${k}.`);
      if (!isFree(item) && !have.has(item)) throw new HttpError(403, 'Unlock that item in the shop first.');
    } else if (!HEX.test(String(v))) throw new HttpError(400, 'Colours must look like #6d3bf5.');
    out[k] = String(v);
  }
  return out;
}
export const saveAvatar = (id: string, a: unknown) => { run('UPDATE users SET avatar = ? WHERE id = ?', JSON.stringify(checkLook(id, toPublic(userRow(id)!).avatar, a, ['species', 'hair', 'face', 'outfit', 'hat', 'acc'])), id); };
export const saveCar = (id: string, c: unknown) => { run('UPDATE users SET car = ? WHERE id = ?', JSON.stringify(checkLook(id, toPublic(userRow(id)!).car, c, ['model', 'wheels', 'sticker', 'skin'])), id); };

// ---- Friends ----
export const areFriends = (a: string, b: string) => !!get('SELECT 1 FROM friends WHERE accepted = 1 AND ((a = ? AND b = ?) OR (a = ? AND b = ?))', a, b, b, a);
export const friendIds = (id: string) => all('SELECT CASE WHEN a = ? THEN b ELSE a END AS f FROM friends WHERE accepted = 1 AND (a = ? OR b = ?)', id, id, id).map((r) => r.f as string);

// ---- Quizzes ----
const Q_SELECT = 'SELECT q.*, u.username FROM quizzes q JOIN users u ON u.id = q.owner';
export const quizMeta = (r: Row): QuizMeta => ({
  id: r.id, title: r.title, description: r.description, category: r.category, difficulty: r.difficulty, visibility: r.visibility, status: r.status, plays: r.plays,
  questionCount: r.count, owner: { id: r.owner, username: r.username }, created: r.created, updated: r.updated,
});
export const quizRows = (where: string, ...p: any[]) => all(`${Q_SELECT} ${where}`, ...p).map(quizMeta);
export function quizById(id: string): Quiz | null { const r = get(`${Q_SELECT} WHERE q.id = ?`, id); return r ? { ...quizMeta(r), questions: JSON.parse(r.questions) as Question[] } : null; }
export const canPlay = (q: QuizMeta, uid: string) => q.status === 'published' && (q.visibility === 'public' || q.owner.id === uid);
/** Official starter questions, used for "random questions" games. */
export const randomQuestions = (): Question[] => all("SELECT questions FROM quizzes q JOIN users u ON u.id = q.owner WHERE u.system = 1").flatMap((r) => JSON.parse(r.questions) as Question[]);
/** Every published public question in one subject. */
export const subjectQuestions = (category: string): Question[] => all("SELECT questions FROM quizzes WHERE category = ? AND status = 'published' AND visibility = 'public' ORDER BY plays DESC LIMIT 100", category).flatMap((r) => JSON.parse(r.questions) as Question[]);
