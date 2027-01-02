import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { cls } from '../format';
import { rovingIndex } from '../lib/menuKeyboard';
import StockSearch from './StockSearch';
import BuyZoneIdeasModal from './BuyZoneIdeasModal';
import Icon from './Icon';

interface NavItem {
  to: string;
  label: string;
  search?: string;
}

/** The research path stays on one line. Secondary tools live behind More. */
const PRIMARY: NavItem[] = [
  { to: '/insights', label: 'Market insights' },
  { to: '/screener', label: 'Screener' },
  { to: '/sectors', label: 'Sectors' },
  { to: '/learn', label: 'Learn' },
  { to: '/paper', search: '?tab=paper', label: 'Paper Trades' },
];

const SECONDARY: NavItem[] = [
  { to: '/watchlist', label: 'Watchlist' },
  { to: '/portfolio', label: 'Portfolio' },
  { to: '/compare', label: 'Compare' },
  { to: '/technical-charts', label: 'Technical Charts' },
  { to: '/paper', search: '?tab=brain', label: 'Bot Brain' },
  { to: '/kite-cli', label: 'Kite CLI' },
  { to: '/data-health', label: 'Data health' },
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

function menuItems(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>('[role="menuitem"]')).filter(
    (el) => el.getClientRects().length > 0,
  );
}

function tabbableElements(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => el.getClientRects().length > 0 && !el.closest('[hidden]'));
}

/** Tab exits a closed menu from its trigger, never from a hidden item (which would drop focus to body). */
function focusTabExit(trigger: HTMLElement | null, backward: boolean): void {
  if (!trigger) return;
  const list = tabbableElements();
  const index = list.indexOf(trigger);
  if (index < 0) return;
  const target = list[index + (backward ? -1 : 1)];
  if (target) target.focus();
  else if (backward) trigger.focus();
}

