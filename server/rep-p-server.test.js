import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createRepServer } from '../server/rep-p-server.js';

let server;
let baseUrl;

before(async () => {
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.REP_COLLECTOR_ID = '';
  process.env.REP_COLLECTOR_TYPE = '';
  process.env.REP_ESTABLISHMENT_ID = '';
  process.env.REP_ALLOWED_ORIGIN = '';
  process.env.REP_ALLOWED_ORIGINS = '';
  server = createRepServer();
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('health endpoint responds without exposing configuration', async () => {
  const response = await fetch(`${baseUrl}/healthz`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: 'rep-p-api' });
});

test('readiness endpoint fails closed when private credentials are absent', async () => {
  const response = await fetch(`${baseUrl}/readyz`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false,
    service: 'rep-p-api',
    configured: false,
    availabilityRecorded: false,
  });
});

test('unknown routes are not exposed', async () => {
  const response = await fetch(`${baseUrl}/api/admin/login`, { method: 'POST' });
  assert.equal(response.status, 404);
});

test('REP-P routes reject unapproved browser origins', async () => {
  const response = await fetch(`${baseUrl}/api/rep-p/register`, {
    method: 'POST',
    headers: {
      origin: 'https://unexpected.example',
      'content-type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  assert.equal(response.status, 403);
});

test('employee directory endpoint fails closed without backend credentials', async () => {
  const response = await fetch(`${baseUrl}/api/rep-p/employees`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: 'Serviço REP-P não configurado ou evento de disponibilidade ainda não registrado.',
  });
});

test('employee directory endpoint accepts GET only', async () => {
  const response = await fetch(`${baseUrl}/api/rep-p/employees`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, OPTIONS');
});

test('REP-P routes reject unsupported HTTP methods', async () => {
  const response = await fetch(`${baseUrl}/api/rep-p/register`, {
    method: 'GET',
  });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'POST, OPTIONS');
});


async function withTestServer(options, run) {
  const instance = createRepServer(options);
  await new Promise((resolve) => instance.listen(0, '127.0.0.1', resolve));
  const address = instance.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => instance.close((error) => error ? reject(error) : resolve()));
  }
}

test('AFD route accepts GET only', async () => {
  await withTestServer({ readiness: () => true }, async (url) => {
    const response = await fetch(`${url}/api/rep-p/afd`, { method: 'POST' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, OPTIONS');
  });
});

test('AFD export requires a bearer token before invoking authorization or ledger access', async () => {
  let authorizationCalls = 0;
  let preparationCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async () => { authorizationCalls += 1; return { ok: false }; },
    prepareAfd: async () => { preparationCalls += 1; return { buffer: Buffer.from('x') }; },
  }, async (url) => {
    const response = await fetch(`${url}/api/rep-p/afd?start=2026-11-01&end=2026-11-30`);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error, 'Autenticação necessária.');
  });
  assert.equal(authorizationCalls, 0);
  assert.equal(preparationCalls, 0);
});

test('AFD export rejects authenticated users who are not administrators', async () => {
  let preparationCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async (token) => ({ ok: false, token }),
    prepareAfd: async () => { preparationCalls += 1; return { buffer: Buffer.from('x') }; },
  }, async (url) => {
    const response = await fetch(`${url}/api/rep-p/afd?start=2026-11-01&end=2026-11-30`, {
      headers: { authorization: 'Bearer valid-user-token' },
    });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error, 'Credenciais inválidas ou acesso não autorizado.');
  });
  assert.equal(preparationCalls, 0);
});

test('AFD admin route validates the ledger but never releases an unsigned file', async () => {
  let received;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async (token) => token === 'admin-token' ? { ok: true, userId: 'admin-id' } : { ok: false },
    prepareAfd: async (input) => {
      received = input;
      return { buffer: Buffer.from('prepared-but-unsigned') };
    },
  }, async (url) => {
    const response = await fetch(`${url}/api/rep-p/afd?start=2026-11-01&end=2026-11-30`, {
      headers: { authorization: 'Bearer admin-token' },
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /assinatura CAdES detached ICP-Brasil/);
    assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
  });
  assert.deepEqual(received, {
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    actorId: 'admin-id',
  });
});


