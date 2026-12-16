import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Atom, BookOpenText, Calculator, Coins, Dices, Gamepad2, Globe2, Landmark, Lightbulb, Trophy, X, type LucideIcon } from 'lucide-react';
import { xpForLevel, type Avatar, type Category, type PublicUser, type QuizMeta } from '../../shared/types.ts';
import { api } from '../lib/store.ts';
import { audio } from '../lib/audio.ts';
import { Portrait } from '../three/stage.tsx';

export const SUBJECT_LOOK: Record<Category, { icon: LucideIcon; color: string }> = {
  Mathematics: { icon: Calculator, color: '#2468e8' }, Science: { icon: Atom, color: '#0b8562' }, English: { icon: BookOpenText, color: '#c72c6b' }, Geography: { icon: Globe2, color: '#0a7f95' }, History: { icon: Landmark, color: '#a4590b' },
  'General knowledge': { icon: Lightbulb, color: '#6d3bf5' }, Gaming: { icon: Gamepad2, color: '#8a2bd0' }, Sports: { icon: Trophy, color: '#c2410c' }, 'Random fun': { icon: Dices, color: '#b3268f' },
};

/** Loads data with loading, error and retry states. */
export function useApi<T>(url: string | null) {
  const [s, set] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: !!url }), n = useRef(0);
  const load = useCallback(() => { if (!url) return; const id = ++n.current; set((p) => ({ ...p, loading: true, error: null })); api<T>('GET', url).then((data) => id === n.current && set({ data, error: null, loading: false })).catch((e: Error) => id === n.current && set({ data: null, error: e.message, loading: false })); }, [url]);
  useEffect(load, [load]); return { ...s, reload: load, setData: (data: T) => set({ data, error: null, loading: false }) };
}
export const Spinner = ({ text = 'Loading' }: { text?: string }) => <div role="status" className="grid place-items-center gap-3 py-16 text-pageink"><div className="flex gap-2">{['#6d3bf5', '#2f7bff', '#ffd43b'].map((c, i) => <span key={c} className="size-4 rounded-full animate-float" style={{ background: c, animationDuration: '.8s', animationDelay: `${i * 0.13}s` }} />)}</div><span>{text}</span></div>;
export const ErrorBox = ({ text, retry }: { text: string; retry?: () => void }) => <div role="alert" className="card mx-auto max-w-md p-6 text-center"><p className="mb-4">{text}</p>{retry && <button className="btn" onClick={retry}>Try again</button>}</div>;
export const Empty = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <div className="card p-8 text-center"><h3 className="text-xl">{title}</h3><p className="mx-auto mt-1 mb-5 max-w-md text-sub">{text}</p>{children}</div>;
export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => <section className="mt-10"><div className="mb-4 flex items-end justify-between gap-3"><h2 className="text-2xl text-pageink sm:text-3xl">{title}</h2>{action}</div>{children}</section>;
export const More = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="font-display font-semibold text-pageink underline decoration-2 underline-offset-4">{children}</Link>;

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }} className={`m-auto w-[calc(100vw-1.5rem)] ${wide ? 'max-w-5xl' : 'max-w-lg'} max-h-[92dvh] overflow-y-auto rounded-3xl bg-card p-0 text-ink shadow-2xl backdrop:bg-[#150b3a]/70 open:animate-pop`}>
    <div className="p-5 sm:p-6"><div className="mb-4 flex items-center justify-between gap-3"><h2 id={id} className="text-2xl">{title}</h2><button onClick={onClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full bg-soft hover:bg-line"><X size={20} /></button></div>{children}</div>
  </dialog>;
}
export function Confirm({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) { return <Modal title={title} onClose={onClose}><p className="mb-6 text-sub">{text}</p><div className="flex flex-wrap justify-end gap-3"><button className="btn btn-plain" onClick={onClose}>Keep it</button><button className="btn btn-red" onClick={() => { onYes(); onClose(); }}>{yes}</button></div></Modal>; }

export function Face({ user, size = 44 }: { user: { avatar: Avatar; picture?: string | null; username?: string }; size?: number }) {
  return <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#cfc3ff] to-[#9db9ff]" style={{ width: size, height: size }}>{user.picture ? <img src={user.picture} alt="" className="size-full object-cover" /> : <Portrait avatar={user.avatar} className="size-full" />}</span>;
}
export function XpBar({ user }: { user: Pick<PublicUser, 'xp' | 'level'> }) { const a = xpForLevel(user.level), b = xpForLevel(user.level + 1), p = ((user.xp - a) / (b - a)) * 100; return <div role="progressbar" aria-label="Progress to next level" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100} className="h-3 overflow-hidden rounded-full bg-black/15"><div className="h-full rounded-full bg-sun transition-[width] duration-700" style={{ width: `${p}%` }} /></div>; }
export const CoinTag = ({ n, className = '' }: { n: number; className?: string }) => <span className={`inline-flex items-center gap-1 font-display font-semibold tabular-nums ${className}`}><Coins size={17} className="text-amber-500" aria-hidden />{n.toLocaleString()}<span className="sr-only"> coins</span></span>;

