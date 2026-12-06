import { create } from 'zustand';
import { ApiError, AUTH_TOKEN_KEY, get as apiGet, post as apiPost, patch as apiPatch } from './api';
import type { AuthResponse, AuthUser } from './types';
import { setWatchlistProfile, syncWatchlist } from './ws';
import {
  LOCAL_TOKEN_PREFIX,
  LocalAuthError,
  createLocalAccount,
  findLocalAccount,
  toAuthUser,
  updateLocalAccount,
  verifyLocalAccount,
} from './lib/localAccounts';

const USER_KEY = 'tradealgo.auth.user.v1';

// When the build carries a backend origin (VITE_API_URL) the Fastify API is
// called directly on its native /auth/* routes. Without one — the static
// Vercel deploy and local dev — accounts are stored in this browser instead.
const API_ORIGIN: string = import.meta.env.VITE_API_URL ?? '';

/** True when profiles live in this browser rather than on a hosted API. */
export const accountsAreLocal = !API_ORIGIN;

const authPath = (op: 'signup' | 'login' | 'logout' | 'me'): string =>
  API_ORIGIN ? `/auth/${op}` : `/api/auth?op=${op}`;

const UNAVAILABLE_MSG =
  'Accounts are unavailable in this deployment. Your watchlist is saved locally on this device.';

/**
 * Turn a failed auth call into something worth showing a person. Local
 * profiles carry a friendly message; server failures are mapped so a parked
 * relay never leaks raw status text.
 */
function failureMessage(e: unknown): string {
  if (e instanceof LocalAuthError) return e.message;
  if (e instanceof SyntaxError) return UNAVAILABLE_MSG;
  if (e instanceof ApiError) {
    if (e.status === 503 || e.status === 404 || e.message === 'accounts-unavailable') return UNAVAILABLE_MSG;
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

export function loadToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function loadCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw) as AuthUser;
    return typeof u?.id === 'number' && typeof u?.email === 'string' ? u : null;
  } catch {
    return null;
  }
}

function persist(token: string | null, user: AuthUser | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    // storage unavailable — session lasts until reload
  }
}

/** Opaque session marker for a device-local profile. */
function localToken(id: number): string {
  return `${LOCAL_TOKEN_PREFIX}${id}.${crypto.randomUUID()}`;
}

function isLocalToken(token: string | null): boolean {
  return typeof token === 'string' && token.startsWith(LOCAL_TOKEN_PREFIX);
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  ready: boolean;
  busy: boolean;
  error: string | null;
  signup: (email: string, password: string, displayName?: string) => Promise<boolean>;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  refresh: () => Promise<void>;
  setOnboarded: () => Promise<void>;
  setError: (e: string | null) => void;
}

export const useAuth = create<AuthState>((set, get) => ({
  token: loadToken(),
  user: loadCachedUser(),
  ready: false,
  busy: false,
  error: null,

  signup: async (email, password, displayName) => {
    set({ busy: true, error: null });
    if (accountsAreLocal) {
      try {
        const record = await createLocalAccount({ email, password, displayName });
        const token = localToken(record.id);
        const user = toAuthUser(record);
        persist(token, user);
        set({ token, user, ready: true, busy: false });
        // Carry an anonymous list into the first profile on this device.
        setWatchlistProfile(record.id, { seedFromGuest: true });
        return true;
      } catch (e) {
        set({ busy: false, error: failureMessage(e) });
        return false;
      }
    }
    try {
      const r = await apiPost<AuthResponse>(authPath('signup'), { email, password, displayName });
      persist(r.token, r.user);
      set({ token: r.token, user: r.user, ready: true, busy: false });
      setWatchlistProfile(r.user.id);
      void syncWatchlist();
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  login: async (email, password) => {
    set({ busy: true, error: null });
    if (accountsAreLocal) {
      try {
        const record = await verifyLocalAccount(email, password);
        const token = localToken(record.id);
        const user = toAuthUser(record);
        persist(token, user);
        set({ token, user, ready: true, busy: false });
        setWatchlistProfile(record.id);
        return true;
      } catch (e) {
        set({ busy: false, error: failureMessage(e) });
        return false;
      }
    }
    try {
      const r = await apiPost<AuthResponse>(authPath('login'), { email, password });
      persist(r.token, r.user);
      set({ token: r.token, user: r.user, ready: true, busy: false });
      setWatchlistProfile(r.user.id);
      void syncWatchlist();
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  logout: () => {
    const { token } = get();
    if (token && !isLocalToken(token)) apiPost(authPath('logout'), {}).catch(() => {});
    persist(null, null);
    set({ token: null, user: null, ready: true, error: null });
    setWatchlistProfile(null);
  },

  refresh: async () => {
    const { token, user } = get();
    if (!token) {
      // A cached user without a session token is a half-cleared store.
      if (user) {
        persist(null, null);
        setWatchlistProfile(null);
      }
      set({ user: null, ready: true });
      return;
    }
    if (accountsAreLocal || isLocalToken(token)) {
      if (!isLocalToken(token)) {
        // A server token left over from an older build cannot authenticate a
        // device-local profile.
        persist(null, null);
        set({ token: null, user: null, ready: true });
        setWatchlistProfile(null);
        return;
      }
      // Device-local session: keep it only while the profile still exists.
      const record = user ? findLocalAccount(user.id) : null;
      if (!record) {
        persist(null, null);
        set({ token: null, user: null, ready: true });
        setWatchlistProfile(null);
        return;
      }
      const fresh = toAuthUser(record);
      persist(token, fresh);
      set({ user: fresh, ready: true });
      setWatchlistProfile(fresh.id);
      return;
    }
    try {
      const r = await apiGet<{ user: AuthUser; accountId: number }>(authPath('me'));
      persist(token, r.user);
      set({ user: r.user, ready: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        // Token rejected by the backend — drop the dead session.
        persist(null, null);
        set({ token: null, user: null, ready: true });
        setWatchlistProfile(null);
      } else {
        // Network error / no backend (offline & snapshot modes) — keep the
        // cached session; anonymous browsing and local paper trading continue.
        set({ ready: true });
      }
    }
  },

  setOnboarded: async () => {
    const { token, user } = get();
    if (!token || !user || user.hasOnboarded) return;
    if (accountsAreLocal || isLocalToken(token)) {
      const updated = updateLocalAccount(user.id, { hasOnboarded: true });
      if (!updated) return;
      const fresh = toAuthUser(updated);
      persist(token, fresh);
      set({ user: fresh });
      return;
    }
    try {
      const r = await apiPatch<{ user: AuthUser }>(authPath('me'), { hasOnboarded: true });
      persist(token, r.user);
      set({ user: r.user });
    } catch {
      // offline — walkthrough state just won't persist server-side
    }
  },

  setError: (e) => set({ error: e }),
}));
