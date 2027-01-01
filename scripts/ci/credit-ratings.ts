export type RatingSentiment = 'positive' | 'neutral' | 'negative';

export interface AgencyRating {
  agency: string;
  rating: string | null;
  outlook: string | null;
  action: string | null;
  sentiment: RatingSentiment;
  date: string | null;
  url: string;
  note: string;
}

const RATING_TOKEN =
  'AAA|AA\\+|AA-|AA|A\\+|A-|A|BBB\\+|BBB-|BBB|BB\\+|BB-|BB|B\\+|B-|B|C|D';
const OUTLOOK_WORD =
  'Rating Watch Negative|Rating Watch Positive|Watch Negative|Watch Positive|Stable|Positive|Negative';
// Case-insensitive: agency PDFs write "AAA (Stable)" and "AAA/stable".
const RATING_PAIR = new RegExp(
  `(${RATING_TOKEN})\\s*(?:\\/|;|,|\\(|\\s)\\s*(${OUTLOOK_WORD})`,
  'i',
);
// "CRISIL AAA. The outlook remains stable" — the grade and the outlook are
// not always on the same token.
const RATING_THEN_OUTLOOK = new RegExp(
  `(${RATING_TOKEN})\\b[.]?\\s[^.]{0,70}?\\boutlook\\b[^.]{0,40}?\\b(${OUTLOOK_WORD})\\b`,
  'i',
);
const OUTLOOK_PHRASE = new RegExp(
  `\\boutlook\\s+(?:remains|is|revised to|continues to be)\\s+(${OUTLOOK_WORD})\\b|\\b(${OUTLOOK_WORD})\\s+outlook\\b`,
  'i',
);

export function agencyOf(url: string): string {
  if (/crisil/i.test(url)) return 'CRISIL';
  if (/icra/i.test(url)) return 'ICRA';
  if (/careratings/i.test(url)) return 'CARE';
  if (/indiaratings/i.test(url)) return 'India Ratings';
  if (/brickwork/i.test(url)) return 'Brickwork';
  if (/acuite/i.test(url)) return 'Acuite';
  return 'Rating agency';
}

export function sentimentOf(action: string | null, outlook: string | null): RatingSentiment {
  const text = `${action ?? ''} ${outlook ?? ''}`.toLowerCase();
  if (/downgrad|watch negative|outlook negative|negative outlook|issuer not coop|default/.test(text)) return 'negative';
  if (/upgrad|watch positive|outlook positive|positive outlook/.test(text)) return 'positive';
  if (/positive/i.test(outlook ?? '')) return 'positive';
  if (/negative/i.test(outlook ?? '')) return 'negative';
  return 'neutral';
}

function clean(value: string | undefined | null): string | null {
  const text = (value ?? '').replace(/\s+/g, ' ').trim();
  return text || null;
}

function actionOf(text: string): string | null {
  if (/\bdowngrad(?:e|ed|es)\b/i.test(text)) return 'Downgraded';
  if (/\bupgrad(?:e|ed|es)\b/i.test(text)) return 'Upgraded';
  if (/\bre-?affirm(?:s|ed|ing)?\b/i.test(text)) return 'Reaffirmed';
  if (/\baffirm(?:s|ed|ing)?\b/i.test(text)) return 'Affirmed';
  if (/(?:has|have)\s+assigned|assign(?:s|ed)\s+(?:the\s+)?rating/i.test(text)) return 'Assigned';
  if (/\bwithdraw(?:n|s|ing)?\b/i.test(text)) return 'Withdrawn';
  if (/\brevis(?:e|ed|es|ion)\b/i.test(text)) return 'Revised';
  if (/\brating watch|watch (?:positive|negative)/i.test(text)) return 'On watch';
  return null;
}

export function normalizeOutlook(raw: string | null | undefined): string | null {
  const text = (raw ?? '').toLowerCase();
  if (!text) return null;
  if (/watch negative/.test(text)) return 'Watch Negative';
  if (/watch positive/.test(text)) return 'Watch Positive';
  if (/negative/.test(text)) return 'Negative';
  if (/positive/.test(text)) return 'Positive';
  if (/stable/.test(text)) return 'Stable';
  return null;
}

function outlookPhrase(text: string): string | null {
  const match = OUTLOOK_PHRASE.exec(text);
  return normalizeOutlook(match?.[1] ?? match?.[2]);
}

function pickRating(text: string): { rating: string | null; outlook: string | null } {
  const pair = RATING_PAIR.exec(text);
  if (pair) {
    return {
      rating: pair[1]?.toUpperCase() ?? null,
      outlook: normalizeOutlook(pair[2]) ?? outlookPhrase(text),
    };
  }
  const split = RATING_THEN_OUTLOOK.exec(text);
  if (split) {
    return { rating: split[1]?.toUpperCase() ?? null, outlook: normalizeOutlook(split[2]) };
  }
  return { rating: null, outlook: outlookPhrase(text) };
}

/**
 * Keep reading older rationales until both the grade and the outlook are
 * filled. A facility-only update ("refer to the previous rationale") must
 * not hide the AAA/Stable line in the document behind it.
 */
export function absorbRating(current: AgencyRating | null, next: AgencyRating): AgencyRating | null {
  if (!next.rating && !next.outlook && !next.action) return current;
  if (!current) return next;
  const rating = current.rating ?? next.rating;
  const outlook = current.outlook ?? next.outlook;
  const action = current.action ?? next.action;
  const base = current.rating ? current : next;
  return {
    ...base,
    rating,
    outlook,
    action,
    sentiment: sentimentOf(action, outlook),
  };
}

export function ratingSatisfied(item: AgencyRating | null): boolean {
  return Boolean(item?.rating && item.outlook);
}

/** Parse the visible text of a CRISIL/CARE/ICRA rationale page or PDF. */
export function parseRatingDocument(
  agency: string,
  text: string,
  title: string,
  url: string,
  date: string | null = null,
): AgencyRating {
  const body = text.replace(/\s+/g, ' ');
  const rating = pickRating(body);
  const action = actionOf(`${title} ${body.slice(0, 1200)}`);
  const outlook = rating.outlook ?? outlookPhrase(body);
  return {
    agency,
    rating: rating.rating,
    outlook,
    action,
    sentiment: sentimentOf(action, outlook),
    date,
    url,
    note: title.slice(0, 180),
  };
}

export function aggregateSentiment(items: AgencyRating[]): number {
  if (!items.length) return 0;
  const score = items.reduce(
    (sum, item) => sum + (item.sentiment === 'positive' ? 1 : item.sentiment === 'negative' ? -1 : 0),
    0,
  );
  return Math.round((score / items.length) * 100) / 100;
}
