import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Camera, UserPlus } from 'lucide-react';
import { MODE, PETS, RARITY_COLOR } from '../../shared/catalog.ts';
import type { Me, PublicUser } from '../../shared/types.ts';
import { api, fail, setMe, toast, useStore } from '../lib/store.ts';
import { useT } from '../lib/i18n.ts';
import { CharacterStage, PetPic } from '../three/stage.tsx';
import { ago, Empty, ErrorBox, Face, Grid, ordinal, QuizCard, Section, Spinner, uploadImage, useApi, XpBar } from '../ui/kit.tsx';
import { Badges } from './Progress.tsx';

type Friend = PublicUser & { online: boolean };
function FriendButton({ id, relation, onChange }: { id: string; relation: string | null; onChange: (r: string | null) => void }) {
  const me = useStore((s) => s.me), run = async (m: 'POST' | 'DELETE') => { try { const r = await api<{ relation: string | null }>(m, `/friends/${id}`); onChange(r.relation); if (r.relation === 'friends') toast('You are now friends!', 'good'); else if (r.relation === 'sent') toast('Friend request sent.', 'good'); } catch (e) { fail(e); } };
  if (!me) return <Link to="/auth" className="btn btn-sm">Log in to add</Link>;
  return relation === 'friends' ? <button className="btn btn-plain btn-sm" onClick={() => run('DELETE')}>Remove friend</button> : relation === 'sent' ? <button className="btn btn-plain btn-sm" onClick={() => run('DELETE')}>Cancel request</button> : <button className="btn btn-sm" onClick={() => run('POST')}><UserPlus size={17} aria-hidden />{relation === 'received' ? 'Accept' : 'Add friend'}</button>;
}

export function Friends() {
  const t = useT(), ping = useStore((s) => s.friendPing), { data, error, reload } = useApi<{ friends: Friend[]; incoming: Friend[]; outgoing: Friend[] }>('/friends'), [q, setQ] = useState(''), [found, setFound] = useState<PublicUser[] | null>(null);
  useEffect(() => { if (ping) reload(); }, [ping]); useEffect(() => { const i = setInterval(reload, 20000); return () => clearInterval(i); }, [reload]); // eslint-disable-line
  useEffect(() => { if (q.length < 2) { setFound(null); return; } const x = setTimeout(() => api<PublicUser[]>('GET', `/search-users?q=${encodeURIComponent(q)}`).then(setFound).catch(fail), 250); return () => clearTimeout(x); }, [q]);
  const rel = (id: string) => (data?.friends.some((f) => f.id === id) ? 'friends' : data?.incoming.some((f) => f.id === id) ? 'received' : data?.outgoing.some((f) => f.id === id) ? 'sent' : null);
  const row = (u: PublicUser & { online?: boolean }) => <li key={u.id} className="card flex items-center gap-3 p-3"><span className="relative"><Face user={u} size={52} />{u.online !== undefined && <span className={`absolute right-0 bottom-0 size-4 rounded-full border-2 border-card ${u.online ? 'bg-emerald-500' : 'bg-[#9a93b5]'}`} />}</span><Link to={`/profile/${u.username}`} className="min-w-0 grow"><span className="block truncate font-display text-lg">{u.username}</span><span className="text-sm text-sub">{u.online === undefined ? `Level ${u.level}` : u.online ? 'Online' : 'Offline'}</span></Link><FriendButton id={u.id} relation={rel(u.id)} onChange={reload} /></li>;
  if (error && !data) return <ErrorBox text={error} retry={reload} />; if (!data) return <Spinner />;
  const list = (items: any[]) => <ul className="grid gap-3 md:grid-cols-2">{items.map(row)}</ul>;
  return <><h1 className="text-4xl text-pageink">{t('Friends')}</h1><input type="search" className="field mt-5 bg-card" placeholder="Find players by username" aria-label="Find players by username" value={q} onChange={(e) => setQ(e.target.value)} />
    {found && <div className="mt-3">{found.length ? list(found) : <p className="text-pageink">No player starts with “{q}”.</p>}</div>}
    {data.incoming.length > 0 && <Section title="Friend requests">{list(data.incoming)}</Section>}
    <Section title="Your friends">{data.friends.length ? list([...data.friends].sort((a, b) => Number(b.online) - Number(a.online))) : <Empty title="No friends added yet" text="Search for a username above. Playing with friends earns bonus XP." />}</Section>
    {data.outgoing.length > 0 && <Section title="Waiting for an answer">{list(data.outgoing)}</Section>}</>;
}

