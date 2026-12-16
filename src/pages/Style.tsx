import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Dices, Lock } from 'lucide-react';
import { COLORS, FUR, HAIR_COLORS, isFree, ITEM, ITEMS, SKIN_TONES, type Item, type ItemKind } from '../../shared/catalog.ts';
import type { Avatar, Car, Me } from '../../shared/types.ts';
import { api, fail, setMe, toast, useStore } from '../lib/store.ts';
import { audio } from '../lib/audio.ts';
import { useT } from '../lib/i18n.ts';
import { ANIMS, type Anim } from '../three/character.ts';
import { CarPic, CarStage, CharacterStage, Portrait } from '../three/stage.tsx';
import { CoinTag, Modal } from '../ui/kit.tsx';

const CAR_KINDS: ItemKind[] = ['model', 'wheels', 'sticker', 'skin'];
const isCar = (k: ItemKind) => CAR_KINDS.includes(k);
const wear = (a: Avatar, i: Item): Avatar => ({ ...a, [i.kind]: i.key, ...(i.kind === 'species' ? { fur: FUR[i.key] } : {}) });
const owns = (me: Me, id: string) => isFree(id) || me.owned.includes(id);

function Pic({ i, a, c, className }: { i: Item; a: Avatar; c: Car; className: string }) { return isCar(i.kind) ? <CarPic car={{ ...c, [i.kind]: i.key }} className={className} /> : <Portrait avatar={wear(i.kind === 'hair' && !['human', 'elf'].includes(a.species) ? { ...a, species: 'human' } : i.kind === 'hair' ? { ...a, hat: 'none' } : a, i)} full={['outfit', 'species'].includes(i.kind) || ['backpack', 'cape', 'wings'].includes(i.key)} className={className} />; }

async function buy(i: Item) { try { setMe(await api<Me>('POST', '/buy', { item: i.id })); audio.sfx('coin'); toast(`${i.name} is yours!`, 'good'); return true; } catch (e) { fail(e); return false; } }
function Price({ i, me }: { i: Item; me: Me }) { return owns(me, i.id) ? <span className="text-sm text-sub">Owned</span> : me.level < i.level ? <span className="inline-flex items-center gap-1 text-sm text-sub"><Lock size={14} aria-hidden />Level {i.level}</span> : <CoinTag n={i.price} />; }