function initialsOf(value: string): string {
  const parts = value
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  const letters = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** Identity and session actions only; product tools live under More. */
function ProfileMenu() {
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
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

  const openAndFocus = (position: 'first' | 'last') => {
    flushSync(() => setOpen(true));
    const items = menuItems(menuRef.current);
    items[position === 'first' ? 0 : items.length - 1]?.focus();
  };

  const onMenuKey = (event: React.KeyboardEvent) => {
    if (event.key === 'Tab') {
      event.preventDefault();
      const backward = event.shiftKey;
      flushSync(() => setOpen(false));
      focusTabExit(triggerRef.current, backward);
      return;
    }
    const items = menuItems(menuRef.current);
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = rovingIndex(event.key, current, items.length);
    if (next !== null) {
      event.preventDefault();
      items[next]?.focus();
    }
  };

  return (
    <div className="profile-wrap" ref={wrap}>
      <button
        ref={triggerRef}
        type="button"
        className={`profile-button${user ? ' signed-in' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user ? `Account menu for ${user.displayName}` : 'Account menu'}
        title={user ? user.displayName : 'Account'}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            openAndFocus('first');
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            openAndFocus('last');
          }
        }}
      >
        <span className="profile-avatar">
          {user ? (
            <span className="profile-initials">{initialsOf(user.displayName || user.email)}</span>
          ) : (
            <Icon name="user" size={17} />
          )}
        </span>
        <span className="profile-trigger-copy">
          <b>{user ? user.displayName.split(/\s+/)[0] : 'Account'}</b>
          <small>{user ? 'Research desk' : 'Guest'}</small>
        </span>
        <Icon name="chevronDown" size={14} className="profile-chevron" />
      </button>
      <div ref={menuRef} className="profile-menu" role="menu" aria-label="Account" hidden={!open} onKeyDown={onMenuKey}>
        {user ? (
          <>
            <div className="profile-menu-head" role="presentation">
              <span className="profile-menu-name">{user.displayName}</span>
              <span className="profile-menu-email">{user.email}</span>
            </div>
            <Link to="/profile" role="menuitem" className="profile-menu-item" onClick={() => setOpen(false)}>
              Profile
            </Link>
            <Link to="/portfolio" role="menuitem" className="profile-menu-item" onClick={() => setOpen(false)}>
              Portfolio
            </Link>
            <Link to="/profile#profiles" role="menuitem" className="profile-menu-item" onClick={() => setOpen(false)}>
              Switch profile
            </Link>
            <button
              type="button"
              role="menuitem"
              className="profile-menu-item danger"
              onClick={() => {
                setOpen(false);
                logout();
                navigate('/');
              }}
            >
              Log out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" role="menuitem" className="profile-menu-item" onClick={() => setOpen(false)}>
              Log in
            </Link>
            <Link to="/signup" role="menuitem" className="profile-menu-item" onClick={() => setOpen(false)}>
              Create account
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function MoreMenu({ onOpenBuyZone }: { onOpenBuyZone: () => void }) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusables = () =>
    menuRef.current
      ? Array.from(menuRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter(
          (el) => el.getClientRects().length > 0,
        )
      : [];
  const menuId = useId();
  const active = SECONDARY.some((item) => itemActive(item, location.pathname, location.search));

  const isShown = () => Boolean(menuRef.current?.matches(':popover-open'));

  const place = () => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu || !isShown()) return;
    const rect = trigger.getBoundingClientRect();
    menu.style.top = `${Math.round(rect.bottom + 6)}px`;
    const width = menu.offsetWidth || 230;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    menu.style.left = `${Math.round(left)}px`;
  };

  const openMenu = (focus?: 'first' | 'last') => {
    const menu = menuRef.current;
    if (!menu) return;
    if (!isShown()) {
      if (typeof menu.showPopover === 'function') menu.showPopover();
      else menu.setAttribute('data-fallback-open', 'true');
    }
    place();
    setOpen(true);
    if (focus) {
      const items = focusables();
      items[focus === 'first' ? 0 : items.length - 1]?.focus();
    }
  };

  const closeMenu = (returnFocus = false) => {
    const menu = menuRef.current;
    if (menu && isShown()) menu.hidePopover();
    if (menu) menu.removeAttribute('data-fallback-open');
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    menu.setAttribute('popover', 'auto');
    const onToggle = (event: Event) => {
      const nextOpen = (event as Event & { newState?: string }).newState === 'open';
      setOpen(nextOpen);
    };
    menu.addEventListener('toggle', onToggle);
    return () => {
      menu.removeEventListener('toggle', onToggle);
      if (isShown()) menu?.hidePopover();
    };
  }, []);

  useEffect(() => {
    closeMenu(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  const onMenuKey = (event: React.KeyboardEvent) => {
    if (event.key === 'Tab') {
      // hidePopover() hides synchronously, so move focus from the trigger to
      // the neighbouring tabbable instead of letting it fall back to body.
      event.preventDefault();
      const backward = event.shiftKey;
      closeMenu(false);
      focusTabExit(triggerRef.current, backward);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
      return;
    }
    const items = focusables();
    const current = items.indexOf(document.activeElement as HTMLElement);
    const next = rovingIndex(event.key, current, items.length);
    if (next !== null) {
      event.preventDefault();
      items[next]?.focus();
    }
  };

  return (
    <div className="nav-more-wrap" ref={wrap}>
      <button
        ref={triggerRef}
        type="button"
        className={cls('nav-link', (active || open) && 'active')}
        aria-label="More tools"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            openMenu('first');
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            openMenu('last');
          }
        }}
      >
        <Icon name="more" size={18} />
        <span>More</span>
      </button>
      <div
        ref={menuRef}
        id={menuId}
        className="nav-more-menu"
        role="group"
        aria-label="More tools"
        onKeyDown={onMenuKey}
      >
        {SECONDARY.map((item) => {
          const isActive = itemActive(item, location.pathname, location.search);
          return (
            <Link
              key={`${item.to}${item.search ?? ''}`}
              to={`${item.to}${item.search ?? ''}`}
              className={cls('nav-more-item', isActive && 'active')}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => closeMenu(false)}
            >
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          className="nav-more-item"
          onClick={() => {
            closeMenu(false);
            triggerRef.current?.focus();
            onOpenBuyZone();
          }}
        >
          Buy-zone ideas
        </button>
      </div>
    </div>
  );
}

export default function Topbar({
  sidebarOpen,
  onToggleSidebar,
}: {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
}) {
  const location = useLocation();
  const home = location.pathname === '/';
  const [ideasOpen, setIdeasOpen] = useState(false);

  return (
    <>
      <header className={`topbar${home ? ' topbar-home' : ''}`}>
        <button
          type="button"
          className="topbar-nav-toggle"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? 'Hide navigation' : 'Show navigation'}
          aria-expanded={sidebarOpen}
          title={sidebarOpen ? 'Hide navigation' : 'Show navigation'}
        >
          <Icon name="screener" size={18} />
        </button>
        <Link to="/" className="brand" aria-label="TradeAlgo home">
          <span className="brand-mark">
            <Icon name="activity" size={17} strokeWidth={2.2} />
          </span>
          <span className="brand-name">TradeAlgo</span>
        </Link>
        <nav className="nav" aria-label="Primary">
          {PRIMARY.map((item) => {
            const isActive = itemActive(item, location.pathname, location.search);
            return (
              <Link
                key={`${item.to}${item.search ?? ''}`}
                to={`${item.to}${item.search ?? ''}`}
                className={cls('nav-link', isActive && 'active')}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div id="topbar-stock-slot" className="topbar-stock-slot" />
        {!home && <StockSearch />}
        <div className="topbar-right">
          <MoreMenu onOpenBuyZone={() => setIdeasOpen(true)} />
          <ProfileMenu />
        </div>
      </header>
      <BuyZoneIdeasModal open={ideasOpen} onClose={() => setIdeasOpen(false)} />
    </>
  );
}
