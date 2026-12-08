import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLive, type FeedMode } from '../ws';
import { useAuth } from '../auth';
import { fmtTime, timeAgo } from '../format';
import StockSearch from './StockSearch';

/** Keep the primary analysis path up front; the two signature paper features
 *  are direct links rather than tabs hidden behind Paper Lab. */
const NAV: { to: string; label: string; search?: string }[] = [
  { to: '/', label: 'Home' },
  { to: '/insights', label: 'Insights' },
  { to: '/sectors', label: 'Sectors' },
  { to: '/screener', label: 'Screener' },
  { to: '/learn', label: 'Learn' },
  { to: '/paper', search: '?tab=paper', label: 'Paper Trades' },
  { to: '/paper', search: '?tab=brain', label: 'Bot Brain' },
  { to: '/watchlist', label: 'Watchlist' },
];

const MODE_LABEL: Record<FeedMode, string> = {
  live: 'LIVE',
  relay: 'LIVE (DELAYED)',
  polling: 'UPDATING',
  snapshot: 'DELAYED DATA',
  offline: 'OFFLINE',
};

const MODE_COLOR: Record<FeedMode, { fg: string; bg: string; dot: string }> = {
  live: { fg: 'var(--up)', bg: 'rgba(0,184,119,0.08)', dot: 'var(--up)' },
  relay: { fg: 'var(--up)', bg: 'rgba(0,184,119,0.08)', dot: 'var(--up)' },
  polling: { fg: 'var(--amber)', bg: 'rgba(255,179,71,0.08)', dot: 'var(--amber)' },
  snapshot: { fg: 'var(--accent2)', bg: 'color-mix(in srgb, var(--accent2) 8%, transparent)', dot: 'var(--accent2)' },
  offline: { fg: 'var(--down)', bg: 'rgba(255,92,92,0.08)', dot: 'var(--down)' },
};

const MODE_HINT: Record<FeedMode, string> = {
  live: 'WebSocket stream connected to the backend',
  relay: 'Live NSE quotes with a short delay — strategy data from the last published snapshot',
  polling: 'Backend reachable over REST — refreshing every 4s',
  snapshot: 'No live backend — showing the last published data snapshot',
  offline: 'No backend and no snapshot available',
};

/** Isolated so the 1s tick never re-renders the nav. Always IST — this is an NSE product. */
function Clock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="mono muted" style={{ fontSize: 12 }} title="Indian Standard Time">
      {fmtTime(now)} IST
    </span>
  );
}

export default function Topbar() {
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const home = location.pathname === '/';

  const color = MODE_COLOR[mode];
  const hint =
    mode === 'snapshot' && snapshotAt
      ? `${MODE_HINT.snapshot} — updated ${timeAgo(snapshotAt)}`
      : MODE_HINT[mode];

  return (
    <header className={`topbar${home ? ' topbar-home' : ''}`}>
      <Link to="/" className="brand">
        <div className="brand-mark">TA</div>
        <div>
          <div className="brand-name">
            TRADE <em>ALGO</em>
          </div>
          <div className="brand-sub">Indian stock insights</div>
        </div>
      </Link>
      <nav className="nav">
        {NAV.map((n) => (
          <NavLink
            key={`${n.to}${n.search ?? ''}`}
            to={`${n.to}${n.search ?? ''}`}
            end={n.to === '/'}
            className={({ isActive }) => {
              // NavLink matches pathname, not search params. The two Paper
              // destinations share a route, so distinguish their selected tab.
              // The league is the default tab, so it also owns `/paper` itself.
              if (n.to === '/paper' && n.search) {
                if (location.pathname !== n.to) return '';
                const tab = new URLSearchParams(location.search).get('tab');
                if (n.search === '?tab=paper') return !tab || tab === 'paper' || tab === 'live' || tab === 'legacy' ? 'active' : '';
                return tab === 'brain' ? 'active' : '';
              }
              return isActive && location.pathname !== '/paper' ? 'active' : '';
            }}
          >
            {n.label}
          </NavLink>
        ))}
      </nav>
      {!home && <StockSearch />}
      <div className="topbar-right">
        {user ? (
          <span className="account-menu">
            <span className="account-name" title={user.email}>{user.displayName}</span>
            <button
              className="account-logout"
              onClick={() => {
                logout();
                navigate('/');
              }}
            >
              Logout
            </button>
          </span>
        ) : (
          <span className="account-menu">
            <Link to="/login" className="account-link">Log in</Link>
            <Link to="/signup" className="account-link signup">Sign up</Link>
          </span>
        )}
        <Clock />
        <span
          className="live-pill"
          title={hint}
          style={{ color: color.fg, borderColor: color.fg + '4d', background: color.bg }}
        >
          <span className="dot" style={{ background: color.dot }} />
          {MODE_LABEL[mode]}
        </span>
      </div>
    </header>
  );
}