test('AFD export rejects duplicate and unexpected query parameters before authentication', async () => {
  let authorizationCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async () => { authorizationCalls += 1; return { ok: true, userId: 'admin-id' }; },
    prepareAfd: async () => ({ buffer: Buffer.from('x') }),
  }, async (url) => {
    for (const query of [
      '?start=2026-11-01&start=2026-11-02&end=2026-11-30',
      '?start=2026-11-01&end=2026-11-30&establishment_id=other',
      '?start=2026-11-01',
    ]) {
      const response = await fetch(`${url}/api/rep-p/afd${query}`, {
        headers: { authorization: 'Bearer admin-token' },
      });
      assert.equal(response.status, 400);
    }
  });
  assert.equal(authorizationCalls, 0);
});


test('admin API rejects requests without a bearer token', async () => {
  let readCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async () => ({ ok: true, userId: 'admin-id' }),
    adminEmployees: async () => { readCalls += 1; return { ok: true, employees: [] }; },
  }, async (url) => {
    const response = await fetch(`${url}/api/rep-p/admin/employees`);
    assert.equal(response.status, 401);
  });
  assert.equal(readCalls, 0);
});

test('admin session and employee reads require a validated administrator', async () => {
  let readCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async (token) => token === 'admin-token'
      ? { ok: true, userId: 'admin-id' }
      : { ok: false },
    adminEmployees: async () => {
      readCalls += 1;
      return { ok: true, employees: [{ id: 'employee-id', full_name: 'Teste' }] };
    },
  }, async (url) => {
    const denied = await fetch(`${url}/api/rep-p/admin/session`, {
      headers: { authorization: 'Bearer employee-token' },
    });
    assert.equal(denied.status, 401);
    const session = await fetch(`${url}/api/rep-p/admin/session`, {
      headers: { authorization: 'Bearer admin-token' },
    });
    assert.equal(session.status, 200);
    assert.deepEqual(await session.json(), { ok: true });
    const employees = await fetch(`${url}/api/rep-p/admin/employees`, {
      headers: { authorization: 'Bearer admin-token' },
    });
    assert.equal(employees.status, 200);
    assert.deepEqual((await employees.json()).employees, [{ id: 'employee-id', full_name: 'Teste' }]);
  });
  assert.equal(readCalls, 1);
});

test('admin report endpoints reject duplicated and unknown range parameters', async () => {
  let readCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async () => ({ ok: true, userId: 'admin-id' }),
    adminPunches: async () => { readCalls += 1; return { ok: true, punches: [] }; },
  }, async (url) => {
    for (const query of [
      '?start=2026-11-01T00:00:00Z&start=2026-11-02T00:00:00Z&end=2026-12-01T00:00:00Z',
      '?start=2026-11-01T00:00:00Z&end=2026-12-01T00:00:00Z&employee_id=other',
      '?start=2026-11-01T00:00:00Z',
    ]) {
      const response = await fetch(`${url}/api/rep-p/admin/punches${query}`, {
        headers: { authorization: 'Bearer admin-token' },
      });
      assert.equal(response.status, 400);
    }
  });
  assert.equal(readCalls, 0);
});


