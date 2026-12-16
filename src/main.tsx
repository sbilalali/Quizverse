import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Compass, Gift, House, LogOut, Menu, Moon, Pencil, Play, Settings as Cog, Shirt, ShoppingBag, Sun, Trophy, Users, Volume2, VolumeX, X } from 'lucide-react';
import '@fontsource-variable/fredoka';
import '@fontsource-variable/nunito';
import './index.css';
import { CATEGORIES, SUBJECTS } from '../shared/types.ts';
import { api, applyLook, dismiss, fail, loadMe, look, saveSettings, setMe, toast, useStore } from './lib/store.ts';
import { audio } from './lib/audio.ts';
import { useT } from './lib/i18n.ts';
import { CoinTag, ErrorBox, Face, Spinner, SUBJECT_LOOK } from './ui/kit.tsx';
import { Auth, Gate } from './pages/Auth.tsx';
import { Home } from './pages/Home.tsx';
import { Explore, HostGame, PlayPage, QuizPage } from './pages/Discover.tsx';
import { Boards, Challenges } from './pages/Progress.tsx';
import { Customize, Shop } from './pages/Style.tsx';
import { Friends, ProfilePage } from './pages/People.tsx';
import { SettingsPage } from './pages/Settings.tsx';
const Editor = lazy(() => import('./pages/Creator.tsx').then((m) => ({ default: m.Editor }))), MyQuizzes = lazy(() => import('./pages/Creator.tsx').then((m) => ({ default: m.MyQuizzes }))), RoomPage = lazy(() => import('./pages/Room.tsx').then((m) => ({ default: m.RoomPage })));

const NAV = [['/', 'Home', House], ['/play', 'Play', Play], ['/explore', 'Explore', Compass], ['/create', 'Create', Pencil], ['/shop', 'Shop', ShoppingBag], ['/leaderboards', 'Leaderboards', Trophy]] as const;
const MORE = [['/challenges', 'Challenges', Gift], ['/customize', 'My character', Shirt], ['/friends', 'Friends', Users], ['/settings', 'Settings', Cog]] as const;

function Subjects() {
  const [p] = useSearchParams(), on = useLocation().pathname === '/explore' ? p.get('category') : null;
  return <nav aria-label="Subjects" className="border-t border-white/20 bg-[#3b1fae]/45"><div className="noscroll mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 py-1.5 sm:px-5 xl:justify-center">{CATEGORIES.map((c) => { const I = SUBJECT_LOOK[c].icon; return <Link key={c} to={`/explore?category=${encodeURIComponent(c)}`} aria-current={on === c ? 'page' : undefined} className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 font-display font-medium transition-colors ${on === c ? 'bg-white text-[#3b1fae]' : 'hover:bg-white/20'}`}><I size={18} aria-hidden />{SUBJECTS[c]}</Link>; })}</div></nav>;
}
function Header() {
  const t = useT(), me = useStore((s) => s.me), [open, setOpen] = useState(false), loc = useLocation(), nav = useNavigate(); useStore((s) => s.me?.settings); const l = look(); const [, again] = useState(0);
  useEffect(() => setOpen(false), [loc.pathname]);
  const logout = async () => { try { await api('POST', '/logout'); setMe(null); nav('/'); toast('You are logged out.'); } catch (e) { fail(e); } };
  const set = (p: Parameters<typeof saveSettings>[0]) => { saveSettings(p); again((n) => n + 1); };
  return <header className="grad sticky top-0 z-30 shadow-lg shadow-[#3b1fae]/25">
    <div className="mx-auto flex max-w-7xl items-center gap-2 px-3 py-2 sm:px-5">
      <Link to="/" className="mr-2 flex items-center gap-2 font-display text-2xl font-semibold"><img src="/logo.svg" alt="" className="size-10 rounded-xl ring-2 ring-white/50" />QuizVerse</Link>
      <nav aria-label="Main" className="hidden gap-0.5 lg:flex">{NAV.slice(1).map(([to, n]) => <NavLink key={to} to={to} className={({ isActive }) => `rounded-full px-3 py-2 font-display font-medium transition-colors hover:bg-white/20 ${isActive ? 'bg-white/25' : ''}`}>{t(n)}</NavLink>)}</nav>
      <div className="ml-auto flex items-center gap-1.5">
        <button onClick={() => set({ sound: !l.sound })} aria-label={l.sound ? 'Turn sound off' : 'Turn sound on'} className="hidden size-10 place-items-center rounded-full hover:bg-white/20 sm:grid">{l.sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
        <button onClick={() => set({ theme: l.theme === 'dark' ? 'light' : 'dark', bg: '' })} aria-label={l.theme === 'dark' ? 'Use light theme' : 'Use dark theme'} className="hidden size-10 place-items-center rounded-full hover:bg-white/20 sm:grid">{l.theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
        {me ? <><Link to="/shop" className="hidden rounded-full bg-white px-3 py-1.5 text-[#231a47] sm:block"><CoinTag n={me.coins} /></Link><Link to={`/profile/${me.username}`} className="flex items-center gap-2 rounded-full bg-white/20 py-1 pr-1 pl-1 hover:bg-white/30 sm:pr-3.5"><Face user={me} size={38} /><span className="hidden leading-tight sm:block"><span className="block max-w-28 truncate font-display font-medium">{me.username}</span><span className="block text-xs">Level {me.level}, {me.xp.toLocaleString()} XP</span></span></Link></> : <Link to="/auth" className="btn btn-sun btn-sm">{t('Log in')}</Link>}
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu" className="grid size-11 place-items-center rounded-full hover:bg-white/20">{open ? <X /> : <Menu />}</button>
      </div>
    </div>
    {open && <div className="absolute top-full right-0 left-0 z-10 animate-rise px-3 sm:left-auto sm:w-80"><div className="card mt-2 p-2 text-ink shadow-2xl">{[...NAV, ...MORE].map(([to, n, I]) => <Link key={to} to={to} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-display font-medium hover:bg-soft"><I size={20} aria-hidden />{t(n)}</Link>)}{me && <button onClick={logout} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-display font-medium hover:bg-soft"><LogOut size={20} aria-hidden />{t('Log out')}</button>}</div></div>}
    <Subjects />
  </header>;
}
function Toasts() {
  const list = useStore((s) => s.toasts), nav = useNavigate(); const c = { info: 'bg-[#2c2061]', good: 'bg-[#0b7a55]', bad: 'bg-[#b3213f]' };
  return <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-3 lg:bottom-6">{list.map((t) => <div key={t.id} className={`pointer-events-auto flex max-w-md animate-pop items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-xl ${c[t.kind]}`}><span>{t.text}</span>{t.action && <button className="btn btn-sun btn-sm" onClick={() => { nav(t.action!.to); dismiss(t.id); }}>{t.action.label}</button>}<button aria-label="Dismiss" onClick={() => dismiss(t.id)}><X size={18} /></button></div>)}</div>;
}
function TabBar() { const t = useT(); return <nav aria-label="Quick links" className="fixed inset-x-0 bottom-0 z-30 flex border-t-2 border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">{NAV.slice(0, 5).map(([to, n, I]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex min-h-15 grow basis-0 flex-col items-center justify-center text-xs ${isActive ? 'text-accent' : 'text-sub'}`}><I size={23} aria-hidden />{t(n)}</NavLink>)}</nav>; }

