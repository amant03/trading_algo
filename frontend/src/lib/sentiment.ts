// Deterministic headline tone (no LLM, no key): whole-word keyword scoring
// with basic negation. ONE shared implementation — used by the UI badges
// (NewsFeed, NewsSentimentSummary, Dashboard), the AI pattern scan (ai.ts),
// and the paper-daily news fuse, so a headline can never get opposite labels
// from two engines on the same page (issues.md H6/C13).
//
// Matching rules:
//  - leading word boundary: "wins" must not fire inside "twins", but plurals
//    and stems ("profits", "profitable") still count;
//  - negation flips: "profit warning" is bearish, "loss narrowed" is bullish;
//  - the fuse/badges use the NET score, the AI scan counts both sides.

export type SentLabel = 'bullish' | 'bearish' | 'neutral';

export const BULL_WORDS = [
  'surge', 'surged', 'surges', 'surging', 'rally', 'rallies', 'rallied', 'jump', 'jumps', 'jumped',
  'soar', 'soars', 'soared', 'record', 'profits', 'profit', 'beats', 'beat', 'upgrade', 'upgrades',
  'upgraded', 'outperform', 'buyback', 'dividend', 'bonus', 'split', 'approval', 'approves', 'approved',
  'wins', 'bags', 'breakout', 'growth', 'grows', 'doubles', 'triples', 'multibagger', 'hits high',
  'all-time high', '52-week high', 'order win', 'deal win', 'turnaround', 'bullish',
];

export const BEAR_WORDS = [
  'fall', 'falls', 'fell', 'falling', 'drop', 'drops', 'dropped', 'dropping', 'plunge', 'plunged',
  'crash', 'crashed', 'loss', 'losses', 'misses', 'missed', 'downgrade', 'downgraded', 'downgrades',
  'selloff', 'sell-off', 'fraud', 'scam', 'probe', 'raid', 'raided', 'default', 'bankrupt',
  'penalty', 'fined', 'fine', 'fire', 'strike', 'recall', 'weak', 'slump', 'slumps', 'slumped',
  'sinks', 'sink', 'tumble', 'tumbles', 'tumbled', 'concern', 'warning', 'warns', 'cuts', 'cut',
  'fires', 'layoff', 'layoffs', 'scam', 'bearish', 'all-time low', '52-week low', 'crisis',
];

/** A profit/earnings warning reads as the OPPOSITE of the word "profit". */
const NEGATED_BULL =
  /\b(?:profit|earnings|quarterly)\s+warn(?:s|ed|ing)?\b|\bwarn(?:s|ed|ing)?\s+of\s+(?:a\s+)?(?:profit|earnings)\b|\bgrowth\s+(?:slows?|slowing|drops?|falls?|cools?)\b/;

/** A narrowing loss is good news, not a loss negative. */
const NARROWING_LOSS =
  /\b(?:net\s+)?loss(?:es)?\s+(?:narrowed|narrowing|reduced|cut|shrank|fell|halved)\b|\bnarrow(?:ed|ing)\s+(?:the\s+)?(?:net\s+)?loss/;

/** Leading word boundary only — see matching rules above. */
function hits(titleLower: string, word: string): boolean {
  return new RegExp(`\\b${word}`).test(titleLower);
}

export interface HeadlineTone {
  bull: boolean;
  bear: boolean;
}

/** Both-sides view for counting flows (AI pattern scan). Negation flips first. */
export function headlineTone(title: string): HeadlineTone {
  const t = (title ?? '').toLowerCase();
  if (NEGATED_BULL.test(t)) return { bull: false, bear: true };
  if (NARROWING_LOSS.test(t)) return { bull: true, bear: false };
  return {
    bull: BULL_WORDS.some((w) => hits(t, w)),
    bear: BEAR_WORDS.some((w) => hits(t, w)),
  };
}

/** Net score (+bull −bear) for badges and the trading fuse. Negation forces ±1. */
export function headlineScore(title: string): number {
  const t = (title ?? '').toLowerCase();
  if (NEGATED_BULL.test(t)) return -1;
  if (NARROWING_LOSS.test(t)) return 1;
  let score = 0;
  for (const w of BULL_WORDS) if (hits(t, w)) score += 1;
  for (const w of BEAR_WORDS) if (hits(t, w)) score -= 1;
  return score;
}

export function classifySentiment(title: string): SentLabel {
  const score = headlineScore(title);
  if (score > 0) return 'bullish';
  if (score < 0) return 'bearish';
  return 'neutral';
}
