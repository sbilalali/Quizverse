import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Pencil, Play, Search, Users } from 'lucide-react';
import { MODES, type ModeInfo } from '../../shared/catalog.ts';
import { CATEGORIES, DIFFICULTIES, SUBJECTS, subjectOf, type Category, type Mode, type Quiz, type QuizMeta } from '../../shared/types.ts';
import { createRoom, useStore } from '../lib/store.ts';
import { useT } from '../lib/i18n.ts';
import { ModeArt } from '../three/stage.tsx';
import { Empty, ErrorBox, Face, Grid, Modal, QuizCard, Section, Skeletons, Spinner, SUBJECT_LOOK, useApi } from '../ui/kit.tsx';
import { PinForm } from './Home.tsx';

const hostUrl = (m: Mode, quiz?: string | null) => `/host?mode=${m}${quiz ? `&quiz=${encodeURIComponent(quiz)}` : ''}`;
export function ModeCard({ m, big = false, quiz }: { m: ModeInfo; big?: boolean; quiz?: string | null }) {
  return <Link to={hostUrl(m.id, quiz)} className={`group relative flex flex-col overflow-hidden rounded-[1.75rem] text-white transition-transform hover:-translate-y-1 ${big ? 'sm:col-span-2 lg:col-span-2 lg:row-span-1' : ''}`} style={{ background: `linear-gradient(150deg, ${shadeHex(m.color[0])}, ${shadeHex(m.color[1])})` }}>
    <ModeArt mode={m.id} className={`w-full transition-transform duration-300 group-hover:scale-105 ${big ? 'h-52' : 'h-40'} mt-3`} /><div className="grow bg-[#1b0f4a]/45 p-4"><h3 className="text-xl">{m.name}</h3><p className="mt-1 text-sm leading-snug">{m.blurb}</p><p className="mt-2 flex items-center gap-1.5 text-sm"><Users size={15} aria-hidden />{m.min}–{m.max} players</p></div>
  </Link>;
}
/** Darkens a mode colour enough for white text. */
const shadeHex = (h: string) => `color-mix(in oklab, ${h} 82%, #1b0f4a)`;

export function PlayPage() {
  const t = useT();
  return <><div className="grid items-center gap-5 lg:grid-cols-[1fr_26rem]"><div><h1 className="text-4xl text-pageink">{t('Game modes')}</h1><p className="mt-2 max-w-xl text-[var(--pagesub)]">Pick a game to open a room, then share the PIN. You can also start alone to practise.</p></div><div className="card p-4"><PinForm /></div></div>
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{MODES.map((m) => <ModeCard key={m.id} m={m} />)}</div></>;
}

/** Opens a room with the chosen mode and quiz, then moves into it. */
export function HostGame() {
  const [p] = useSearchParams(), nav = useNavigate(), online = useStore((s) => s.online), sent = useRef(false), [bad, setBad] = useState(false);
  const go = () => { sent.current = true; setBad(false); void createRoom({ mode: p.get('mode') ?? 'race', quizId: p.get('quiz') || null }).then((pin) => (pin ? nav(`/room/${pin}`, { replace: true }) : setBad(true))); };
  useEffect(() => { if (online && !sent.current) go(); }, [online]); // eslint-disable-line
  return bad ? <ErrorBox text="The room could not be opened. The quiz may be private or deleted." retry={go} /> : <Spinner text="Opening your room" />;
}

