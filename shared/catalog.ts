import type { Avatar, Car, Mode } from './types.ts';

export type ItemKind = 'species' | 'hair' | 'face' | 'outfit' | 'hat' | 'acc' | 'model' | 'wheels' | 'sticker' | 'skin';
export interface Item { id: string; kind: ItemKind; key: string; name: string; price: number; level: number; group?: string }

const make = (kind: ItemKind, rows: [string, string, number?, number?, string?][]): Item[] =>
  rows.map(([key, name, price = 0, level = 1, group]) => ({ id: `${kind}:${key}`, kind, key, name, price, level, group }));

export const ITEMS: Item[] = [
  ...make('species', [
    ['human', 'Mini Human', 0, 1, 'human'],
    ['cat', 'Cat', 0, 1, 'animal'], ['panda', 'Panda', 0, 1, 'animal'], ['bear', 'Bear', 0, 1, 'animal'],
    ['rabbit', 'Rabbit', 0, 1, 'animal'], ['fox', 'Fox', 0, 1, 'animal'], ['dog', 'Dog', 0, 1, 'animal'],
    ['koala', 'Koala', 250, 2, 'animal'], ['penguin', 'Penguin', 300, 2, 'animal'], ['frog', 'Frog', 300, 3, 'animal'], ['lion', 'Lion', 450, 4, 'animal'],
    ['cyclops', 'Wobble Cyclops', 0, 1, 'monster'], ['fuzzy', 'Fuzzy Horns', 400, 3, 'monster'], ['slime', 'Goo Goblin', 500, 5, 'monster'],
    ['robot', 'Bolt Bot', 0, 1, 'robot'], ['retrobot', 'Retro Bot', 500, 4, 'robot'],
    ['elf', 'Forest Elf', 0, 1, 'fantasy'], ['dragon', 'Baby Dragon', 700, 5, 'fantasy'], ['unicorn', 'Unicorn', 700, 5, 'fantasy'],
  ]),
  ...make('hair', [['none', 'None'], ['short', 'Short'], ['spiky', 'Spiky'], ['bob', 'Bob'], ['long', 'Long'], ['bun', 'Top Bun'], ['curly', 'Curly'], ['afro', 'Afro'], ['pigtails', 'Pigtails', 100, 2], ['mohawk', 'Mohawk', 150, 2]]),
  ...make('face', [['happy', 'Happy'], ['grin', 'Big Grin'], ['cool', 'Smirk'], ['sleepy', 'Sleepy'], ['wow', 'Surprised'], ['wink', 'Wink', 80], ['angry', 'Grumpy', 80], ['tongue', 'Cheeky', 120, 2]]),
  ...make('outfit', [['tee', 'T-Shirt'], ['stripes', 'Striped Top'], ['hoodie', 'Hoodie'], ['overalls', 'Overalls', 150], ['dress', 'Party Dress', 200], ['racer', 'Racing Suit', 250, 2], ['suit', 'Smart Suit', 300, 3], ['astronaut', 'Space Suit', 600, 5], ['wizard', 'Wizard Robe', 650, 6], ['hero', 'Super Hero', 800, 7]]),
  ...make('hat', [['none', 'None'], ['cap', 'Cap'], ['beanie', 'Beanie', 100], ['party', 'Party Hat', 120], ['headphones', 'Headphones', 180], ['cowboy', 'Cowboy Hat', 260, 2], ['helmet', 'Race Helmet', 300, 3], ['wizard', 'Wizard Hat', 400, 4], ['halo', 'Halo', 900, 7], ['crown', 'Royal Crown', 1000, 8]]),
  ...make('acc', [['none', 'None'], ['glasses', 'Round Glasses'], ['bow', 'Bow Tie', 100], ['scarf', 'Scarf', 120], ['shades', 'Cool Shades', 150], ['backpack', 'Backpack', 200, 2], ['cape', 'Cape', 450, 4], ['wings', 'Angel Wings', 900, 7]]),
  ...make('model', [['kart', 'Turbo Kart'], ['bubble', 'Bubble Car'], ['sport', 'Comet GT', 400, 2], ['retro', 'Retro Roadster', 450, 3], ['truck', 'Monster Truck', 700, 4], ['formula', 'Formula Star', 900, 6]]),
  ...make('wheels', [['classic', 'Classic'], ['chrome', 'Chrome', 150], ['star', 'Star Rims', 250, 2], ['neon', 'Neon Glow', 400, 4], ['gold', 'Gold Rims', 800, 7]]),
  ...make('sticker', [['none', 'None'], ['stripe', 'Racing Stripes'], ['star', 'Star', 100], ['heart', 'Heart', 100], ['bolt', 'Lightning', 150], ['flame', 'Flames', 250, 3]]),
  ...make('skin', [['gloss', 'Gloss Paint'], ['matte', 'Matte', 100], ['metal', 'Metallic', 350, 3], ['candy', 'Candy Swirl', 600, 4], ['carbon', 'Carbon Fibre', 700, 5], ['galaxy', 'Galaxy', 900, 6]]),
];
export const ITEM = new Map(ITEMS.map((i) => [i.id, i]));
export const isFree = (id: string) => ITEM.get(id)?.price === 0;

