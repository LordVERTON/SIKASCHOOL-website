import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const origin = 'https://sikaschool.example';

function makeRequest({ method = 'POST', headers = {} } = {}) {
  return new Request(`${origin}/api/sessions/update-status`, {
    method,
    headers: { Origin: origin, ...headers },
  });
}

function setup({
  rows = [],
  role = 'ADMIN',
  mutateOnUpdate,
  updateError,
  now = '2030-01-01T10:00:00.000Z',
} = {}) {
  const calls = { reads: 0, updates: [], mercure: [] };
  const store = rows.map(row => ({ ...row }));
  const sessions = {
    select(columns) {
      assert.match(columns, /started_at/);
      assert.match(columns, /status/);
      const filters = {};
      let max = Infinity;
      const query = {
        in(field, values) {
          filters[field] = { in: values };
          return query;
        },
        lte(field, value) {
          filters[field] = { ...filters[field], lte: value };
          return query;
        },
        order() {
          return query;
        },
        limit(value) {
          max = value;
          calls.limit = value;
          return query;
        },
        then(resolve) {
          calls.reads++;
          const matched = store
            .filter(row => {
              if (filters.status?.in && !filters.status.in.includes(row.status))
                return false;
              if (
                filters.started_at?.lte &&
                !(row.started_at <= filters.started_at.lte)
              )
                return false;
              return true;
            })
            .slice(0, max)
            .map(row => ({ ...row }));
          return Promise.resolve({ data: matched, error: null }).then(resolve);
        },
      };
      return query;
    },
    update(patch) {
      const filters = {};
      let expectedIds = [];
      const query = {
        in(field, values) {
          filters[field] = values;
          if (field === 'id') expectedIds = values;
          return query;
        },
        eq(field, value) {
          filters[field] = value;
          return query;
        },
        select() {
          return query;
        },
        then(resolve) {
          calls.updates.push({
            patch,
            ids: expectedIds,
            statusEq: filters.status,
          });
          if (updateError)
            return Promise.resolve({ data: null, error: updateError }).then(
              resolve
            );
          if (mutateOnUpdate) mutateOnUpdate(store);
          const updated = store
            .filter(
              row =>
                filters.id.includes(row.id) && row.status === filters.status
            )
            .map(row => {
              Object.assign(row, patch);
              return { ...row };
            });
          return Promise.resolve({ data: updated, error: null }).then(resolve);
        },
      };
      return query;
    },
  };
  const db = { from: table => (assert.equal(table, 'sessions'), sessions) };
  const mocks = {
    '@/lib/auth': {
      getUserSession: async () =>
        role ? { id: 'admin-id', role, email: 'admin@example.test' } : null,
    },
    '@/lib/supabase': { supabaseAdmin: db },
    '@/lib/mercure': {
      publishUserMercureUpdate: async (ids, payload) => {
        calls.mercure.push({ ids, payload });
      },
    },
    '@/lib/session-participants': {
      getSessionParticipantsMap: async () => ({ participantsMap: new Map() }),
      mergeSessionStudentIds: () => [],
    },
  };
  mocks['@/lib/api-access'] = loadModule(
    'lib/api-access.ts',
    {
      'server-only': {},
      '@/lib/auth': mocks['@/lib/auth'],
    },
    { URL }
  );
  class FixedDate extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return Date.parse(now);
    }
  }
  const route = loadModule('app/api/sessions/update-status/route.ts', mocks, {
    Date: FixedDate,
  });
  return { route, calls, store };
}

const row = (id, status, startedAt, duration = 60) => ({
  id,
  student_id: `student-${id}`,
  tutor_id: `tutor-${id}`,
  started_at: startedAt,
  duration_minutes: duration,
  status,
});

test('anonymous call is refused with 401 before any database access', async () => {
  const state = setup({
    role: null,
    rows: [row('s1', 'SCHEDULED', '2030-01-01T10:00:00.000Z')],
  });
  const response = await state.route.POST(makeRequest());
  assert.equal(response.status, 401);
  assert.equal(state.calls.reads, 0);
  assert.equal(state.calls.updates.length, 0);
});

test('non-admin roles are refused with 403 before any database access', async () => {
  for (const role of ['STUDENT', 'PARENT', 'TUTOR']) {
    const state = setup({
      role,
      rows: [row('s1', 'SCHEDULED', '2030-01-01T10:00:00.000Z')],
    });
    const response = await state.route.POST(makeRequest());
    assert.equal(response.status, 403, role);
    assert.equal(state.calls.reads, 0, role);
    assert.equal(state.calls.updates.length, 0, role);
  }
});

