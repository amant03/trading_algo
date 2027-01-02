import { create } from 'zustand';
import { ApiError, AUTH_TOKEN_KEY, get as apiGet, post as apiPost, patch as apiPatch } from './api';
import type { AuthResponse, AuthUser } from './types';
import { setPortfolioProfile, setWatchlistProfile, syncWatchlist } from './ws';
import {
  LOCAL_TOKEN_PREFIX,
  LocalAuthError,
  changeLocalPassword,
  createLocalAccount,
  deleteLocalAccount,
  findLocalAccount,
  listLocalAccounts,
  toAuthUser,
  updateLocalAccount,
  verifyLocalAccount,
  type LocalAccountSummary,
} from './lib/localAccounts';

// When the build carries a backend origin (VITE_API_URL) the Fastify API is
// called directly on its native /auth/* routes. Without one — the static
// Vercel deploy and local dev — accounts are stored in this browser instead.
const API_ORIGIN: string = import.meta.env.VITE_API_URL ?? '';

/** True when profiles live in this browser rather than on a hosted API. */
export const accountsAreLocal = !API_ORIGIN;

const authPath = (op: 'signup' | 'login' | 'logout' | 'me' | 'password'): string =>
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

/** Only the opaque session marker is stored; the profile is rebuilt from the
 *  local account row so the UI never keeps a second copy of the user record. */