export const SKIN_TONES = ['#ffe0c7', '#f6c9a0', '#e5a977', '#c98554', '#9c6138', '#6f4226', '#4b2c1a'];
export const HAIR_COLORS = ['#2a1d18', '#5b3a22', '#9a5b2c', '#d99b45', '#f4d27a', '#c7402f', '#e86fb5', '#7a4df0', '#2f8bff', '#e8e8f2'];
export const COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#14b8a6', '#2f7bff', '#6d3bf5', '#d946ef', '#f472b6', '#1f2433', '#f5f6ff', '#8b5e3c'];
export const FUR: Record<string, string> = {
  human: '#f6c9a0', elf: '#f6c9a0', cat: '#f7a44c', panda: '#ffffff', bear: '#a86b3c', rabbit: '#f3e3ea', fox: '#f27a2a', dog: '#d9a566', koala: '#9aa4b8', penguin: '#2c3a5e', frog: '#62c554', lion: '#f3b648',
  cyclops: '#8b5cf6', fuzzy: '#2bb8c4', slime: '#7ddc3f', robot: '#a9b8d4', retrobot: '#f06a5d', dragon: '#3fbf7f', unicorn: '#fdf4ff',
};

export const DEFAULT_AVATAR: Avatar = { species: 'human', skin: '#f6c9a0', hair: 'short', hairColor: '#5b3a22', face: 'happy', outfit: 'hoodie', outfitColor: '#6d3bf5', pants: '#2f4a8f', shoes: '#f5f6ff', hat: 'none', acc: 'none', fur: '#f7a44c' };
export const DEFAULT_CAR: Car = { model: 'kart', paint: '#6d3bf5', wheels: 'classic', sticker: 'stripe', skin: 'gloss' };