export function ProfilePage() {
  const { name } = useParams(), { data, error, reload, setData } = useApi<any>(`/users/${name}`), me = useStore((s) => s.me), [bio, setBio] = useState<string | null>(null), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false);
  if (error) return <ErrorBox text={error} retry={reload} />; if (!data) return <Spinner />; const u: PublicUser = data.user;
  const save = async (p: object) => { setBusy(true); try { setMe(await api<Me>('PATCH', '/me', p)); reload(); setBio(null); } catch (e) { fail(e); } setBusy(false); };
  const pic = async (f?: File) => { if (!f) return; setBusy(true); try { await save({ picture: await uploadImage(f, 400) }); } catch (e) { fail(e); } setBusy(false); };
  const stats = [['Level', u.level], ['XP', u.xp.toLocaleString()], ['Games', u.games], ['Wins', u.wins]];
  return <><section className="grad overflow-hidden rounded-[2rem]"><div className="grid items-center md:grid-cols-[18rem_1fr]"><CharacterStage avatar={u.avatar} anim="idle" className="h-64" /><div className="p-5 pt-0 md:p-7 md:pl-0"><div className="flex flex-wrap items-center gap-4">{(u.picture || data.self) && <div className="relative"><Face user={u} size={76} />{data.self && <button aria-label="Change profile picture" disabled={busy} onClick={() => file.current?.click()} className="absolute -right-1 -bottom-1 grid size-9 place-items-center rounded-full bg-white text-[#231a47]"><Camera size={18} /></button>}<input ref={file} hidden type="file" accept="image/*" onChange={(e) => { void pic(e.target.files?.[0]); e.target.value = ''; }} /></div>}<div className="min-w-0"><h1 className="text-4xl break-words">{u.username}</h1>{u.guest && <p>Guest player</p>}</div></div>
      {bio !== null ? <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save({ bio }); }}><input className="field" aria-label="About you" maxLength={160} value={bio} autoFocus onChange={(e) => setBio(e.target.value)} /><button className="btn btn-sun">Save</button></form> : <p className="mt-3 max-w-xl break-words">{u.bio || (data.self ? 'Tell people about yourself.' : '')}</p>}
      <div className="mt-3 max-w-md"><XpBar user={u} /></div><div className="mt-4 flex flex-wrap gap-2">{data.self ? <>{bio === null && <button className="btn btn-plain btn-sm" onClick={() => setBio(u.bio)}>Edit bio</button>}<Link to="/customize" className="btn btn-sun btn-sm">Change character</Link>{u.picture && <button className="btn btn-plain btn-sm" onClick={() => save({ picture: null })}>Remove picture</button>}{me?.guest && <Link to="/auth" className="btn btn-sky btn-sm">Save my progress</Link>}</> : !data.system && <FriendButton id={u.id} relation={data.relation} onChange={(r) => setData({ ...data, relation: r })} />}</div></div></div>
    <dl className="grid grid-cols-4 bg-[#1b0f4a]/40 text-center">{stats.map(([k, v]) => <div key={k} className="p-3"><dt className="text-sm">{k}</dt><dd className="font-display text-2xl">{v}</dd></div>)}</dl></section>
    {data.hidden ? <div className="mt-6"><Empty title="This profile is for friends only" text="Add this player as a friend to see their games and pets." /></div> : <>
      <Section title="Game history">{data.history.length ? <div className="card overflow-x-auto"><table className="w-full min-w-xl text-left"><thead><tr className="text-sm text-sub"><th className="p-3 pl-5">Game</th><th className="p-3">Quiz</th><th className="p-3">Place</th><th className="p-3">Result</th><th className="p-3">Right</th><th className="p-3 pr-5">When</th></tr></thead><tbody>{data.history.map((h: any, i: number) => <tr key={i} className="border-t border-line"><td className="p-3 pl-5 font-display">{MODE[h.mode as 'race'].name}</td><td className="p-3">{h.quiz_title}</td><td className="p-3">{h.players > 1 ? `${ordinal(h.rank)} of ${h.players}` : 'Practice'}</td><td className="p-3">{h.label}</td><td className="p-3 tabular-nums">{h.correct}/{h.total}</td><td className="p-3 pr-5 text-sub">{ago(h.at)}</td></tr>)}</tbody></table></div> : <Empty title="No games yet" text="Finished games are listed here." />}</Section>
      <Section title={`Pets, ${Object.keys(data.pets).length} of ${PETS.length}`}><div className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">{PETS.map((p) => { const n = data.pets[p.id]; return <div key={p.id} className="card p-2 text-center"><PetPic id={p.id} className={`mx-auto size-16 ${n ? '' : 'opacity-25 brightness-0 dark:invert'}`} /><span className="block truncate text-sm" style={n ? { color: undefined } : {}}>{n ? p.name : 'Not found'}</span>{n && <span className="inline-block rounded-full px-2 text-xs text-white" style={{ background: RARITY_COLOR[p.rarity] }}>×{n}</span>}</div>; })}</div></Section>
      {!data.system && <Section title="Achievements"><Badges got={new Set(data.achievements.map((a: any) => a.key))} /></Section>}
      {data.quizzes.length > 0 && <Section title="Quizzes"><Grid>{data.quizzes.map((q: any) => <QuizCard key={q.id} q={q} />)}</Grid></Section>}</>}</>;
}
