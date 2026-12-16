import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Me } from '../../shared/types.ts';
import { api, setMe, toast, useStore } from '../lib/store.ts';
import { audio } from '../lib/audio.ts';
import { ModeArt } from '../three/stage.tsx';

/** Shows the page to signed-in players, or the sign-in form in its place. */
export function Gate({ children }: { children: ReactNode }) { const me = useStore((s) => s.me); return me ? <>{children}</> : <div className="px-3 pt-6"><AuthForm /></div>; }
export function Auth() { const nav = useNavigate(), me = useStore((s) => s.me); if (me && !me.guest) return <div className="card mx-auto max-w-md p-8 text-center"><h1 className="text-2xl">You are logged in as {me.username}</h1><button className="btn mt-5" onClick={() => nav('/play')}>Pick a game</button></div>; return <AuthForm done={() => nav('/')} />; }

function AuthForm({ done }: { done?: () => void }) {
  const guestNow = useStore((s) => s.me?.guest), [tab, setTab] = useState<'guest' | 'signup' | 'login'>(guestNow ? 'signup' : 'guest'), [name, setName] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { const me = await api<Me>('POST', tab === 'guest' ? '/guest' : tab === 'signup' ? '/signup' : '/login', { username: name, password: pw }); setMe(me); audio.sfx('right'); toast(tab === 'login' ? `Welcome back, ${me.username}!` : `Welcome to QuizVerse, ${me.username}!`, 'good'); done?.(); } catch (x) { setErr((x as Error).message); audio.sfx('wrong'); } setBusy(false); };
  const tabs = [...(guestNow ? [] : [['guest', 'Play as guest'] as const]), ['signup', 'Sign up'] as const, ['login', 'Log in'] as const];
  return <div className="card mx-auto grid max-w-4xl overflow-hidden md:grid-cols-2">
    <div className="grad hidden place-items-center p-6 text-center md:grid"><ModeArt mode="race" className="aspect-[8/5] w-full" /><h2 className="text-3xl">Your character is waiting</h2><p className="mt-2">Pick a name, build your look, and race your friends.</p></div>
    <div className="p-6 sm:p-8"><h1 className="mb-4 text-3xl">{guestNow ? 'Save your progress' : 'Join the game'}</h1>
      <div role="tablist" className="mb-5 flex flex-wrap gap-1.5">{tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className="chip" onClick={() => { setTab(k); setErr(''); }}>{n}</button>)}</div>
      <form onSubmit={submit} className="space-y-4"><div><label className="label" htmlFor="un">Username</label><input id="un" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" title="3 to 16 letters, numbers or underscores" required autoFocus placeholder="StarRacer" /><p className="mt-1 text-sm text-sub">3 to 16 letters, numbers or underscores.</p></div>
        {tab !== 'guest' && <div><label className="label" htmlFor="pw">Password</label><input id="pw" type="password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={tab === 'signup' ? 'new-password' : 'current-password'} minLength={tab === 'signup' ? 8 : 1} required />{tab === 'signup' && <p className="mt-1 text-sm text-sub">At least 8 characters. There is no email reset, so keep it somewhere safe.</p>}</div>}
        {err && <p role="alert" className="animate-shake rounded-xl bg-[#b3213f] px-4 py-2.5 text-white">{err}</p>}
        <button className="btn btn-big w-full" disabled={busy}>{busy ? 'One moment' : tab === 'guest' ? 'Play now' : tab === 'signup' ? 'Create account' : 'Log in'}</button>
        {tab === 'guest' && <p className="text-sm text-sub">Guests can play everything. Sign up later from this device to keep your coins and level.</p>}
      </form></div>
  </div>;
}