export interface ModeInfo { id: Mode; name: string; tag: string; blurb: string; min: number; max: number; color: [string, string]; how: string[] }
export const MODES: ModeInfo[] = [
  { id: 'race', name: 'Car Racing', tag: '3D racing', blurb: 'Every 10 seconds the cars stop for a question. The fastest right answers launch hardest.', min: 2, max: 12, color: ['#6d3bf5', '#2f7bff'], how: ['Drive with W A S D or the arrow keys, and jump over oil with Space.', 'Every 10 seconds all cars stop and everyone gets the same question.', 'The faster you answer correctly, the bigger and longer your boost.'] },
  { id: 'classic', name: 'Classic Quiz', tag: 'Quick thinking', blurb: 'Everyone answers together. Speed and streaks win points.', min: 2, max: 40, color: ['#f0468a', '#8b3df0'], how: ['Answer fast for up to 1000 points.', 'Keep a streak going for bonus points.', 'The highest score wins.'] },
  { id: 'tower', name: 'Tower Defence', tag: 'Strategy', blurb: 'Earn energy from answers, build towers and hold your base.', min: 2, max: 12, color: ['#16a37b', '#2f7bff'], how: ['Answer correctly to earn energy.', 'Tap a tile to build, or tap a tower to upgrade it.', 'Survive all 12 waves with the best score.'] },
  { id: 'gold', name: 'Gold Quest', tag: 'Luck and nerve', blurb: 'Right answers open chests. Find gold, or steal it.', min: 2, max: 40, color: ['#f59e0b', '#ef5a3c'], how: ['Answer correctly, then choose one of three chests.', 'Chests can double, steal or lose gold.', 'Reach gold targets to unlock treasures.'] },
  { id: 'pets', name: 'Pet Collector', tag: 'Collecting', blurb: 'Earn tokens, hatch eggs and keep every pet you find.', min: 2, max: 40, color: ['#ec4899', '#f59e0b'], how: ['Answer correctly to earn tokens.', 'Spend tokens on eggs. Better eggs hatch rarer pets.', 'Three of a kind gives a bonus. The most pet power wins.'] },
  { id: 'battle', name: 'Battle Quiz', tag: 'Arena', blurb: 'Answer right, then attack, shield or heal in the arena.', min: 2, max: 8, color: ['#ef4444', '#8b3df0'], how: ['Answer correctly to earn a move.', 'Pick attack, shield or heal. Faster answers hit harder.', 'Be the last one standing.'] },
  { id: 'survival', name: 'Classic Survival', tag: 'No mistakes', blurb: 'Three hearts each. Keep answering to stay in.', min: 2, max: 40, color: ['#0ea5b7', '#6d3bf5'], how: ['Everyone starts with three hearts.', 'A wrong or missing answer costs one heart.', 'The last player with hearts wins.'] },
  { id: 'speed', name: 'Speed Quiz', tag: 'Against the clock', blurb: 'Answer as many as you can before time runs out.', min: 2, max: 40, color: ['#2f7bff', '#14c8b0'], how: ['Go through questions at your own pace.', 'Wrong answers freeze you for a moment.', 'The most points at the buzzer wins.'] },
];
export const MODE = Object.fromEntries(MODES.map((m) => [m.id, m])) as Record<Mode, ModeInfo>;

// ---- Tower defence ----
export const TD_W = 12, TD_H = 8;
export const TD_PATH: [number, number][] = [[-1, 1], [3, 1], [3, 5], [6, 5], [6, 2], [9, 2], [9, 6], [12, 6]];
export const TD_LEN = TD_PATH.slice(1).reduce((s, p, i) => s + Math.abs(p[0] - TD_PATH[i][0]) + Math.abs(p[1] - TD_PATH[i][1]), 0);
/** Position and heading at a distance along the enemy path. */
export function tdPos(d: number): [number, number, number] {
  for (let i = 1; i < TD_PATH.length; i++) {
    const [ax, ay] = TD_PATH[i - 1], [bx, by] = TD_PATH[i], l = Math.abs(bx - ax) + Math.abs(by - ay);
    if (d <= l) { const k = d / l; return [ax + (bx - ax) * k, ay + (by - ay) * k, Math.atan2(bx - ax, by - ay)]; }
    d -= l;
  }
  return [12, 6, Math.PI / 2];
}
export const TD_BLOCKED = new Set<string>();
for (let d = 0; d <= TD_LEN; d += 0.5) { const [x, y] = tdPos(d); TD_BLOCKED.add(`${Math.round(x)},${Math.round(y)}`); }
export interface TowerDef { key: string; name: string; cost: number; dmg: number; rate: number; range: number; color: string; desc: string; splash?: number; slow?: number }
export const TOWERS: TowerDef[] = [
  { key: 'blaster', name: 'Blaster', cost: 60, dmg: 9, rate: 0.45, range: 2.4, color: '#2f7bff', desc: 'Quick, steady shots' },
  { key: 'frost', name: 'Frost', cost: 80, dmg: 4, rate: 0.7, range: 2.2, color: '#5fd4f5', desc: 'Slows enemies', slow: 0.5 },
  { key: 'cannon', name: 'Cannon', cost: 120, dmg: 24, rate: 1.5, range: 2.6, color: '#f97316', desc: 'Hits a whole group', splash: 1.1 },
  { key: 'laser', name: 'Laser', cost: 160, dmg: 46, rate: 1.7, range: 4.2, color: '#d946ef', desc: 'Long range, heavy hit' },
];
export const TD_WAVES = 12;
export const ENEMIES = {
  grunt: { hp: 26, speed: 1.15, r: 0.3, color: '#8b5cf6', dmg: 1 }, fast: { hp: 17, speed: 2, r: 0.24, color: '#f472b6', dmg: 1 },
  tank: { hp: 90, speed: 0.75, r: 0.42, color: '#ef4444', dmg: 3 }, boss: { hp: 520, speed: 0.6, r: 0.6, color: '#1f2433', dmg: 8 },
} as const;
export type EnemyKind = keyof typeof ENEMIES;