test('admin mutation without same-origin header is refused with 403', async () => {
  for (const Origin of [undefined, 'null', 'https://evil.example']) {
    const state = setup({
      rows: [row('s1', 'SCHEDULED', '2030-01-01T10:00:00.000Z')],
    });
    const request = new Request(`${origin}/api/sessions/update-status`, {
      method: 'POST',
      headers: Origin === undefined ? {} : { Origin },
    });
    const response = await state.route.POST(request);
    assert.equal(response.status, 403, String(Origin));
    assert.equal(state.calls.reads, 0);
  }
});

test('admin task starts due sessions, completes finished ones and leaves PENDING untouched', async () => {
  const state = setup({
    now: '2030-01-01T10:00:00.000Z',
    rows: [
      row('current', 'SCHEDULED', '2030-01-01T09:30:00.000Z'),
      row('pending-now', 'PENDING', '2030-01-01T09:30:00.000Z'),
      row('pending-past', 'PENDING', '2030-01-01T07:00:00.000Z'),
      row('in-progress', 'IN_PROGRESS', '2030-01-01T08:00:00.000Z'),
      row('scheduled-past', 'SCHEDULED', '2030-01-01T07:00:00.000Z'),
      row('future', 'SCHEDULED', '2030-01-01T12:00:00.000Z'),
    ],
  });
  const response = await state.route.POST(makeRequest());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.started, 1);
  assert.equal(body.completed, 2);
  assert.equal(body.updated, 3);
  assert.deepEqual(
    state.calls.updates.map(call => [
      call.statusEq,
      call.patch.status,
      Array.from(call.ids),
    ]),
    [
      ['SCHEDULED', 'IN_PROGRESS', ['current']],
      ['IN_PROGRESS', 'COMPLETED', ['in-progress']],
      ['SCHEDULED', 'COMPLETED', ['scheduled-past']],
    ]
  );
  const byId = Object.fromEntries(state.store.map(item => [item.id, item]));
  assert.equal(byId.current.status, 'IN_PROGRESS');
  assert.equal(byId['in-progress'].status, 'COMPLETED');
  assert.ok(byId['in-progress'].ended_at);
  assert.equal(byId['scheduled-past'].status, 'COMPLETED');
  assert.equal(byId['pending-now'].status, 'PENDING');
  assert.equal(byId['pending-past'].status, 'PENDING');
  assert.equal(byId.future.status, 'SCHEDULED');
  assert.equal(state.calls.mercure.length, 1);
});

test('updates are conditional and concurrent changes by another worker are not overwritten', async () => {
  const state = setup({
    now: '2030-01-01T10:00:00.000Z',
    rows: [row('s1', 'SCHEDULED', '2030-01-01T09:30:00.000Z')],
    mutateOnUpdate: store => {
      store.find(item => item.id === 's1').status = 'CANCELLED';
    },
  });
  const response = await state.route.POST(makeRequest());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.updated, 0);
  assert.equal(body.started, 0);
  assert.equal(body.completed, 0);
  assert.equal(state.store[0].status, 'CANCELLED');
  assert.equal(state.calls.updates[0].statusEq, 'SCHEDULED');
  assert.equal(state.calls.mercure.length, 0);
});

test('database update failure returns 500 without leaking details', async () => {
  const state = setup({
    now: '2030-01-01T10:00:00.000Z',
    rows: [row('s1', 'SCHEDULED', '2030-01-01T09:30:00.000Z')],
    updateError: { message: 'private database diagnostic' },
  });
  const response = await state.route.POST(makeRequest());
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.equal(body.error, 'Failed to update sessions');
  assert.ok(!JSON.stringify(body).includes('private database diagnostic'));
});

test('batches are bounded to 100 sessions and the response is not cached', async () => {
  const rows = Array.from({ length: 150 }, (_, index) =>
    row(
      `s${index}`,
      'SCHEDULED',
      new Date(
        Date.parse('2030-01-01T09:30:00.000Z') - index * 1000
      ).toISOString()
    )
  );
  const state = setup({ now: '2030-01-01T10:00:00.000Z', rows });
  const response = await state.route.POST(makeRequest());
  assert.equal(response.status, 200);
  assert.equal(state.calls.limit, 100);
  assert.equal(state.calls.updates[0].ids.length, 100);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
