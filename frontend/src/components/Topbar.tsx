import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { fmtTime } from '../format';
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
];

/** Compare, Data and Watchlist live in the profile menu so the primary bar stays short. */
const PROFILE_LINKS: { to: string; label: string }[] = [
  { to: '/compare', label: 'Compare' },
  { to: '/data-health', label: 'Data' },
  { to: '/watchlist', label: 'Watchlist' },
];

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

function ProfileLinks({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <div className="profile-menu-links">
      {PROFILE_LINKS.map((item) => {
        const active = pathname === item.to;
        return (
          <Link
            key={item.to}
            to={item.to}
            role="menuitem"
            className={`profile-menu-item${active ? ' active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={onNavigate}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

/** Profile button in the top bar. Compare, Data and Watchlist sit here, then
 *  log in / create account when signed out, or log out when signed in. */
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
  const sectionOn = PROFILE_LINKS.some((item) => location.pathname === item.to);

  return (
    <div className="profile-wrap" ref={wrap}>
      <button
        type="button"
        className={`profile-button${user ? ' signed-in' : ''}${sectionOn ? ' section-on' : ''}`}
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
              <ProfileLinks pathname={location.pathname} onNavigate={close} />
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
              <ProfileLinks pathname={location.pathname} onNavigate={close} />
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
  const location = useLocation();
  const home = location.pathname === '/';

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
      </div>
    </header>
  );
}