// ---- Pets ----
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export const RARITY_COLOR: Record<Rarity, string> = { common: '#5f8bb0', rare: '#2f7bff', epic: '#a63df0', legendary: '#e08a00' };
export interface Pet { id: string; name: string; species: string; color: string; rarity: Rarity; power: number }
const POWER: Record<Rarity, number> = { common: 10, rare: 30, epic: 80, legendary: 200 };
export const PETS: Pet[] = ([
  ['marmalade', 'Marmalade', 'cat', '#f7a44c', 'common'], ['biscuit', 'Biscuit', 'dog', '#d9a566', 'common'], ['clover', 'Clover', 'rabbit', '#f3e3ea', 'common'], ['pebble', 'Pebble', 'koala', '#9aa4b8', 'common'], ['lily', 'Lilypad', 'frog', '#62c554', 'common'], ['cocoa', 'Cocoa', 'bear', '#8a5530', 'common'],
  ['bamboo', 'Bamboo', 'panda', '#ffffff', 'rare'], ['ember', 'Ember', 'fox', '#f2572a', 'rare'], ['waddles', 'Waddles', 'penguin', '#2c3a5e', 'rare'], ['mango', 'Mango', 'lion', '#f3b648', 'rare'],
  ['inky', 'Inky', 'cyclops', '#4f46e5', 'epic'], ['sprocket', 'Sprocket', 'robot', '#7fd6ff', 'epic'], ['gloop', 'Gloop', 'slime', '#7ddc3f', 'epic'], ['yeti', 'Frosty', 'fuzzy', '#bfe8ff', 'epic'],
  ['stardust', 'Stardust', 'unicorn', '#ffd9f6', 'legendary'], ['cinder', 'Cinder', 'dragon', '#ef4444', 'legendary'],
] as [string, string, string, string, Rarity][]).map(([id, name, species, color, rarity]) => ({ id, name, species, color, rarity, power: POWER[rarity] }));
export const PET = new Map(PETS.map((p) => [p.id, p]));
export interface Egg { key: string; name: string; cost: number; color: string; odds: Record<Rarity, number> }
export const EGGS: Egg[] = [
  { key: 'meadow', name: 'Meadow Egg', cost: 20, color: '#8ad86a', odds: { common: 78, rare: 19, epic: 3, legendary: 0 } },
  { key: 'crystal', name: 'Crystal Egg', cost: 50, color: '#5fb8ff', odds: { common: 35, rare: 48, epic: 15, legendary: 2 } },
  { key: 'cosmic', name: 'Cosmic Egg', cost: 110, color: '#a855f7', odds: { common: 0, rare: 42, epic: 44, legendary: 14 } },
];
export function petScore(pets: Record<string, number>) {
  let s = 0;
  for (const [id, n] of Object.entries(pets)) { const p = PET.get(id); if (p) s += p.power * (n + 2 * Math.floor(n / 3)); }
  return s;
}
export const TREASURES = [{ at: 100, name: 'Bronze Chalice' }, { at: 300, name: 'Silver Compass' }, { at: 700, name: 'Golden Mask' }, { at: 1500, name: 'Star Diamond' }];

