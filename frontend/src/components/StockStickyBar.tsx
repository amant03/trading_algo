import { useEffect } from 'react';
import LivePrice from './LivePrice';
import { cls, fmt, fmtPct } from '../format';
import { topbarCssHeight } from '../lib/stickyTopbar';

export interface StockStickyNavItem {
  id: string;
  label: string;
}

/** Compact stock identity + price + in-page section links that pins below the
 *  top bar once the main stock header scrolls out of view. */
export default function StockStickyBar({
  symbol,
  name,
  price,
  live,
  changePct,
  change,
  navItems,
  activeId,
  onNav,
  visible,
}: {
  symbol: string;
  name: string;
  price?: number | null;
  live: boolean;
  changePct?: number | null;
  change?: number | null;
  navItems: StockStickyNavItem[];
  activeId: string;
  onNav: (id: string) => void;
  visible: boolean;
}) {
  // The top bar wraps on narrow screens, so measure it instead of assuming 46px.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>('.topbar');
    const apply = () => {
      if (!bar) return;
      const root = document.documentElement;
      const zoom = Number.parseFloat(getComputedStyle(root).zoom) || 1;
      const height = topbarCssHeight(bar.getBoundingClientRect().height, zoom);
      if (height > 0) root.style.setProperty('--topbar-h', `${height}px`);
    };
    apply();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    if (bar && observer) observer.observe(bar);
    window.addEventListener('resize', apply);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, []);

  const tone = (changePct ?? 0) >= 0 ? 'up' : 'down';
  const changeText =
    changePct != null && change != null
      ? `${change >= 0 ? '+' : ''}${fmt(change, 2)} (${fmtPct(changePct)})`
      : changePct != null
        ? fmtPct(changePct)
        : '';

  return (
    <div className={cls('stock-sticky-bar', visible && 'show')} aria-hidden={!visible}>
      <div className="stock-sticky-inner">
        <div className="stock-sticky-id">
          <span className="stock-sticky-sym mono">{symbol}</span>
          <span className="stock-sticky-name">{name}</span>
        </div>
        <div className="stock-sticky-price">
          <LivePrice
            quoteKey={symbol}
            price={price}
            live={live}
            prefix="₹"
            className="stock-sticky-px"
          />
          {changeText ? <span className={cls('stock-sticky-chg', tone)}>{changeText}</span> : null}
        </div>
        {navItems.length > 0 && (
          <nav className="stock-sticky-nav" aria-label={`${symbol} overview sections`}>
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={activeId === item.id ? 'on' : ''}
                aria-current={activeId === item.id ? 'location' : undefined}
                onClick={() => onNav(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
