import { create } from 'zustand';
import { ApiError, AUTH_TOKEN_KEY, get as apiGet, post as apiPost, patch as apiPatch } from './api';
import type { AuthResponse, AuthUser } from './types';
import { syncWatchlist } from './ws';

const USER_KEY = 'tradealgo.auth.user.v1';

// When the build carries a backend origin (VITE_API_URL) the Fastify API is
// called directly on its native /auth/* routes — unchanged behavior. Without
// one (static Vercel deploy, local dev) everything goes through the
// same-origin /api/auth relay. NOTE: the serverless relay is currently parked
// at frontend/serverless/auth.ts — Vercel Hobby caps deployments at 12
// functions and this would be the 13th (issues.md D2) — so on the static
// deploy this path 404s and failureMessage() below turns that into the
// friendly "accounts unavailable" message instead of an error.
const API_ORIGIN: string = import.meta.env.VITE_API_URL ?? '';

const authPath = (op: 'signup' | 'login' | 'logout' | 'me'): string =>
  API_ORIGIN ? `/auth/${op}` : `/api/auth?op=${op}`;

const UNAVAILABLE_MSG =
  "Accounts aren't available in this deployment — your watchlist is saved locally on this device.";

/**
 * Turn a failed auth call into something worth showing a person. The relay
 * answers 503 `accounts-unavailable` when no backend is configured, and a
 * static deploy without the relay hands back HTML that blows up res.json()
 * with a SyntaxError — neither is a real credential error, so don't surface
 * parser gibberish or pretend the password was wrong.
 */
function failureMessage(e: unknown): string {
  if (e instanceof SyntaxError) return UNAVAILABLE_MSG;
  if (e instanceof ApiError) {
    // 503 = relay present but no backend configured; 404 = no relay function
    // on this deployment (Hobby 12-function cap) — neither is a credential
    // error, so never surface raw status gibberish.
    if (e.status === 503 || e.status === 404 || e.message === 'accounts-unavailable') return UNAVAILABLE_MSG;
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong — please try again.';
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
    try {
      // BASE points at the self-hosted API in production (VITE_API_URL) and
      // stays same-origin otherwise — the /api/auth relay (or the local Vite
      // proxy) forwards to the backend.
      const r = await apiPost<AuthResponse>(authPath('signup'), { email, password, displayName });
      persist(r.token, r.user);
      set({ token: r.token, user: r.user, ready: true, busy: false });
      void syncWatchlist();
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  login: async (email, password) => {
    set({ busy: true, error: null });
    try {
      const r = await apiPost<AuthResponse>(authPath('login'), { email, password });
      persist(r.token, r.user);
      set({ token: r.token, user: r.user, ready: true, busy: false });
      void syncWatchlist();
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  logout: () => {
    const { token } = get();
    if (token) apiPost(authPath('logout'), {}).catch(() => {});
    persist(null, null);
    set({ token: null, user: null, ready: true, error: null });
  },

  refresh: async () => {
    const { token } = get();
    if (!token) {
      set({ ready: true });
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
