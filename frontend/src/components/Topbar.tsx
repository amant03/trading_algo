import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { fmtTime, cls } from '../format';
import StockSearch from './StockSearch';
import BuyZoneIdeasModal from './BuyZoneIdeasModal';

interface NavItem {
  to: string;
  label: string;
  search?: string;
}

/** The analysis path stays visible. Secondary tools live behind More. */
const PRIMARY: NavItem[] = [
  { to: '/insights', label: 'Insights' },
  { to: '/screener', label: 'Screener' },
  { to: '/sectors', label: 'Sectors' },
  { to: '/learn', label: 'Learn' },
  { to: '/paper', search: '?tab=paper', label: 'Paper Trades' },
];

const SECONDARY: NavItem[] = [
  { to: '/paper', search: '?tab=brain', label: 'Bot Brain' },
  { to: '/technical-charts', label: 'Technical Charts' },
  { to: '/compare', label: 'Compare' },
  { to: '/data-health', label: 'Data health' },
  { to: '/watchlist', label: 'Watchlist' },
  { to: '/portfolio', label: 'Portfolio' },
];

function itemActive(item: NavItem, pathname: string, search: string): boolean {
  if (item.to === '/paper') {
    if (pathname !== '/paper') return false;
    const tab = new URLSearchParams(search).get('tab');
    if (item.search === '?tab=paper') return !tab || tab === 'paper' || tab === 'live';
    return tab === 'brain';
  }
  if (item.to === '/learn') return pathname === '/learn' || pathname.startsWith('/learn/');
  if (item.to === '/sectors') return pathname === '/sectors' || pathname.startsWith('/sector/');
  return pathname === item.to;
}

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

/** Profile button in the top bar. Tools live under More; this menu owns
 *  identity and session actions only. */
function ProfileMenu() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  // A route change closes the menu; it should never float over a new page.
  useEffect(() => {
    setOpen(false);
    setIdeasOpen(false);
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
              <Link to="/profile" role="menuitem" className="profile-menu-item" onClick={close}>
                Profile
              </Link>
              <Link to="/profile/verify-breakouts" role="menuitem" className="profile-menu-item" onClick={close}>
                Verify breakouts
              </Link>
              <Link to="/watchlist" role="menuitem" className="profile-menu-item" onClick={close}>
                Watchlist
              </Link>
              <Link to="/portfolio" role="menuitem" className="profile-menu-item" onClick={close}>
                Portfolio
              </Link>
              <Link to="/kite-cli" role="menuitem" className="profile-menu-item" onClick={close}>
                Kite CLI
              </Link>
              <Link to="/profile#profiles" role="menuitem" className="profile-menu-item" onClick={close}>
                Switch profile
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
              <Link to="/kite-cli" role="menuitem" className="profile-menu-item" onClick={close}>
                Kite CLI
              </Link>
              <Link to="/profile/verify-breakouts" role="menuitem" className="profile-menu-item" onClick={close}>
                Verify breakouts
              </Link>
              <Link to="/login" role="menuitem" className="profile-menu-item" onClick={close}>
                Log in
              </Link>
              <Link to="/signup" role="menuitem" className="profile-menu-item" onClick={close}>
                Create account
              </Link>
            </>
          )}
          <button
            type="button"
            role="menuitem"
            className="profile-menu-item bzi-menu-item"
            onClick={() => {
              close();
              setIdeasOpen(true);
            }}
          >
            <span>Buy-zone ideas</span>
            <small>Great stocks in a buy or dip zone</small>
          </button>
        </div>
      )}
      <BuyZoneIdeasModal open={ideasOpen} onClose={() => setIdeasOpen(false)} />
    </div>
  );
}

function MoreMenu() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const active = SECONDARY.some((item) => itemActive(item, location.pathname, location.search));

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

  return (
    <div className="nav-more-wrap" ref={wrap}>
      <button
        type="button"
        className={cls('nav-link', active && 'active')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        More <span className="nav-more-caret" aria-hidden="true" />
      </button>
      {open && (
        <div className="nav-more-menu" role="menu" aria-label="More tools">
          <span className="nav-more-kicker" role="presentation">More tools</span>
          {SECONDARY.map((item) => {
            const isActive = itemActive(item, location.pathname, location.search);
            return (
              <Link
                key={`${item.to}${item.search ?? ''}`}
                to={`${item.to}${item.search ?? ''}`}
                role="menuitem"
                className={cls('nav-more-item', isActive && 'active')}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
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
        <div className="brand-name">
          TRADE <em>ALGO</em>
        </div>
      </Link>
      <nav className="nav" aria-label="Primary">
        {PRIMARY.map((item) => {
          const isActive = itemActive(item, location.pathname, location.search);
          return (
            <NavLink
              key={`${item.to}${item.search ?? ''}`}
              to={`${item.to}${item.search ?? ''}`}
              className={cls('nav-link', isActive && 'active')}
              aria-current={isActive ? 'page' : undefined}
            >
              {item.label}
            </NavLink>
          );
        })}
        <MoreMenu />
      </nav>
      {!home && <StockSearch />}
      <div className="topbar-right">
        <ProfileMenu />
        <Clock />
      </div>
    </header>
  );
}