function persist(token: string | null): void {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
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

function localUserId(token: string | null): number | null {
  if (!isLocalToken(token)) return null;
  const id = Number((token as string).split('.')[1]);
  return Number.isFinite(id) ? id : null;
}

function userFromSession(token: string | null): AuthUser | null {
  const id = localUserId(token);
  if (id == null) return null;
  const record = findLocalAccount(id);
  return record ? toAuthUser(record) : null;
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
  updateDisplayName: (displayName: string) => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  switchProfile: (id: number, password: string) => Promise<boolean>;
  deleteProfile: (password: string) => Promise<boolean>;
  listProfiles: () => LocalAccountSummary[];
  setError: (e: string | null) => void;
}

const startToken = loadToken();

/** Everything a person saves follows the active profile. */
function activateProfile(
  userId: number | null,
  options: { seedFromGuest?: boolean } = {},
): void {
  setWatchlistProfile(userId, options);
  setPortfolioProfile(userId, options);
}

export const useAuth = create<AuthState>((set, get) => ({
  token: startToken,
  user: userFromSession(startToken),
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
        persist(token);
        set({ token, user, ready: true, busy: false });
        // Carry an anonymous list into the first profile on this device.
        activateProfile(record.id, { seedFromGuest: true });
        return true;
      } catch (e) {
        set({ busy: false, error: failureMessage(e) });
        return false;
      }
    }
    try {
      const r = await apiPost<AuthResponse>(authPath('signup'), { email, password, displayName });
      persist(r.token);
      set({ token: r.token, user: r.user, ready: true, busy: false });
      activateProfile(r.user.id, { seedFromGuest: true });
      void syncWatchlist({ pushLocal: true });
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
        persist(token);
        set({ token, user, ready: true, busy: false });
        activateProfile(record.id);
        return true;
      } catch (e) {
        set({ busy: false, error: failureMessage(e) });
        return false;
      }
    }
    try {
      const r = await apiPost<AuthResponse>(authPath('login'), { email, password });
      persist(r.token);
      set({ token: r.token, user: r.user, ready: true, busy: false });
      activateProfile(r.user.id);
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
    persist(null);
    set({ token: null, user: null, ready: true, error: null });
    activateProfile(null);
  },

  refresh: async () => {
    const { token } = get();
    if (!token) {
      // A cached user without a session token is a half-cleared store.
      if (get().user) activateProfile(null);
      set({ user: null, ready: true });
      return;
    }
    if (accountsAreLocal || isLocalToken(token)) {
      if (!isLocalToken(token)) {
        // A server token left over from an older build cannot authenticate a
        // device-local profile.
        persist(null);
        set({ token: null, user: null, ready: true });
        activateProfile(null);
        return;
      }
      // Device-local session: keep it only while the profile still exists.
      const id = localUserId(token);
      const record = id == null ? null : findLocalAccount(id);
      if (!record) {
        persist(null);
        set({ token: null, user: null, ready: true });
        activateProfile(null);
        return;
      }
      const fresh = toAuthUser(record);
      set({ user: fresh, ready: true });
      activateProfile(fresh.id);
      return;
    }
    try {
      const r = await apiGet<{ user: AuthUser; accountId: number }>(authPath('me'));
      set({ user: r.user, ready: true });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        // Token rejected by the backend — drop the dead session.
        persist(null);
        set({ token: null, user: null, ready: true });
        activateProfile(null);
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
      set({ user: toAuthUser(updated) });
      return;
    }
    try {
      const r = await apiPatch<{ user: AuthUser }>(authPath('me'), { hasOnboarded: true });
      set({ user: r.user });
    } catch {
      // offline — walkthrough state just won't persist server-side
    }
  },

  updateDisplayName: async (displayName) => {
    const { token, user } = get();
    const name = displayName.trim().slice(0, 80);
    if (!token || !user) {
      set({ error: 'Log in to edit your profile.' });
      return false;
    }
    if (!name) {
      set({ error: 'Display name cannot be empty.' });
      return false;
    }
    set({ busy: true, error: null });
    if (accountsAreLocal || isLocalToken(token)) {
      const updated = updateLocalAccount(user.id, { displayName: name });
      if (!updated) {
        set({ busy: false, error: 'Profile not found on this device.' });
        return false;
      }
      set({ user: toAuthUser(updated), busy: false });
      return true;
    }
    try {
      const r = await apiPatch<{ user: AuthUser }>(authPath('me'), { displayName: name });
      set({ user: r.user, busy: false });
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  changePassword: async (currentPassword, newPassword) => {
    const { token, user } = get();
    if (!token || !user) {
      set({ error: 'Log in to change your password.' });
      return false;
    }
    set({ busy: true, error: null });
    if (accountsAreLocal || isLocalToken(token)) {
      try {
        await changeLocalPassword(user.id, currentPassword, newPassword);
        set({ busy: false });
        return true;
      } catch (e) {
        set({ busy: false, error: failureMessage(e) });
        return false;
      }
    }
    try {
      await apiPost(authPath('password'), { currentPassword, newPassword });
      set({ busy: false });
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  switchProfile: async (id, password) => {
    if (!accountsAreLocal) {
      set({ error: 'Profile switching is available for device profiles.' });
      return false;
    }
    set({ busy: true, error: null });
    try {
      const target = findLocalAccount(id);
      if (!target) throw new LocalAuthError('no-account', 'That profile no longer exists on this device.');
      const record = await verifyLocalAccount(target.email, password);
      const token = localToken(record.id);
      const user = toAuthUser(record);
      persist(token);
      activateProfile(record.id);
      set({ token, user, ready: true, busy: false });
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  deleteProfile: async (password) => {
    const { token, user } = get();
    if (!token || !user) {
      set({ error: 'Log in first.' });
      return false;
    }
    if (!(accountsAreLocal || isLocalToken(token))) {
      set({ error: 'Account deletion is not available for synced profiles yet.' });
      return false;
    }
    set({ busy: true, error: null });
    try {
      await deleteLocalAccount(user.id, password);
      persist(null);
      activateProfile(null);
      set({ token: null, user: null, ready: true, busy: false, error: null });
      return true;
    } catch (e) {
      set({ busy: false, error: failureMessage(e) });
      return false;
    }
  },

  listProfiles: () => (accountsAreLocal || isLocalToken(get().token) ? listLocalAccounts() : []),

  setError: (e) => set({ error: e }),
}));
