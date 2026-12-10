import { useEffect, useRef, useState } from 'react';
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
  { to: '/technical-charts', label: 'Technical Charts' },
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

function initialsOf(value: string): string {
  const parts = value
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** Profile button in the top bar. Signed out it opens log in / create account;
 *  signed in it shows the profile, its watchlist and a log-out action. */
function ProfileMenu() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  // A route change closes the menu; it should never float over a new page.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="profile-wrap" ref={wrap}>
      <button
        type="button"
        className={`profile-button${user ? ' signed-in' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user ? `Account menu for ${user.displayName}` : 'Account menu'}
        title={user ? user.email : 'Account'}
        onClick={() => setOpen((value) => !value)}
      >
        {user ? (
          <span className="profile-initials">{initialsOf(user.displayName || user.email)}</span>
        ) : (
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="8" r="3.4" />
            <path d="M4.6 20c1.2-3.5 4-5.4 7.4-5.4s6.2 1.9 7.4 5.4" />
          </svg>
        )}
      </button>
      {open && (
        <div className="profile-menu" role="menu" aria-label="Account">
          {user ? (
            <>
              <div className="profile-menu-head" role="presentation">
                <span className="profile-menu-name">{user.displayName}</span>
                <span className="profile-menu-email">{user.email}</span>
              </div>
              <Link to="/watchlist" role="menuitem" className="profile-menu-item" onClick={close}>
                My watchlist
              </Link>
              <button
                type="button"
                role="menuitem"
                className="profile-menu-item danger"
                onClick={() => {
                  close();
                  logout();
                  navigate('/');
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <div className="profile-menu-head" role="presentation">
                <span className="profile-menu-name">Your profile</span>
                <span className="profile-menu-email">Keep a separate watchlist for each profile.</span>
              </div>
              <Link to="/login" role="menuitem" className="profile-menu-item" onClick={close}>
                Log in
              </Link>
              <Link to="/signup" role="menuitem" className="profile-menu-item" onClick={close}>
                Create account
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Topbar() {
  const mode = useLive((s) => s.mode);
  const snapshotAt = useLive((s) => s.snapshotAt);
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
                if (n.search === '?tab=paper') return !tab || tab === 'paper' || tab === 'live' ? 'active' : '';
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
        <ProfileMenu />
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
