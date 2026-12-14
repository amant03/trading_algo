import { create } from 'zustand';

const KEY = 'tradealgo.learn.progress.v2';
const LEGACY_KEY = 'tradealgo.learn.progress.v1';

interface Saved {
  read: Record<string, true>;
  picks: Record<string, number>;
  bookmarks: Record<string, true>;
  practice: Record<string, true>;
  last: string | null;
}

interface LearnState extends Saved {
  markRead: (id: string, read: boolean) => void;
  pick: (questionId: string, choice: number) => void;
  bookmark: (id: string, on: boolean) => void;
  togglePractice: (id: string, on: boolean) => void;
  touch: (id: string) => void;
  reset: () => void;
}

const empty = (): Saved => ({ read: {}, picks: {}, bookmarks: {}, practice: {}, last: null });

function cleanRead(value: unknown): Record<string, true> {
  const out: Record<string, true> = {};
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === true && k.includes('/')) out[k] = true;
    }
  }
  return out;
}

function cleanPicks(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === 'number' && v >= 0 && v <= 3) out[k] = v;
    }
  }
  return out;
}

function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Saved>;
    return {
      read: cleanRead(parsed.read),
      picks: cleanPicks(parsed.picks),
      bookmarks: cleanRead(parsed.bookmarks),
      practice: cleanRead(parsed.practice),
      last: typeof parsed.last === 'string' ? parsed.last : null,
    };
  } catch {
    return null;
  }
}

function load(): Saved {
  try {
    return parseSaved(localStorage.getItem(KEY)) ?? parseSaved(localStorage.getItem(LEGACY_KEY)) ?? empty();
  } catch {
    return empty();
  }
}

function save(s: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private mode or a full disk — progress lasts until reload
  }
}

export const useLearn = create<LearnState>((set, get) => ({
  ...load(),
  markRead: (id, on) => {
    const read = { ...get().read };
    if (on) read[id] = true;
    else delete read[id];
    const next = { read, picks: get().picks, bookmarks: get().bookmarks, practice: get().practice, last: id };
    save(next);
    set(next);
  },
  pick: (questionId, choice) => {
    const picks = { ...get().picks, [questionId]: choice };
    const next = { read: get().read, picks, bookmarks: get().bookmarks, practice: get().practice, last: get().last };
    save(next);
    set(next);
  },
  bookmark: (id, on) => {
    const bookmarks = { ...get().bookmarks };
    if (on) bookmarks[id] = true;
    else delete bookmarks[id];
    const next = { read: get().read, picks: get().picks, bookmarks, practice: get().practice, last: get().last };
    save(next);
    set(next);
  },
  togglePractice: (id, on) => {
    const practice = { ...get().practice };
    if (on) practice[id] = true;
    else delete practice[id];
    const next = { read: get().read, picks: get().picks, bookmarks: get().bookmarks, practice, last: get().last };
    save(next);
    set(next);
  },
  touch: (id) => {
    if (get().last === id) return;
    const next = { read: get().read, picks: get().picks, bookmarks: get().bookmarks, practice: get().practice, last: id };
    save(next);
    set(next);
  },
  reset: () => {
    const next = empty();
    save(next);
    set(next);
  },
}));

export function questionId(chapterId: string, index: number): string {
  return `${chapterId}#${index}`;
}

export function practiceId(chapterId: string, index: number): string {
  return `${chapterId}#practice${index}`;
}

/** True when every question in the chapter has been answered correctly. */
export function quizPassed(picks: Record<string, number>, chapterId: string, answers: number[]): boolean {
  return answers.length > 0 && answers.every((answer, i) => picks[questionId(chapterId, i)] === answer);
}

export function quizScore(picks: Record<string, number>, chapterId: string, answers: number[]): number {
  return answers.filter((answer, i) => picks[questionId(chapterId, i)] === answer).length;
}
