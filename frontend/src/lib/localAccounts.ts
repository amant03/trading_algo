import type { AuthUser } from '../types';

/**
 * Device-local email/password profiles.
 *
 * The public deployment is a static Vercel build with no accounts backend, so
 * the old /api/auth path always failed there. These profiles keep the same
 * product shape (email + password, a named session, a per-profile watchlist)
 * without any external identity provider.
 *
 * Passwords are never stored: each account keeps a random salt and a PBKDF2
 * hash. Everything lives in this browser's localStorage, which also means a
 * profile is per-device — it does not follow the person to another browser.
 */

export const ACCOUNTS_KEY = 'tradealgo.auth.accounts.v1';
export const LOCAL_TOKEN_PREFIX = 'local.';
const ITERATIONS = 120_000;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

export interface LocalAccountRecord {
  id: number;
  email: string;
  displayName: string;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: number;
  lastLoginAt: number | null;
  hasOnboarded: boolean;
}

export type LocalAuthErrorCode =
  | 'invalid-email'
  | 'weak-password'
  | 'email-taken'
  | 'no-account'
  | 'bad-password'
  | 'storage-unavailable';

export class LocalAuthError extends Error {
  code: LocalAuthErrorCode;
  constructor(code: LocalAuthErrorCode, message: string) {
    super(message);
    this.name = 'LocalAuthError';
    this.code = code;
  }
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function requiredStorage(storage?: StorageLike | null): StorageLike {
  const out = resolveStorage(storage);
  if (!out) throw new LocalAuthError('storage-unavailable', 'This browser cannot store a profile.');
  return out;
}

export function normalizeEmail(email: string): string {
  return (email ?? '').trim().toLowerCase();
}

function readAccounts(storage: StorageLike): LocalAccountRecord[] {
  try {
    const raw = storage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is LocalAccountRecord => {
      const r = row as Partial<LocalAccountRecord> | null;
      return (
        !!r &&
        typeof r.id === 'number' &&
        typeof r.email === 'string' &&
        typeof r.salt === 'string' &&
        typeof r.hash === 'string' &&
        typeof r.iterations === 'number'
      );
    });
  } catch {
    return [];
  }
}

