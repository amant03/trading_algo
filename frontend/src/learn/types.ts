export type Level = 'Beginner' | 'Intermediate' | 'Advanced';

export type CalloutTone = 'key' | 'try' | 'warn' | 'note';

export type BarTone = 'up' | 'down' | 'amber' | 'neutral';

export interface PayoffPoint {
  /** Underlying price. */
  x: number;
  /** Strategy profit/loss in ₹ for one lot, before costs. */
  y: number;
}

export interface BarDatum {
  label: string;
  value: number;
  /** Pre-formatted value shown at the end of the bar. Defaults to the number. */
  display?: string;
  tone?: BarTone;
}

export interface CandleDatum {
  open: number;
  high: number;
  low: number;
  close: number;
}

export type Block =
  | { kind: 'p'; text: string }
  | { kind: 'h'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'note'; text: string }
  | { kind: 'callout'; tone: CalloutTone; title: string; text: string }
  | { kind: 'example'; title: string; lines: string[] }
  | { kind: 'formula'; title?: string; lines: string[] }
  | { kind: 'table'; title?: string; headers: string[]; rows: string[][] }
  | { kind: 'steps'; title?: string; items: string[] }
  | { kind: 'checklist'; title?: string; items: string[] }
  | { kind: 'bars'; title: string; unit?: string; bars: BarDatum[] }
  | { kind: 'payoff'; title: string; xLabel: string; yLabel: string; points: PayoffPoint[]; note?: string }
  | { kind: 'candles'; title: string; candles: CandleDatum[]; note?: string };

export interface QuizQ {
  prompt: string;
  choices: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  why: string;
}

export interface ChapterLink {
  to: string;
  label: string;
}

export interface GlossaryTerm {
  term: string;
  definition: string;
}

export interface Chapter {
  slug: string;
  title: string;
  /** One sentence that says why this chapter exists. */
  strap: string;
  minutes: number;
  /** What the reader will be able to do afterwards. */
  outcomes: string[];
  blocks: Block[];
  /** Closing lines the reader should remember without scrolling back. */
  takeaways: string[];
  terms?: GlossaryTerm[];
  /** Hands-on tasks, usually in this terminal or on paper. */
  practice?: string[];
  sources?: ChapterLink[];
  quiz: QuizQ[];
  related?: ChapterLink[];
}

export interface ModuleProject {
  title: string;
  description: string;
  href?: string;
}

export interface Module {
  slug: string;
  title: string;
  blurb: string;
  level: Level;
  /** What changes for the reader by the end of the module. */
  outcome: string;
  /** Module slugs that make this one easier (empty for the entry module). */
  prereqs: string[];
  project: ModuleProject;
  chapters: Chapter[];
}

export interface LearningPath {
  slug: string;
  title: string;
  blurb: string;
  audience: string;
  moduleSlugs: string[];
}
