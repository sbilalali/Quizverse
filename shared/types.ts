export type Category = 'Mathematics' | 'Science' | 'English' | 'Geography' | 'History' | 'General knowledge' | 'Gaming' | 'Sports' | 'Random fun';
export const CATEGORIES: Category[] = ['Mathematics', 'Science', 'English', 'Geography', 'History', 'General knowledge', 'Gaming', 'Sports', 'Random fun'];
/** Short names for the subject bar. */
export const SUBJECTS: Record<Category, string> = { Mathematics: 'Maths', Science: 'Science', English: 'English', Geography: 'Geography', History: 'History', 'General knowledge': 'General', Gaming: 'Gaming', Sports: 'Sports', 'Random fun': 'Random fun' };
/** A room can use a whole subject instead of one quiz: `subject:Science`. */
export const subjectOf = (id: string | null): Category | null => { const c = id?.startsWith('subject:') ? (id.slice(8) as Category) : null; return c && CATEGORIES.includes(c) ? c : null; };
export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export interface Question { id: string; type: 'choice' | 'truefalse'; text: string; image?: string; options: string[]; correct: number; time: number }
export interface QuizMeta {
  id: string; title: string; description: string; category: Category; difficulty: Difficulty;
  visibility: 'public' | 'private'; status: 'draft' | 'published'; plays: number;
  questionCount: number; owner: { id: string; username: string }; created: number; updated: number;
}
export interface Quiz extends QuizMeta { questions: Question[] }

export interface Avatar {
  species: string; skin: string; hair: string; hairColor: string; face: string;
  outfit: string; outfitColor: string; pants: string; shoes: string; hat: string; acc: string; fur: string;
}
export interface Car { model: string; paint: string; wheels: string; sticker: string; skin: string }

export interface PublicUser {
  id: string; username: string; guest: boolean; xp: number; level: number; wins: number; games: number;
  avatar: Avatar; car: Car; picture: string | null; bio: string;
}
export interface Settings {
  theme: 'light' | 'dark'; bg: string; music: number; sfx: number; sound: boolean; lang: 'en' | 'es' | 'fr' | 'de';
  notifyInvites: boolean; notifyFriends: boolean;
  profileVisibility: 'public' | 'friends'; allowRequests: boolean; showOnline: boolean; showOnBoards: boolean;
}
export interface Me extends PublicUser { coins: number; owned: string[]; settings: Settings; streak: number; dailyReady: boolean }
export const DEFAULT_SETTINGS: Settings = {
  theme: 'light', bg: '', music: 0.35, sfx: 0.7, sound: true, lang: 'en', notifyInvites: true, notifyFriends: true,
  profileVisibility: 'public', allowRequests: true, showOnline: true, showOnBoards: true,
};

export type Mode = 'race' | 'classic' | 'tower' | 'gold' | 'pets' | 'battle' | 'survival' | 'speed';
export interface RoomSettings { mode: Mode; quizId: string | null; quizTitle: string; questions: number; minutes: number; track: string; laps: number }
export interface RoomPlayer { id: string; name: string; level: number; avatar: Avatar; car: Car; ready: boolean; connected: boolean; emote?: string; emoteAt?: number }
export interface ResultRow { id: string; name: string; avatar: Avatar; car: Car; rank: number; score: number; label: string; correct: number; total: number; xp: number; coins: number; friendBonus: boolean; unlocked: string[] }
export interface RoomState {
  pin: string; hostId: string; phase: 'lobby' | 'playing' | 'results'; players: RoomPlayer[]; settings: RoomSettings;
  results: ResultRow[] | null; practice: boolean;
}

/** A question as players see it. `correct` only appears once the server reveals it. */
export interface LiveQuestion { key: number; text: string; image?: string; options: string[]; startsAt: number; endsAt: number; correct?: number; counts?: number[] }

export const levelOf = (xp: number) => Math.floor((1 + Math.sqrt(1 + (8 * xp) / 100)) / 2);
export const xpForLevel = (l: number) => 50 * l * (l - 1);
