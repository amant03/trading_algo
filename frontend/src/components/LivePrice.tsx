import { useState } from 'react';
import { fmt, cls } from '../format';

export interface QuoteTick {
  id: number;
  delta: number;
  dir: 'up' | 'down';
}

interface SeenQuote {
  key: string;
  price: number;
  tick: QuoteTick | null;
}

/**
 * Remember the previous live print for this quote and report the move.
 * The first print only sets a baseline, so a page load does not look like a tick.
 */
export function useQuoteTick(quoteKey: string, price: number | null | undefined, live: boolean): QuoteTick | null {
  const [seen, setSeen] = useState<SeenQuote | null>(null);
  const priced = live && price != null && price > 0 && Number.isFinite(price);
  if (!priced) return seen && seen.key === quoteKey ? seen.tick : null;
  if (!seen || seen.key !== quoteKey) {
    setSeen({ key: quoteKey, price, tick: null });
    return null;
  }
  if (seen.price !== price) {
    const delta = price - seen.price;
    const tick: QuoteTick = { id: Date.now(), delta, dir: delta > 0 ? 'up' : 'down' };
    setSeen({ key: quoteKey, price, tick });
    return tick;
  }
  return seen.tick;
}

export default function LivePrice({
  quoteKey,
  price,
  live = true,
  digits = 2,
  showMove = false,
  className,
  prefix = '',
}: {
  quoteKey: string;
  price: number | null | undefined;
  /** False while the number is a fallback (analysis file, base price) rather than a quote. */
  live?: boolean;
  digits?: number;
  /** Keep the last quote-to-quote change beside the price. */
  showMove?: boolean;
  className?: string;
  prefix?: string;
}) {
  const tick = useQuoteTick(quoteKey, price, live);
  const text = price != null && price > 0 ? `${prefix}${fmt(price, digits)}` : '-';
  return (
    <span className="live-quote">
      <span key={tick?.id ?? 'base'} className={cls('live-quote-px', className, tick && `tick-${tick.dir}`)}>
        {text}
      </span>
      {showMove && tick && (
        <span className={cls('live-move', tick.dir)} title="Change since the previous quote" aria-live="polite">
          {tick.dir === 'up' ? '▲' : '▼'} {tick.delta > 0 ? '+' : ''}{fmt(tick.delta, digits)}
        </span>
      )}
    </span>
  );
}
