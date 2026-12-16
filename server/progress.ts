import { ACHIEVEMENTS, CHALLENGES, DAILY_COINS } from '../shared/catalog.ts';
import { levelOf, type Mode, type ResultRow } from '../shared/types.ts';
import { all, areFriends, get, HttpError, run, today, tx, userRow } from './db.ts';

const addXp = (id: string, xp: number, coins: number) => {
  run('UPDATE users SET xp = xp + ?, coins = coins + ? WHERE id = ?', xp, coins, id);
  if (xp) run('INSERT INTO xp_log VALUES (?,?,?)', id, xp, Date.now());
};

/** Three challenges a day, the same for everyone. */
export function todaysChallenges(day = today()) {
  const n = Math.floor(Date.parse(day) / 864e5), out: typeof CHALLENGES = [];
  for (let i = 0; out.length < 3; i++) { const c = CHALLENGES[(n * 3 + i) % CHALLENGES.length]; if (!out.some((o) => o.stat === c.stat)) out.push(c); }
  return out;
}
export const challengeState = (id: string) => {
  const rows = new Map(all('SELECT * FROM challenges WHERE user_id = ? AND day = ?', id, today()).map((r) => [r.key, r]));
  return todaysChallenges().map((c) => ({ ...c, progress: Math.min(c.goal, rows.get(c.key)?.progress ?? 0), claimed: !!rows.get(c.key)?.claimed }));
};
function bump(id: string, stats: Record<string, number>) {
  for (const c of todaysChallenges()) {
    const n = stats[c.stat] ?? 0; if (n <= 0) continue;
    run('INSERT INTO challenges (user_id, day, key, progress) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET progress = progress + excluded.progress', id, today(), c.key, n);
  }
}
export function claimChallenge(id: string, key: string) {
  return tx(() => {
    const c = challengeState(id).find((x) => x.key === key);
    if (!c || c.progress < c.goal) throw new HttpError(400, 'Finish the challenge first.');
    if (c.claimed) throw new HttpError(400, 'You already claimed this one.');
    run('UPDATE challenges SET claimed = 1 WHERE user_id = ? AND day = ? AND key = ?', id, today(), key);
    addXp(id, c.xp, c.coins); checkAchievements(id); return { xp: c.xp, coins: c.coins };
  });
}
export function claimDaily(id: string) {
  return tx(() => {
    const u = userRow(id)!; if (u.last_daily === today()) throw new HttpError(400, 'Come back tomorrow for the next reward.');
    const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10), streak = u.last_daily === yesterday ? u.streak + 1 : 1;
    const coins = DAILY_COINS[(streak - 1) % 7];
    run('UPDATE users SET last_daily = ?, streak = ? WHERE id = ?', today(), streak, id); addXp(id, 20, coins); checkAchievements(id);
    return { coins, xp: 20, streak };
  });
}

export function checkAchievements(id: string, extra: string[] = []): string[] {
  const u = userRow(id)!, have = new Set(all('SELECT key FROM achievements WHERE user_id = ?', id).map((r) => r.key));
  const n = (sql: string) => Number(get(sql, id)?.n ?? 0), level = levelOf(u.xp);
  const ok: Record<string, boolean> = {
    first_game: u.games >= 1, first_win: u.wins >= 1, ten_wins: u.wins >= 10, level5: level >= 5, level10: level >= 10,
    racer: n("SELECT COUNT(*) n FROM history WHERE user_id = ? AND mode = 'race' AND won = 1") > 0,
    hundred: n('SELECT SUM(correct) n FROM history WHERE user_id = ?') >= 100,
    perfect: n('SELECT COUNT(*) n FROM history WHERE user_id = ? AND total >= 5 AND correct = total') > 0,
    creator: n("SELECT COUNT(*) n FROM quizzes WHERE owner = ? AND status = 'published' AND visibility = 'public'") > 0,
    all_modes: n('SELECT COUNT(DISTINCT mode) n FROM history WHERE user_id = ?') >= 8,
    pets8: n('SELECT COUNT(*) n FROM pets WHERE user_id = ?') >= 8,
  };
  for (const k of extra) ok[k] = true;
  const fresh = ACHIEVEMENTS.filter((a) => ok[a.key] && !have.has(a.key));
  for (const a of fresh) { run('INSERT INTO achievements VALUES (?,?,?)', id, a.key, Date.now()); run('UPDATE users SET coins = coins + ? WHERE id = ?', a.coins, id); }
  return fresh.map((a) => a.name);
}

export interface Finish { id: string; rank: number; label: string; correct: number; total: number; active: boolean; pets?: Record<string, number>; bonusCoins?: number }
/** Saves a finished game. Solo practice pays half and never counts as a win. */
export function recordGame(mode: Mode, quiz: { id: string | null; title: string }, rows: Finish[], practice: boolean): Map<string, Pick<ResultRow, 'xp' | 'coins' | 'friendBonus' | 'unlocked'>> {
  const out = new Map<string, Pick<ResultRow, 'xp' | 'coins' | 'friendBonus' | 'unlocked'>>();
  tx(() => {
    for (const r of rows) {
      if (!userRow(r.id)) continue;
      if (!r.active) { out.set(r.id, { xp: 0, coins: 0, friendBonus: false, unlocked: [] }); continue; }
      const won = !practice && r.rank === 1 && rows.length > 1, friend = rows.some((o) => o.id !== r.id && o.active && areFriends(r.id, o.id));
      let xp = 20 + Math.min(40, r.correct) * 6 + (won ? 60 : !practice && r.rank <= 3 ? 25 : 0) + (mode === 'race' ? 25 : 0) + (friend ? 20 : 0);
      let coins = 10 + Math.min(40, r.correct) * 3 + (won ? 40 : 0) + (r.bonusCoins ?? 0);
      if (practice) { xp = Math.round(xp / 2); coins = Math.round(coins / 2); }
      run('INSERT INTO history (user_id, mode, quiz_id, quiz_title, label, rank, players, won, correct, total, xp, coins, at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        r.id, mode, quiz.id, quiz.title, r.label, r.rank, rows.length, won ? 1 : 0, r.correct, r.total, xp, coins, Date.now());
      run('UPDATE users SET games = games + 1, wins = wins + ? WHERE id = ?', won ? 1 : 0, r.id);
      addXp(r.id, xp, coins);
      for (const [pet, n] of Object.entries(r.pets ?? {})) run('INSERT INTO pets VALUES (?,?,?) ON CONFLICT DO UPDATE SET count = count + excluded.count', r.id, pet, n);
      bump(r.id, { games: 1, correct: r.correct, race: mode === 'race' ? 1 : 0, win: won ? 1 : 0, strategy: mode === 'tower' || mode === 'gold' ? 1 : 0, pets: mode === 'pets' ? 1 : 0 });
      out.set(r.id, { xp, coins, friendBonus: friend, unlocked: checkAchievements(r.id, friend ? ['social'] : []) });
    }
    if (quiz.id && get('SELECT 1 FROM quizzes WHERE id = ?', quiz.id)) { run('UPDATE quizzes SET plays = plays + 1 WHERE id = ?', quiz.id); run('INSERT INTO plays VALUES (?,?)', quiz.id, Date.now()); }
  });
  return out;
}