function App() {
  const { ready, offline } = useStore(), loc = useLocation(), inRoom = loc.pathname.startsWith('/room/'), playing = useStore((s) => s.room?.phase === 'playing') && inRoom;
  useEffect(() => { applyLook(); void loadMe(); const c = (e: MouseEvent) => { if ((e.target as HTMLElement).closest?.('button, a')) audio.sfx('click'); }; document.addEventListener('click', c); return () => document.removeEventListener('click', c); }, []);
  useEffect(() => { if (!inRoom) window.scrollTo(0, 0); }, [loc.pathname, inRoom]); useEffect(() => audio.music(playing ? 'game' : 'menu'), [playing]);
  if (!ready) return <Spinner text="Opening QuizVerse" />;
  if (offline) return <div className="p-8"><ErrorBox text="QuizVerse cannot reach its server. Check that it is running and that you are online." retry={() => void loadMe()} /></div>;
  const gate = (n: ReactNode) => <Gate>{n}</Gate>;
  return <>{!playing && <Header />}<main className={inRoom ? '' : 'mx-auto max-w-7xl px-3 pt-5 pb-28 sm:px-5 lg:pb-14'}><Suspense fallback={<Spinner />}><Routes>
    <Route path="/" element={<Home />} /><Route path="/auth" element={<Auth />} /><Route path="/play" element={<PlayPage />} /><Route path="/explore" element={<Explore />} /><Route path="/quiz/:id" element={<QuizPage />} /><Route path="/host" element={gate(<HostGame />)} />
    <Route path="/create" element={gate(<MyQuizzes />)} /><Route path="/create/:id" element={gate(<Editor />)} /><Route path="/shop" element={gate(<Shop />)} /><Route path="/customize" element={gate(<Customize />)} /><Route path="/leaderboards" element={<Boards />} /><Route path="/challenges" element={gate(<Challenges />)} />
    <Route path="/friends" element={gate(<Friends />)} /><Route path="/profile/:name" element={<ProfilePage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="/room/:pin" element={gate(<RoomPage />)} />
    <Route path="*" element={<ErrorBox text="This page does not exist. Use the menu to find your way back." />} />
  </Routes></Suspense></main>{!inRoom && <TabBar />}<Toasts /></>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>);