function writeAccounts(storage: StorageLike, accounts: LocalAccountRecord[]): void {
  storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

async function passwordHash(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

function defaultDisplayName(email: string): string {
  return (email.split('@')[0] || 'Trader').slice(0, 80);
}

export async function createLocalAccount(
  input: { email: string; password: string; displayName?: string },
  storage?: StorageLike | null,
): Promise<LocalAccountRecord> {
  const store = requiredStorage(storage);
  const email = normalizeEmail(input.email);
  const password = input.password ?? '';
  if (!EMAIL_RE.test(email)) {
    throw new LocalAuthError('invalid-email', 'Enter a valid email address.');
  }
  if (password.length < 8) {
    throw new LocalAuthError('weak-password', 'Password must be at least 8 characters.');
  }
  const accounts = readAccounts(store);
  if (accounts.some((account) => account.email === email)) {
    throw new LocalAuthError('email-taken', 'An account with this email already exists on this device.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await passwordHash(password, salt, ITERATIONS);
  const now = Date.now();
  const record: LocalAccountRecord = {
    id: accounts.reduce((max, account) => Math.max(max, account.id), 0) + 1,
    email,
    displayName: (input.displayName ?? '').trim().slice(0, 80) || defaultDisplayName(email),
    salt: bytesToBase64(salt),
    hash,
    iterations: ITERATIONS,
    createdAt: now,
    lastLoginAt: now,
    hasOnboarded: false,
  };
  accounts.push(record);
  writeAccounts(store, accounts);
  return record;
}

export async function verifyLocalAccount(
  emailIn: string,
  password: string,
  storage?: StorageLike | null,
): Promise<LocalAccountRecord> {
  const store = requiredStorage(storage);
  const email = normalizeEmail(emailIn);
  const accounts = readAccounts(store);
  const found = accounts.find((account) => account.email === email);
  if (!found) {
    throw new LocalAuthError('no-account', 'No account found for this email on this device. Create one first.');
  }
  const hash = await passwordHash(password ?? '', base64ToBytes(found.salt), found.iterations);
  if (hash !== found.hash) {
    throw new LocalAuthError('bad-password', 'Incorrect password. Try again.');
  }
  const next: LocalAccountRecord = { ...found, lastLoginAt: Date.now() };
  writeAccounts(
    store,
    accounts.map((account) => (account.id === found.id ? next : account)),
  );
  return next;
}

export function findLocalAccount(id: number, storage?: StorageLike | null): LocalAccountRecord | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  return readAccounts(store).find((account) => account.id === id) ?? null;
}

export function updateLocalAccount(
  id: number,
  patch: Partial<Pick<LocalAccountRecord, 'displayName' | 'hasOnboarded'>>,
  storage?: StorageLike | null,
): LocalAccountRecord | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  const accounts = readAccounts(store);
  const found = accounts.find((account) => account.id === id);
  if (!found) return null;
  const next: LocalAccountRecord = {
    ...found,
    ...(patch.displayName !== undefined
      ? { displayName: patch.displayName.trim().slice(0, 80) || defaultDisplayName(found.email) }
      : {}),
    ...(patch.hasOnboarded !== undefined ? { hasOnboarded: Boolean(patch.hasOnboarded) } : {}),
  };
  writeAccounts(
    store,
    accounts.map((account) => (account.id === id ? next : account)),
  );
  return next;
}

export interface LocalAccountSummary {
  id: number;
  email: string;
  displayName: string;
  createdAt: number;
  lastLoginAt: number | null;
  hasOnboarded: boolean;
}

/** All profiles stored on this device, without salts or password hashes. */
export function listLocalAccounts(storage?: StorageLike | null): LocalAccountSummary[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  return readAccounts(store)
    .map(({ id, email, displayName, createdAt, lastLoginAt, hasOnboarded }) => ({
      id,
      email,
      displayName,
      createdAt,
      lastLoginAt,
      hasOnboarded,
    }))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function changeLocalPassword(
  id: number,
  currentPassword: string,
  newPassword: string,
  storage?: StorageLike | null,
): Promise<LocalAccountRecord> {
  const store = requiredStorage(storage);
  const accounts = readAccounts(store);
  const found = accounts.find((account) => account.id === id);
  if (!found) throw new LocalAuthError('no-account', 'Profile not found on this device.');
  const currentHash = await passwordHash(currentPassword ?? '', base64ToBytes(found.salt), found.iterations);
  if (currentHash !== found.hash) {
    throw new LocalAuthError('bad-password', 'Current password is incorrect.');
  }
  if ((newPassword ?? '').length < 8) {
    throw new LocalAuthError('weak-password', 'New password must be at least 8 characters.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await passwordHash(newPassword, salt, ITERATIONS);
  const next: LocalAccountRecord = {
    ...found,
    salt: bytesToBase64(salt),
    hash,
    iterations: ITERATIONS,
  };
  writeAccounts(
    store,
    accounts.map((account) => (account.id === id ? next : account)),
  );
  return next;
}

export async function deleteLocalAccount(
  id: number,
  password: string,
  storage?: StorageLike | null,
): Promise<void> {
  const store = requiredStorage(storage);
  const accounts = readAccounts(store);
  const found = accounts.find((account) => account.id === id);
  if (!found) throw new LocalAuthError('no-account', 'Profile not found on this device.');
  const hash = await passwordHash(password ?? '', base64ToBytes(found.salt), found.iterations);
  if (hash !== found.hash) throw new LocalAuthError('bad-password', 'Password is incorrect.');
  writeAccounts(
    store,
    accounts.filter((account) => account.id !== id),
  );
}

export function toAuthUser(record: LocalAccountRecord): AuthUser {
  return {
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    authProvider: 'email',
    hasOnboarded: Boolean(record.hasOnboarded),
    createdAt: record.createdAt,
    lastLoginAt: record.lastLoginAt,
  };
}