const DIFF = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
export function QuizCard({ q, footer }: { q: QuizMeta; footer?: ReactNode }) {
  const L = SUBJECT_LOOK[q.category], I = L.icon;
  return <article className="card flex flex-col overflow-hidden transition-transform hover:-translate-y-1">
    <Link to={`/quiz/${q.id}`} className="flex grow flex-col"><div className="relative grid h-24 place-items-center overflow-hidden text-white" style={{ background: L.color }}><I size={58} strokeWidth={2} className="relative" aria-hidden /><I size={150} strokeWidth={1.2} className="absolute -right-6 -bottom-9 opacity-20" aria-hidden /></div>
      <div className="grow p-4 pb-3"><h3 className="text-lg leading-snug break-words">{q.title}</h3><p className="mt-1 text-sm text-sub">{q.questionCount} {q.questionCount === 1 ? 'question' : 'questions'}, {DIFF[q.difficulty].toLowerCase()}</p><p className="text-sm text-sub">By {q.owner.username}{q.plays > 0 && `, played ${q.plays} ${q.plays === 1 ? 'time' : 'times'}`}</p></div></Link>
    {footer && <div className="px-4 pb-4">{footer}</div>}
  </article>;
}
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-4">{children}</div>;
export const Skeletons = ({ n = 4 }: { n?: number }) => <Grid>{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton h-52" />)}</Grid>;
export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) { return <button role="switch" aria-checked={on} onClick={() => { audio.sfx('click'); onChange(!on); }} className="flex w-full items-center justify-between gap-4 py-2.5 text-left"><span><span className="block">{label}</span>{hint && <span className="block text-sm text-sub">{hint}</span>}</span><span className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? 'bg-grape' : 'bg-[#8d86ab]'}`}><span className={`absolute top-1 left-1 size-6 rounded-full bg-white transition-transform ${on ? 'translate-x-6' : ''}`} /></span></button>; }
export const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); if (h < 24) return `${h} h ago`; const d = Math.round(h / 24); return d === 1 ? 'yesterday' : `${d} days ago`; };
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
export function Confetti() { return <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden motion-reduce:hidden">{Array.from({ length: 60 }, (_, i) => <span key={i} className="absolute -top-5 h-4 w-2.5 rounded-sm" style={{ left: `${(i * 37) % 100}%`, background: ['#ff4d8d', '#ffd43b', '#37d67a', '#37b6ff', '#a855f7'][i % 5], animation: `fall ${2.6 + (i % 7) * 0.35}s ${(i % 13) * 0.14}s linear both` }} />)}</div>; }

/** Shrinks big photos in the browser, then uploads. */
export async function uploadImage(file: File, max = 1000): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.'); let blob: Blob = file;
  if (file.type !== 'image/gif') { const b = await createImageBitmap(file).catch(() => null); if (!b) throw new Error('That image could not be opened. Try a PNG or JPG.'); const k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); blob = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('That image could not be read.'))), 'image/webp', 0.85)); }
  return (await api<{ url: string }>('POST', '/upload', blob)).url;
}
