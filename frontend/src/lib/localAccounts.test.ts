import {
  LocalAuthError,
  changeLocalPassword,
  createLocalAccount,
  deleteLocalAccount,
  findLocalAccount,
  listLocalAccounts,
  normalizeEmail,
  toAuthUser,
  updateLocalAccount,
  verifyLocalAccount,
  type StorageLike,
} from './localAccounts';

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function memoryStorage(): StorageLike {
  const rows = new Map<string, string>();
  return {
    getItem: (key) => rows.get(key) ?? null,
    setItem: (key, value) => {
      rows.set(key, value);
    },
    removeItem: (key) => {
      rows.delete(key);
    },
  };
}

async function rejects(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    assert(error instanceof LocalAuthError, `expected LocalAuthError for ${code}`);
    assert(error.code === code, `expected code ${code}, got ${error.code}`);
    return;
  }
  throw new Error(`expected rejection with ${code}`);
}

async function main(): Promise<void> {
  assert(normalizeEmail('  Aman@Example.COM ') === 'aman@example.com', 'email normalization');

  const storage = memoryStorage();
  const created = await createLocalAccount(
    { email: ' Aman@Example.COM ', password: 'correct horse', displayName: '' },
    storage,
  );
  assert(created.email === 'aman@example.com', 'email is stored normalized');
  assert(created.displayName === 'aman', 'display name falls back to the email prefix');
  assert(created.id === 1, 'first account id');
  assert(created.hash.length > 20 && created.salt.length > 10, 'salt and hash are stored');
  assert(!JSON.stringify(created).includes('correct horse'), 'plaintext password is never stored');

  await rejects(
    createLocalAccount({ email: 'aman@example.com', password: 'another pass' }, storage),
    'email-taken',
  );
  await rejects(createLocalAccount({ email: 'nope', password: 'long enough' }, storage), 'invalid-email');
  await rejects(createLocalAccount({ email: 'a@b.co', password: 'short' }, storage), 'weak-password');
  await rejects(verifyLocalAccount('missing@example.com', 'whatever', storage), 'no-account');
  await rejects(verifyLocalAccount('aman@example.com', 'wrong password', storage), 'bad-password');

  const verified = await verifyLocalAccount(' AMAN@example.com ', 'correct horse', storage);
  assert(verified.id === created.id, 'same account id after login');
  assert(verified.lastLoginAt != null, 'last login is recorded');

  const renamed = updateLocalAccount(created.id, { displayName: 'Aman T', hasOnboarded: true }, storage);
  assert(renamed?.displayName === 'Aman T', 'display name update persists');
  assert(renamed?.hasOnboarded === true, 'onboarding flag persists');
  assert(findLocalAccount(created.id, storage)?.displayName === 'Aman T', 'find reads the updated row');

  const user = toAuthUser(renamed!);
  assert(user.authProvider === 'email', 'local profiles report the email provider');
  assert(user.email === 'aman@example.com' && user.id === 1, 'public user shape');

  const second = await createLocalAccount({ email: 'second@example.com', password: 'second pass' }, storage);
  assert(second.id === 2, 'ids increment');
  assert(second.displayName === 'second', 'second default name');

  const listed = listLocalAccounts(storage);
  assert(listed.length === 2, 'lists every profile on the device');
  assert(listed[0].email === 'aman@example.com' && listed[1].email === 'second@example.com', 'profile order');
  assert(!JSON.stringify(listed).includes('hash') && !JSON.stringify(listed).includes('salt'), 'summary hides secrets');

  const blankName = updateLocalAccount(created.id, { displayName: '   ' }, storage);
  assert(blankName?.displayName === 'aman', 'blank display name falls back to the email prefix');

  await rejects(changeLocalPassword(created.id, 'wrong password', 'new password', storage), 'bad-password');
  await rejects(changeLocalPassword(created.id, 'correct horse', 'short', storage), 'weak-password');
  await changeLocalPassword(created.id, 'correct horse', 'new password', storage);
  await rejects(verifyLocalAccount('aman@example.com', 'correct horse', storage), 'bad-password');
  const afterChange = await verifyLocalAccount('aman@example.com', 'new password', storage);
  assert(afterChange.id === created.id, 'new password logs in to the same profile');

  await rejects(deleteLocalAccount(second.id, 'wrong password', storage), 'bad-password');
  await deleteLocalAccount(second.id, 'second pass', storage);
  assert(listLocalAccounts(storage).length === 1, 'delete removes only the selected profile');
  assert(findLocalAccount(second.id, storage) === null, 'deleted profile is gone');
  assert(findLocalAccount(created.id, storage) !== null, 'other profile survives');

  console.log('localAccounts ok');
}

await main();