// ---- Progression ----
export const ACHIEVEMENTS = [
  { key: 'first_game', name: 'First Steps', desc: 'Finish your first game', coins: 50 },
  { key: 'first_win', name: 'Winner!', desc: 'Win a multiplayer game', coins: 100 },
  { key: 'ten_wins', name: 'Champion', desc: 'Win 10 multiplayer games', coins: 300 },
  { key: 'racer', name: 'Pole Position', desc: 'Win a multiplayer race', coins: 150 },
  { key: 'perfect', name: 'Flawless', desc: 'Get every answer right with 5 or more questions', coins: 150 },
  { key: 'hundred', name: 'Brainiac', desc: 'Answer 100 questions correctly', coins: 250 },
  { key: 'creator', name: 'Quiz Maker', desc: 'Publish a public quiz', coins: 100 },
  { key: 'social', name: 'Better Together', desc: 'Finish a game with a friend', coins: 100 },
  { key: 'level5', name: 'Rising Star', desc: 'Reach level 5', coins: 200 },
  { key: 'level10', name: 'Superstar', desc: 'Reach level 10', coins: 500 },
  { key: 'all_modes', name: 'Explorer', desc: 'Play all 8 game modes', coins: 400 },
  { key: 'pets8', name: 'Pet Parent', desc: 'Collect 8 different pets', coins: 200 },
];
export const CHALLENGES = [
  { key: 'play2', name: 'Play 2 games', goal: 2, xp: 60, coins: 40, stat: 'games' }, { key: 'correct15', name: 'Answer 15 questions correctly', goal: 15, xp: 80, coins: 50, stat: 'correct' },
  { key: 'race1', name: 'Finish a car race', goal: 1, xp: 70, coins: 50, stat: 'race' }, { key: 'win1', name: 'Win a multiplayer game', goal: 1, xp: 100, coins: 80, stat: 'win' },
  { key: 'strategy1', name: 'Play Tower Defence or Gold Quest', goal: 1, xp: 70, coins: 45, stat: 'strategy' }, { key: 'correct30', name: 'Answer 30 questions correctly', goal: 30, xp: 130, coins: 90, stat: 'correct' },
  { key: 'pets1', name: 'Play Pet Collector', goal: 1, xp: 60, coins: 45, stat: 'pets' },
];
export const DAILY_COINS = [40, 60, 80, 100, 130, 160, 250];

/** A random look built only from free items, so new players do not all start out identical. */
export function randomLook(): { avatar: Avatar; car: Car } {
  const pick = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)], free = (k: ItemKind) => pick(ITEMS.filter((i) => i.kind === k && i.price === 0)).key, species = free('species'), bright = COLORS.slice(0, 9), paint = pick(bright);
  return { avatar: { species, skin: pick(SKIN_TONES), hair: free('hair'), hairColor: pick(HAIR_COLORS.slice(0, 6)), face: free('face'), outfit: free('outfit'), outfitColor: pick(bright), pants: pick(['#2f4a8f', '#1f2433', '#5d4a8a', '#7a5a3a']), shoes: pick(['#f5f6ff', '#ef4444', '#1f2433']), hat: 'none', acc: 'none', fur: FUR[species] }, car: { ...DEFAULT_CAR, model: free('model'), paint } };
}
