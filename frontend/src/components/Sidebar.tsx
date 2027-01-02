import { Link, useLocation } from 'react-router-dom';
import { fmt, fmtPct } from '../format';
import { useLive } from '../ws';
import Icon, { type IconName } from './Icon';

interface Item {
  to: string;
  label: string;
  icon: IconName;
  match?: (pathname: string) => boolean;
  search?: string;
}

const WORKSPACE: Item[] = [
  { to: '/', label: 'Home', icon: 'home', match: (p) => p === '/' },
  { to: '/insights', label: 'Market insights', icon: 'insights' },
  { to: '/screener', label: 'Screener', icon: 'screener' },
  {
    to: '/sectors',
    label: 'Sectors',
    icon: 'sectors',
    match: (p) => p === '/sectors' || p.startsWith('/sector/'),
  },
  { to: '/learn', label: 'Learn', icon: 'learn', match: (p) => p === '/learn' || p.startsWith('/learn/') },
  { to: '/paper', search: '?tab=paper', label: 'Paper Trades', icon: 'paper' },
];

const TOOLS: Item[] = [
  { to: '/watchlist', label: 'Watchlist', icon: 'watchlist' },
  { to: '/portfolio', label: 'Portfolio', icon: 'portfolio' },
  { to: '/compare', label: 'Compare', icon: 'compare' },
  { to: '/technical-charts', label: 'Technical charts', icon: 'charts' },
  { to: '/data-health', label: 'Data health', icon: 'health' },
];

function isActive(item: Item, pathname: string): boolean {
  if (item.match) return item.match(pathname);
  if (item.to === '/paper') return pathname === '/paper';
  return pathname === item.to;
}

export default function Sidebar({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  const location = useLocation();
  const overview = useLive((state) => state.overview);
  const index = overview?.index;
  const hasIndex = Boolean(index && index.price > 0);
  const up = (index?.changePct ?? 0) >= 0;

  const renderItem = (item: Item) => {
    const active = isActive(item, location.pathname);
    return (
      <Link
        key={`${item.to}${item.search ?? ''}`}
        to={`${item.to}${item.search ?? ''}`}
        className={`sidebar-link${active ? ' is-active' : ''}`}
        aria-current={active ? 'page' : undefined}
      >
        <Icon name={item.icon} size={18} />
        <span>{item.label}</span>
        {item.to === '/insights' && <span className="sidebar-link-dot" aria-hidden="true" />}
      </Link>
    );
  };

  return (
    <aside className={`app-sidebar${open ? '' : ' is-closed'}`} aria-label="Workspace" aria-hidden={!open}>
      <div className="sidebar-head">
        <Link to="/" className="sidebar-brand" aria-label="TradeAlgo home" tabIndex={open ? undefined : -1}>
          <span className="sidebar-logo">
            <Icon name="activity" size={22} strokeWidth={2.2} />
          </span>
          <span className="sidebar-brand-copy">
            <strong>TradeAlgo</strong>
            <small>Market research desk</small>
          </span>
        </Link>
        <button
          type="button"
          className="sidebar-collapse"
          onClick={onToggle}
          aria-label="Hide navigation"
          title="Hide navigation"
          tabIndex={open ? undefined : -1}
        >
          <Icon name="chevronsLeft" size={17} />
        </button>
      </div>

      <Link to="/insights" className="sidebar-ledger">
        <span className="sidebar-ledger-head">
          <span className="sidebar-ledger-title">
            <span className={`sidebar-status-dot${hasIndex ? ' is-live' : ''}`} aria-hidden="true" />
            Market snapshot
          </span>
          <Icon name="chevronDown" size={14} />
        </span>
        <span className="sidebar-ledger-row">
          <span className="sidebar-ledger-name">Nifty 50</span>
          <strong className="sidebar-ledger-price">
            {hasIndex ? `₹${fmt(index!.price)}` : '—'}
          </strong>
          {hasIndex && index?.changePct != null ? (
            <em className={up ? 'up' : 'down'}>{fmtPct(index!.changePct)}</em>
          ) : (
            <em>—</em>
          )}
        </span>
      </Link>

      <nav className="sidebar-nav" aria-label="Workspace sections">
        <span className="sidebar-label">Workspace</span>
        {WORKSPACE.map(renderItem)}
        <span className="sidebar-label sidebar-label-tools">Tools</span>
        {TOOLS.map(renderItem)}
      </nav>

      <div className="sidebar-foot">
        <div className="sidebar-promo">
          <span className="sidebar-promo-icon" aria-hidden="true">
            <Icon name="sparkles" size={18} />
          </span>
          <strong>Read the market clearly</strong>
          <p>Breadth, movers, flows and sector leadership in one calm view.</p>
          <Link to="/insights" className="sidebar-promo-btn">
            Open Market insights
            <Icon name="arrowRight" size={15} />
          </Link>
        </div>
      </div>
    </aside>
  );
}
