import { useEffect, useRef, useState } from 'react';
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
  const pxRef = useRef<HTMLSpanElement>(null);
  const lastTickId = useRef(0);

  // TradingView-style tick: a soft green/red background flash that fades out,
  // applied by toggling a class on the existing element (no remount flicker,
  // and the price colour eases instead of snapping). Restarting the CSS
  // animation needs a reflow between removing and re-adding the class.
  useEffect(() => {
    if (!tick || tick.id === lastTickId.current) return;
    lastTickId.current = tick.id;
    const el = pxRef.current;
    if (!el) return;
    el.classList.remove('tick-up', 'tick-down');
    void el.offsetWidth;
    el.classList.add(`tick-${tick.dir}`);
  }, [tick]);

  const text = price != null && price > 0 ? `${prefix}${fmt(price, digits)}` : '-';
  return (
    <span className="live-quote">
      <span ref={pxRef} className={cls('live-quote-px', className)}>
        {text}
      </span>
      {showMove && tick && (
        <span className={cls('live-move', tick.dir)} title="Change since the previous quote">
          {tick.delta > 0 ? '+' : ''}
          {fmt(tick.delta, digits)}
        </span>
      )}
    </span>
  );
}
