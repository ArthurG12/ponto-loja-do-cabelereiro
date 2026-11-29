import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authenticateRepAdmin } from './rep-p.js';

const adminId = '493a6e80-92ed-465d-93d3-78212d50d90f';

function dependencies({ user = { id: adminId }, authError = null, profile = { role: 'admin' }, profileError = null } = {}) {
  const calls = { auth: [], profile: [] };
  const adminClient = {
    from(table) {
      assert.equal(table, 'profiles');
      return {
        select(columns) {
          assert.equal(columns, 'role');
          return {
            eq(column, value) {
              calls.profile.push({ column, value });
              return {
                maybeSingle: async () => ({ data: profile, error: profileError }),
              };
            },
          };
        },
      };
    },
  };
  const authClientFactory = (url, key, options) => {
    calls.auth.push({ url, key, options });
    return {
      auth: {
        getUser: async (token) => {
          calls.auth.push({ token });
          return { data: { user }, error: authError };
        },
      },
    };
  };
  return {
    calls,
    injected: {
      isConfigured: true,
      adminClient,
      anonKey: 'public-anon-key-for-test-only',
      authClientFactory,
    },
  };
}

test('REP-P admin auth validates bearer through Supabase Auth and resolves role from profiles', async () => {
  const setup = dependencies();
  const result = await authenticateRepAdmin('opaque-access-token', setup.injected);
  assert.deepEqual(result, { ok: true, userId: adminId });
  assert.deepEqual(setup.calls.profile, [{ column: 'id', value: adminId }]);
  assert.deepEqual(setup.calls.auth[1], { token: 'opaque-access-token' });
  assert.equal(setup.calls.auth[0].key, 'public-anon-key-for-test-only');
  assert.equal(setup.calls.auth[0].options.auth.persistSession, false);
  assert.equal(setup.calls.auth[0].options.auth.autoRefreshToken, false);
});

test('invalid, expired, or revoked token rejected when Supabase Auth getUser rejects it', async () => {
  const setup = dependencies({ user: null, authError: new Error('Invalid JWT') });
  const result = await authenticateRepAdmin('invalid-token', setup.injected);
  assert.deepEqual(result, { ok: false });
  assert.equal(setup.calls.profile.length, 0);
});

test('anonymous Auth users are never administrators', async () => {
  const setup = dependencies({ user: { id: adminId, is_anonymous: true } });
  const result = await authenticateRepAdmin('anonymous-token', setup.injected);
  assert.deepEqual(result, { ok: false });
  assert.equal(setup.calls.profile.length, 0);
});

test('authenticated employee without admin profile is rejected', async () => {
  const setup = dependencies({ user: { id: adminId }, profile: { role: 'employee' } });
  const result = await authenticateRepAdmin('employee-token', setup.injected);
  assert.deepEqual(result, { ok: false });
});

test('missing profile is denied by default', async () => {
  const setup = dependencies({ profile: null });
  const result = await authenticateRepAdmin('orphan-user-token', setup.injected);
  assert.deepEqual(result, { ok: false });
});

test('profile lookup outage fails closed as unavailable', async () => {
  const setup = dependencies({ profile: null, profileError: { code: 'PGRST000' } });
  const result = await authenticateRepAdmin('admin-token', setup.injected);
  assert.deepEqual(result, { ok: false, unavailable: true });
});

test('missing configuration fails closed without making Auth requests', async () => {
  const setup = dependencies();
  const result = await authenticateRepAdmin('admin-token', { ...setup.injected, isConfigured: false });
  assert.deepEqual(result, { ok: false, unavailable: true });
  assert.equal(setup.calls.auth.length, 0);
});