const Swatches = ({ list, value, onPick, label, free = true }: { list: string[]; value: string; onPick: (c: string) => void; label: string; free?: boolean }) => <fieldset className="mt-4"><legend className="label">{label}</legend><div className="flex flex-wrap items-center gap-2">{list.map((c) => <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value === c} onClick={() => onPick(c)} className={`grid size-10 place-items-center rounded-full border-3 transition-transform hover:scale-110 ${value === c ? 'border-grape' : 'border-line'}`} style={{ background: c }}>{value === c && <Check size={18} className="text-white drop-shadow-[0_0_2px_#000]" />}</button>)}{free && <label className="chip relative overflow-hidden">Custom<input type="color" aria-label={`Custom ${label}`} value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" /></label>}</div></fieldset>;

const GROUPS = [['human', 'Mini humans'], ['animal', 'Animals'], ['monster', 'Monsters'], ['robot', 'Robots'], ['fantasy', 'Fantasy']] as const;
type Tab = { k: ItemKind; n: string };
const LOOK_TABS: Tab[] = [{ k: 'species', n: 'Character' }, { k: 'face', n: 'Face' }, { k: 'hair', n: 'Hair' }, { k: 'outfit', n: 'Outfit' }, { k: 'hat', n: 'Hat' }, { k: 'acc', n: 'Extras' }], CAR_TABS: Tab[] = [{ k: 'model', n: 'Car' }, { k: 'skin', n: 'Paint' }, { k: 'wheels', n: 'Wheels' }, { k: 'sticker', n: 'Stickers' }];

/** The character and car builder. Also opens inside the lobby. */
export function Builder({ onSaved, start = 'me' }: { onSaved?: () => void; start?: 'me' | 'car' }) {
  const me = useStore((s) => s.me)!, [a, setA] = useState(me.avatar), [c, setC] = useState(me.car), [mode, setMode] = useState(start), [tab, setTab] = useState<ItemKind>(start === 'car' ? 'model' : 'species'), [anim, setAnim] = useState<Anim>('idle'), [busy, setBusy] = useState(false), human = ['human', 'elf'].includes(a.species);
  const locked = [...(['species', 'face', 'hair', 'outfit', 'hat', 'acc'] as const).map((k) => ITEM.get(`${k}:${a[k]}`)!), ...(['model', 'wheels', 'sticker', 'skin'] as const).map((k) => ITEM.get(`${k}:${c[k]}`)!)].filter((i) => !owns(me, i.id)), dirty = JSON.stringify([a, c]) !== JSON.stringify([me.avatar, me.car]), cost = locked.reduce((s, i) => s + i.price, 0);
  const choose = (i: Item) => { if (isCar(i.kind)) setC({ ...c, [i.kind]: i.key }); else setA(wear(a, i)); };
  const save = async () => { setBusy(true); for (const i of locked) if (!(await buy(i))) { setBusy(false); return; } try { setMe(await api<Me>('PATCH', '/me', { avatar: a, car: c })); audio.sfx('right'); toast('Saved. Looking good!', 'good'); onSaved?.(); } catch (e) { fail(e); } setBusy(false); };
  const mix = () => { const own = (k: ItemKind) => { const l = ITEMS.filter((i) => i.kind === k && owns(me, i.id)); return l[Math.floor(Math.random() * l.length)].key; }, r = (l: string[]) => l[Math.floor(Math.random() * l.length)]; if (mode === 'car') setC({ model: own('model'), wheels: own('wheels'), sticker: own('sticker'), skin: own('skin'), paint: r(COLORS) }); else { const s = own('species'); setA({ species: s, fur: FUR[s], skin: r(SKIN_TONES), hair: own('hair'), hairColor: r(HAIR_COLORS), face: own('face'), outfit: own('outfit'), outfitColor: r(COLORS), pants: r(COLORS), shoes: r(COLORS), hat: own('hat'), acc: own('acc') }); } };
  const item = (i: Item) => <button key={i.id} aria-pressed={(isCar(i.kind) ? (c as any)[i.kind] : (a as any)[i.kind]) === i.key} onClick={() => choose(i)} className="tile flex flex-col items-center p-2 text-center"><Pic i={i} a={a} c={c} className={isCar(i.kind) ? 'aspect-[3/2] w-full' : 'h-24 w-full'} /><span className="font-display text-sm leading-tight">{i.name}</span>{!isFree(i.id) && <Price i={i} me={me} />}</button>;
  return <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
    <div className="self-start overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-[#b9a5ff] to-[#7fb2ff] lg:sticky lg:top-36">
      {mode === 'me' ? <CharacterStage avatar={a} anim={anim} className="h-72 sm:h-96" /> : <CarStage car={c} avatar={a} className="h-72 sm:h-96" />}
      {mode === 'me' && <div className="noscroll flex gap-1.5 overflow-x-auto p-3">{ANIMS.map((x) => <button key={x.key} aria-pressed={anim === x.key} onClick={() => setAnim(x.key)} className="chip min-h-10 bg-white text-[#231a47]">{x.name}</button>)}</div>}
      <div className="flex gap-2 bg-[#231a47]/85 p-3"><button className="btn btn-plain btn-sm" onClick={mix}><Dices size={18} aria-hidden />Surprise me</button><button className="btn btn-sun grow" disabled={busy || !dirty} onClick={save}>{!dirty ? 'Saved' : locked.length ? <>Buy and save <CoinTag n={cost} /></> : 'Save look'}</button></div>
    </div>
    <div><div className="mb-3 flex gap-2">{([['me', 'Character'], ['car', 'Garage']] as const).map(([k, n]) => <button key={k} aria-pressed={mode === k} className="chip text-lg" onClick={() => { setMode(k); setTab(k === 'me' ? 'species' : 'model'); }}>{n}</button>)}</div>
      <div className="card p-4"><div className="noscroll flex gap-1.5 overflow-x-auto pb-3">{(mode === 'me' ? LOOK_TABS.filter((t) => t.k !== 'hair' || human) : CAR_TABS).map((t) => <button key={t.k} aria-pressed={tab === t.k} className="chip" onClick={() => setTab(t.k)}>{t.n}</button>)}</div>
        {tab === 'species' ? GROUPS.map(([g, n]) => <div key={g} className="mb-4"><h3 className="mb-2">{n}</h3><div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{ITEMS.filter((i) => i.kind === 'species' && i.group === g).map(item)}</div></div>) : <div className={`grid gap-2 ${isCar(tab) ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3 sm:grid-cols-4'}`}>{ITEMS.filter((i) => i.kind === tab).map(item)}</div>}
        {tab === 'species' && (human ? <Swatches label="Skin tone" list={SKIN_TONES} value={a.skin} onPick={(x) => setA({ ...a, skin: x })} /> : <Swatches label="Body colour" list={[FUR[a.species], ...COLORS]} value={a.fur} onPick={(x) => setA({ ...a, fur: x })} />)}
        {tab === 'hair' && <Swatches label="Hair colour" list={HAIR_COLORS} value={a.hairColor} onPick={(x) => setA({ ...a, hairColor: x })} />}
        {(tab === 'outfit' || tab === 'hat') && <Swatches label="Main colour" list={COLORS} value={a.outfitColor} onPick={(x) => setA({ ...a, outfitColor: x })} />}
        {tab === 'outfit' && <><Swatches label="Trousers" list={COLORS} value={a.pants} onPick={(x) => setA({ ...a, pants: x })} /><Swatches label="Shoes" list={COLORS} value={a.shoes} onPick={(x) => setA({ ...a, shoes: x })} /></>}
        {mode === 'car' && tab !== 'wheels' && tab !== 'sticker' && <Swatches label="Paint colour" list={COLORS} value={c.paint} onPick={(x) => setC({ ...c, paint: x })} />}
      </div></div>
  </div>;
}
export function Customize() { const t = useT(); return <><h1 className="mb-4 text-4xl text-pageink">{t('My character')}</h1><Builder start={location.hash === '#car' ? 'car' : 'me'} /></>; }

const SHOP: [string, ItemKind[]][] = [['Characters', ['species']], ['Outfits', ['outfit']], ['Hats', ['hat']], ['Extras', ['acc', 'hair', 'face']], ['Cars', ['model']], ['Car paint', ['skin']], ['Wheels and stickers', ['wheels', 'sticker']]];
export function Shop() {
  const t = useT(), me = useStore((s) => s.me)!, [cat, setCat] = useState(0), [sel, setSel] = useState<Item | null>(null), [anim, setAnim] = useState<Anim>('idle'); useEffect(() => setAnim('idle'), [sel]);
  const list = ITEMS.filter((i) => SHOP[cat][1].includes(i.kind) && i.price > 0);
  const equip = async (i: Item) => { try { setMe(await api<Me>('PATCH', '/me', isCar(i.kind) ? { car: { [i.kind]: i.key } } : { avatar: i.kind === 'species' ? { species: i.key, fur: FUR[i.key] } : { [i.kind]: i.key } })); toast(`${i.name} equipped.`, 'good'); setSel(null); } catch (e) { fail(e); } };
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-4xl text-pageink">{t('Character shop')}</h1><div className="flex items-center gap-2"><span className="card px-4 py-2 text-lg"><CoinTag n={me.coins} /></span><Link to="/challenges" className="btn btn-sm">Earn more</Link></div></div>
    <div className="noscroll my-5 flex gap-2 overflow-x-auto pb-1">{SHOP.map(([n], i) => <button key={n} aria-pressed={cat === i} className="chip" onClick={() => setCat(i)}>{n}</button>)}</div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{list.map((i) => <button key={i.id} onClick={() => setSel(i)} className="card flex flex-col items-center p-3 text-center transition-transform hover:-translate-y-1"><div className="w-full rounded-2xl bg-gradient-to-b from-[#d8ccff] to-[#b4d0ff]"><Pic i={i} a={me.avatar} c={me.car} className={isCar(i.kind) ? 'h-36 w-full' : 'h-36 w-full'} /></div><span className="mt-2 font-display text-lg leading-tight">{i.name}</span><Price i={i} me={me} /></button>)}</div>
    {sel && <Modal title={sel.name} onClose={() => setSel(null)}><div className="overflow-hidden rounded-2xl bg-gradient-to-b from-[#b9a5ff] to-[#7fb2ff]">{isCar(sel.kind) ? <CarStage car={{ ...me.car, [sel.kind]: sel.key }} avatar={me.avatar} className="h-72" /> : <CharacterStage avatar={wear(sel.kind === 'hair' && !['human', 'elf'].includes(me.avatar.species) ? { ...me.avatar, species: 'human' } : me.avatar, sel)} anim={anim} className="h-72" />}</div>
      {!isCar(sel.kind) && <div className="noscroll mt-3 flex gap-1.5 overflow-x-auto">{ANIMS.map((x) => <button key={x.key} aria-pressed={anim === x.key} className="chip" onClick={() => setAnim(x.key)}>{x.name}</button>)}</div>}
      <div className="mt-4 flex items-center justify-between gap-3"><Price i={sel} me={me} />{owns(me, sel.id) ? <button className="btn" onClick={() => equip(sel)}>Use it</button> : <button className="btn btn-sun" disabled={me.level < sel.level || me.coins < sel.price} onClick={() => void buy(sel)}>{me.level < sel.level ? `Unlocks at level ${sel.level}` : me.coins < sel.price ? `${(sel.price - me.coins).toLocaleString()} more coins needed` : 'Buy'}</button>}</div></Modal>}
  </>;
}
