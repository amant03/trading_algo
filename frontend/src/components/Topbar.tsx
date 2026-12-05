import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLive, type FeedMode } from '../ws';
import { useAuth } from '../auth';
import { fmtTime, timeAgo } from '../format';
import StockSearch from './StockSearch';

/** Insights-first nav: five primary destinations + one collapsed Labs menu. */
const NAV = [
  { to: '/', label: 'Insights' },
  { to: '/screener', label: 'Screener' },
  { to: '/learn', label: 'Learn' },
  { to: '/paper', label: 'Paper Lab' },
  { to: '/watchlist', label: 'Watchlist' },
];

/** Everything experimental or backend-bound lives here — reachable, not advertised. */
const LABS = [
  { to: '/trading', label: 'Trading console', hint: 'Place virtual orders' },
  { to: '/algorithms', label: 'Strategy lab', hint: 'Configure the signal engine' },
  { to: '/test', label: 'TV paper lab', hint: 'TradingView quotes + local wallet' },
  { to: '/vibe', label: 'Vibe desk', hint: 'Experimental research desk' },
  { to: '/us', label: 'US market', hint: 'US mega-cap screen' },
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

function LabsMenu() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  const active = LABS.some((l) => pathname === l.to || pathname.startsWith(`${l.to}/`));

  return (
    <div className="labs-menu" ref={wrap}>
      <button
        type="button"
        className={active ? 'labs-toggle on' : 'labs-toggle'}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        Labs ▾
      </button>
      {open && (
        <div className="labs-pop" role="menu">
          {LABS.map((l) => (
            <button
              key={l.to}
              type="button"
              role="menuitem"
              className="labs-item"
              onClick={() => {
                setOpen(false);
                navigate(l.to);
              }}
            >
              <span className="labs-label">{l.label}</span>
              <span className="labs-hint">{l.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Topbar() {
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();

  const color = MODE_COLOR[mode];
  const hint =
    mode === 'snapshot' && snapshotAt
      ? `${MODE_HINT.snapshot} — updated ${timeAgo(snapshotAt)}`
      : MODE_HINT[mode];

  return (
    <header className="topbar">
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
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            {n.label}
          </NavLink>
        ))}
        <LabsMenu />
      </nav>
      <StockSearch />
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
