import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Compass, Pencil, Play } from 'lucide-react';
import { MODE, MODES } from '../../shared/catalog.ts';
import type { QuizMeta } from '../../shared/types.ts';
import { useStore } from '../lib/store.ts';
import { useT } from '../lib/i18n.ts';
import { CharacterStage, ModeArt } from '../three/stage.tsx';
import { ago, CoinTag, Empty, ErrorBox, Grid, More, ordinal, QuizCard, Section, Skeletons, useApi, XpBar } from '../ui/kit.tsx';
import { ModeCard } from './Discover.tsx';

export function PinForm({ big = false }: { big?: boolean }) {
  const nav = useNavigate(), t = useT(), [pin, setPin] = useState('');
  return <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (pin.length === 6) nav(`/room/${pin}`); }}><input aria-label={t('Game PIN')} inputMode="numeric" autoComplete="off" placeholder={t('Game PIN')} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} className={`min-w-0 grow rounded-2xl border-0 bg-white px-4 text-center font-display font-semibold tracking-widest text-[#231a47] tabular-nums placeholder:tracking-normal placeholder:text-[#655d8a] ${big ? 'min-h-14 text-xl' : 'min-h-12 text-lg'}`} /><button className={`btn btn-sky ${big ? 'btn-big' : ''}`} disabled={pin.length !== 6}>{t('Join game')}</button></form>;
}

export function Home() {
  const t = useT(), me = useStore((s) => s.me), quizzes = useApi<QuizMeta[]>('/quizzes?sort=plays'), recent = useApi<any[]>(me ? '/recent' : null), ch = useApi<any>(me ? '/challenges' : null), board = useApi<any[]>('/leaderboard/weekly');
  return <>
    <section className="grad relative overflow-hidden rounded-[2rem] shadow-xl"><div className="grid items-center lg:grid-cols-[1fr_1.15fr]">
      <div className="relative z-10 p-6 sm:p-10"><h1 className="text-4xl sm:text-5xl xl:text-6xl">Answer fast.<br />Race faster.</h1><p className="mt-4 max-w-md text-lg">Join friends in 3D races, battles and treasure hunts where every right answer powers you up.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link to="/play" className="btn btn-sun btn-big"><Play fill="currentColor" size={22} aria-hidden />{t('Play now')}</Link><Link to="/create/new" className="btn btn-plain btn-big"><Pencil size={20} aria-hidden />{t('Create a quiz')}</Link></div>
        <div className="mt-5 max-w-md"><PinForm big /></div><Link to="/play" className="mt-4 inline-flex min-h-11 items-center gap-2 font-display font-semibold underline decoration-2 underline-offset-4"><Compass size={20} aria-hidden />{t('Explore games')}</Link></div>
      <ModeArt mode="hero" className="aspect-[16/9] w-full lg:scale-110" /></div></section>

    {me && <section className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_1fr_1fr]">
      <div className="card flex items-center overflow-hidden"><CharacterStage avatar={me.avatar} anim="idle" className="h-52 w-40 shrink-0" /><div className="min-w-0 grow p-4 pl-0"><h2 className="truncate text-2xl">{me.username}</h2><p className="mb-2 text-sub">{t('Level')} {me.level}, {me.xp.toLocaleString()} XP</p><XpBar user={me} /><div className="mt-4 flex flex-wrap gap-2"><Link to="/customize" className="btn btn-sm">Change look</Link><Link to={`/profile/${me.username}`} className="btn btn-plain btn-sm">{t('Profile')}</Link></div></div></div>
      <div className="card p-5"><div className="flex items-center justify-between"><h2 className="text-xl">{t('Daily challenges')}</h2><Link to="/challenges" className="font-display text-accent underline underline-offset-4">View</Link></div>{ch.data ? <ul className="mt-3 space-y-3">{ch.data.challenges.map((c: any) => <li key={c.key}><div className="flex justify-between gap-2 text-sm"><span>{c.name}</span><span className="tabular-nums">{c.claimed ? <Check size={18} className="text-emerald-600" aria-label="Claimed" /> : `${c.progress}/${c.goal}`}</span></div><div className="mt-1 h-2.5 rounded-full bg-line"><div className="h-full rounded-full bg-grape" style={{ width: `${(c.progress / c.goal) * 100}%` }} /></div></li>)}</ul> : <div className="skeleton mt-3 h-28" />}</div>
      <div className="card p-5"><div className="flex items-center justify-between"><h2 className="text-xl">{t('Recently played')}</h2></div>{recent.data?.length ? <ul className="mt-3 space-y-2.5">{recent.data.slice(0, 4).map((r, i) => <li key={i} className="flex items-center justify-between gap-2"><Link to={`/host?mode=${r.mode}${r.quiz_id ? `&quiz=${encodeURIComponent(r.quiz_id)}` : ''}`} className="min-w-0"><span className="block truncate">{MODE[r.mode as 'race'].name}</span><span className="block truncate text-sm text-sub">{r.quiz_title}, {ago(r.at)}</span></Link><span className="shrink-0 rounded-full bg-soft px-2.5 py-1 text-sm">{r.players > 1 ? ordinal(r.rank) : 'Practice'}</span></li>)}</ul> : <p className="mt-3 text-sub">{recent.loading ? 'Loading' : 'Games you finish show up here, ready to play again.'}</p>}</div>
    </section>}

    <Section title={t('Featured games')} action={<More to="/play">All game modes</More>}><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{MODES.slice(0, 3).map((m, i) => <ModeCard key={m.id} m={m} big={i === 0} />)}</div></Section>
    <Section title={t('Popular quizzes')} action={<More to="/explore">Explore all</More>}>{quizzes.loading ? <Skeletons /> : quizzes.error ? <ErrorBox text={quizzes.error} retry={quizzes.reload} /> : <Grid>{quizzes.data!.slice(0, 8).map((q) => <QuizCard key={q.id} q={q} />)}</Grid>}</Section>
    <div className="mt-10 grid gap-4 lg:grid-cols-2">
      <Link to="/shop" className="relative overflow-hidden rounded-[1.75rem] bg-[#b3268f] p-7 text-white transition-transform hover:-translate-y-1"><div className="relative z-10 max-w-[55%]"><h2 className="text-3xl">{t('Character shop')}</h2><p className="mt-2">Spend your coins on dragons, crowns, race cars and more.</p>{me && <span className="mt-4 inline-block rounded-full bg-white px-3 py-1.5 text-[#231a47]"><CoinTag n={me.coins} /></span>}</div><ModeArt mode="shop" className="absolute -right-8 bottom-0 h-[112%] w-[62%] object-right" /></Link>
      <div className="card p-6"><div className="flex items-center justify-between"><h2 className="text-2xl">Top players this week</h2><Link to="/leaderboards" className="font-display text-accent underline underline-offset-4">{t('Leaderboards')}</Link></div>{board.data?.length ? <ol className="mt-3 space-y-2">{board.data.slice(0, 4).map((u, i) => <li key={u.id}><Link to={`/profile/${u.username}`} className="flex items-center gap-3 rounded-xl px-2 py-1 hover:bg-soft"><span className="w-6 font-display text-lg">{i + 1}</span><span className="grow truncate">{u.username}</span><span className="tabular-nums">{u.value.toLocaleString()} XP</span></Link></li>)}</ol> : <p className="mt-3 text-sub">{board.loading ? 'Loading' : 'No scores yet this week. Finish a game to take first place.'}</p>}</div>
    </div>
    {quizzes.data?.length === 0 && <Empty title="No quizzes yet" text="Be the first to make one." />}
  </>;
}