test('readiness requires the Auth public key used for token verification', async () => {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY', 'REP_COLLECTOR_ID', 'REP_COLLECTOR_TYPE', 'REP_ESTABLISHMENT_ID', 'REP_ALLOWED_ORIGIN', 'REP_ALLOWED_ORIGINS'];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  Object.assign(process.env, {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'x'.repeat(40),
    REP_COLLECTOR_ID: 'tablet-test-01',
    REP_COLLECTOR_TYPE: '02',
    REP_ESTABLISHMENT_ID: '493a6e80-92ed-465d-93d3-78212d50d90f',
    REP_ALLOWED_ORIGIN: 'https://app.example',
  });
  delete process.env.SUPABASE_ANON_KEY;
  try {
    await withTestServer({}, async (url) => {
      const response = await fetch(`${url}/readyz`);
      assert.equal(response.status, 503);
      assert.equal((await response.json()).configured, false);
    });
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test('AEJ route authenticates administrators and never releases unsigned output', async () => {
  let prepareCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async (token) => token === 'admin-token'
      ? { ok: true, userId: 'admin-id' }
      : { ok: false },
    prepareAej: async () => {
      prepareCalls += 1;
      return { buffer: Buffer.from('prepared-but-unsigned'), signed: false };
    },
  }, async (url) => {
    const missing = await fetch(`${url}/api/rep-p/aej?start=2026-11-02&end=2026-11-02`);
    assert.equal(missing.status, 401);
    const denied = await fetch(`${url}/api/rep-p/aej?start=2026-11-02&end=2026-11-02`, {
      headers: { authorization: 'Bearer employee-token' },
    });
    assert.equal(denied.status, 401);
    assert.equal(prepareCalls, 0);
    const response = await fetch(`${url}/api/rep-p/aej?start=2026-11-02&end=2026-11-02`, {
      headers: { authorization: 'Bearer admin-token' },
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /assinatura CAdES detached ICP-Brasil/);
    assert.equal(prepareCalls, 1);
  });
});

test('AEJ route rejects unknown and duplicate query parameters before authentication', async () => {
  let authCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async () => { authCalls += 1; return { ok: true, userId: 'admin-id' }; },
    prepareAej: async () => ({ buffer: Buffer.from('x') }),
  }, async (url) => {
    for (const query of [
      '?start=2026-11-02&start=2026-11-03&end=2026-11-04',
      '?start=2026-11-02&end=2026-11-04&other=1',
      '?start=2026-11-02',
    ]) {
      const response = await fetch(`${url}/api/rep-p/aej${query}`, {
        headers: { authorization: 'Bearer admin-token' },
      });
      assert.equal(response.status, 400);
    }
  });
  assert.equal(authCalls, 0);
});

test('admin Espelho endpoint returns an unsigned preview only to administrators', async () => {
  let reportCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async (token) => token === 'admin-token'
      ? { ok: true, userId: 'admin-id' }
      : { ok: false },
    adminEspelho: async ({ startDate, endDate }) => {
      reportCalls += 1;
      return { ok: true, report: { signed: false, period: { start: startDate, end: endDate } } };
    },
  }, async (url) => {
    const denied = await fetch(`${url}/api/rep-p/admin/espelho?start=2026-11-02&end=2026-11-30`, {
      headers: { authorization: 'Bearer employee-token' },
    });
    assert.equal(denied.status, 401);
    assert.equal(reportCalls, 0);
    const response = await fetch(`${url}/api/rep-p/admin/espelho?start=2026-11-02&end=2026-11-30`, {
      headers: { authorization: 'Bearer admin-token' },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.report.signed, false);
    assert.deepEqual(body.report.period, { start: '2026-11-02', end: '2026-11-30' });
    assert.equal(reportCalls, 1);
  });
});

test('admin Espelho endpoint rejects unknown and duplicate query parameters', async () => {
  let reportCalls = 0;
  await withTestServer({
    readiness: () => true,
    authenticateAdmin: async () => ({ ok: true, userId: 'admin-id' }),
    adminEspelho: async () => { reportCalls += 1; return { ok: true }; },
  }, async (url) => {
    for (const query of [
      '?start=2026-11-02&start=2026-11-03&end=2026-11-30',
      '?start=2026-11-02&end=2026-11-30&employee_id=other',
      '?start=2026-11-02',
    ]) {
      const response = await fetch(`${url}/api/rep-p/admin/espelho${query}`, {
        headers: { authorization: 'Bearer admin-token' },
      });
      assert.equal(response.status, 400);
    }
  });
  assert.equal(reportCalls, 0);
});