export function Explore() {
  const [p, setP] = useSearchParams(), cat = p.get('category') as Category | null, dif = p.get('difficulty'), q = p.get('q') ?? '', sort = p.get('sort') ?? 'trending', [text, setText] = useState(q), [pick, setPick] = useState<string | null>(null);
  const set = (k: string, v: string | null) => setP((o) => { const n = new URLSearchParams(o); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: k === 'q' });
  useEffect(() => { const t = setTimeout(() => { if (text !== q) set('q', text || null); }, 300); return () => clearTimeout(t); }, [text]); // eslint-disable-line
  const list = useApi<QuizMeta[]>(`/quizzes?${new URLSearchParams({ q, sort, ...(cat ? { category: cat } : {}), ...(dif ? { difficulty: dif } : {}) })}`), makers = useApi<any[]>('/creators'), look = cat ? SUBJECT_LOOK[cat] : null, plain = !cat && !q && !dif;
  return <>
    {cat && look ? <div className="relative overflow-hidden rounded-[2rem] p-6 text-white sm:p-9" style={{ background: look.color }}><look.icon size={230} strokeWidth={1.2} className="absolute -right-8 -bottom-14 opacity-20" aria-hidden /><h1 className="text-4xl sm:text-5xl">{SUBJECTS[cat]}</h1><p className="mt-2 max-w-lg text-lg">Play with every {SUBJECTS[cat]} question, or choose one quiz below.</p><button className="btn btn-sun btn-big mt-5" onClick={() => setPick(`subject:${cat}`)}><Play size={20} fill="currentColor" aria-hidden />Play {SUBJECTS[cat]}</button></div>
      : <h1 className="text-4xl text-pageink">Explore quizzes</h1>}
    <div className="mt-5 flex flex-wrap items-center gap-2"><div className="relative min-w-60 grow"><Search size={20} className="absolute top-1/2 left-4 -translate-y-1/2 text-sub" aria-hidden /><input type="search" aria-label="Search quizzes" className="field bg-card pl-11" placeholder="Search by title, topic or creator" value={text} onChange={(e) => setText(e.target.value)} /></div>
      <select aria-label="Sort by" className="field w-auto bg-card" value={sort} onChange={(e) => set('sort', e.target.value)}><option value="trending">Trending</option><option value="plays">Most played</option><option value="new">Recently added</option></select>
      <select aria-label="Difficulty" className="field w-auto bg-card" value={dif ?? ''} onChange={(e) => set('difficulty', e.target.value || null)}><option value="">Any difficulty</option>{DIFFICULTIES.map((d) => <option key={d} value={d}>{d[0].toUpperCase() + d.slice(1)}</option>)}</select>
      {cat && <button className="chip" onClick={() => set('category', null)}>All subjects</button>}</div>
    {plain && <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">{CATEGORIES.map((c) => { const L = SUBJECT_LOOK[c]; return <button key={c} onClick={() => set('category', c)} className="grid place-items-center gap-1.5 rounded-2xl py-4 font-display text-white transition-transform hover:-translate-y-1" style={{ background: L.color }}><L.icon size={30} aria-hidden />{SUBJECTS[c]}</button>; })}</div>}
    <div className="mt-6">{list.loading ? <Skeletons n={8} /> : list.error ? <ErrorBox text={list.error} retry={list.reload} /> : list.data!.length ? <Grid>{list.data!.map((x) => <QuizCard key={x.id} q={x} footer={<button className="btn btn-sm w-full" onClick={() => setPick(x.id)}>Play</button>} />)}</Grid> : <Empty title="No quizzes match" text="Try another word or clear the filters, or make this quiz yourself."><Link to="/create/new" className="btn">Create a quiz</Link></Empty>}</div>
    {plain && <><Section title="Popular games"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{MODES.slice(4).map((m) => <ModeCard key={m.id} m={m} />)}</div></Section>
      <Section title="Featured creators">{makers.data ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{makers.data.map((u) => <Link key={u.id} to={`/profile/${u.username}`} className="card flex items-center gap-3 p-4 transition-transform hover:-translate-y-1"><Face user={u} size={56} /><span className="min-w-0"><span className="block truncate font-display text-lg">{u.username}</span><span className="text-sm text-sub">{u.quizzes} {u.quizzes === 1 ? 'quiz' : 'quizzes'}, {u.plays} plays</span></span></Link>)}</div> : <Skeletons />}</Section></>}
    {pick && <PickMode quiz={pick} onClose={() => setPick(null)} />}
  </>;
}
export function PickMode({ quiz, onClose }: { quiz: string; onClose: () => void }) {
  return <Modal wide title={subjectOf(quiz) ? `Play ${SUBJECTS[subjectOf(quiz)!]} in which game?` : 'Which game?'} onClose={onClose}><div className="grid grid-cols-2 gap-3 md:grid-cols-4">{MODES.map((m) => <Link key={m.id} to={hostUrl(m.id, quiz)} className="overflow-hidden rounded-2xl text-center text-white transition-transform hover:-translate-y-1" style={{ background: `linear-gradient(150deg, ${shadeHex(m.color[0])}, ${shadeHex(m.color[1])})` }}><ModeArt mode={m.id} className="mt-2 h-24 w-full" /><span className="block p-2.5 font-display font-semibold">{m.name}</span></Link>)}</div></Modal>;
}

export function QuizPage() {
  const { id } = useParams(), { data: q, error, reload } = useApi<Quiz>(`/quizzes/${id}`), me = useStore((s) => s.me), [pick, setPick] = useState(false);
  if (error) return <ErrorBox text={error} retry={reload} />; if (!q) return <Spinner />; const L = SUBJECT_LOOK[q.category], mine = me?.id === q.owner.id;
  return <div className="mx-auto max-w-4xl"><div className="relative overflow-hidden rounded-[2rem] p-6 text-white sm:p-9" style={{ background: L.color }}><L.icon size={230} strokeWidth={1.2} className="absolute -right-8 -bottom-14 opacity-20" aria-hidden /><h1 className="text-4xl break-words">{q.title}</h1>{q.description && <p className="mt-2 max-w-xl text-lg break-words">{q.description}</p>}<p className="mt-3">{SUBJECTS[q.category]}, {q.difficulty}, {q.questionCount} questions. Made by <Link className="underline" to={`/profile/${q.owner.username}`}>{q.owner.username}</Link>.</p>
    <div className="mt-5 flex flex-wrap gap-3">{q.status === 'published' && <button className="btn btn-sun btn-big" onClick={() => setPick(true)}><Play size={20} fill="currentColor" aria-hidden />Play</button>}{mine && <Link to={`/create/${q.id}`} className="btn btn-plain btn-big"><Pencil size={18} aria-hidden />Edit</Link>}</div></div>
    <Section title="Questions"><ol className="space-y-2">{q.questions.map((x, i) => <li key={x.id} className="card flex items-center gap-4 p-4"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-soft font-display">{i + 1}</span><span className="grow break-words">{x.text || 'Picture question'}</span>{x.image && <img src={x.image} alt="" className="h-12 w-16 rounded-lg object-cover" />}<span className="text-sm text-sub">{x.time}s</span></li>)}</ol></Section>
    {pick && <PickMode quiz={q.id} onClose={() => setPick(false)} />}</div>;
}
